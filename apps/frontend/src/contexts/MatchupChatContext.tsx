import {
    JSXElement,
    createContext,
    createMemo,
    createResource,
    createSignal,
    useContext,
} from "solid-js";
import { displayNameByRole, Role } from "@draftgap/core/src/models/Role";
import { getStats } from "@draftgap/core/src/draft/utils";
import {
    createChampionKitLoader,
    ChampionKit,
} from "@draftgap/core/src/llm/champion-kit";
import {
    ChatMessage,
    ChatTurn,
    MatchupChatInput,
    MatchupPhase,
    MatchupSide,
    appendTurn,
    buildMatchupContext,
    completeChatExchange,
    matchupStatsFor,
    suggestedQuestions,
    toChatMessages,
} from "@draftgap/core/src/llm/matchup-chat";
import { buildMatchupBriefing } from "@draftgap/core/src/llm/matchup-briefing";
import {
    resolveMatchupSlots,
    selectAllyMatchupPick,
} from "@draftgap/core/src/llm/matchup-slots";
import { analyzePersonalMatches } from "@draftgap/core/src/personal/analyzer";
import { llmResponseLanguage } from "@draftgap/core/src/i18n/messages";
import { llmChat } from "../api/llm-api";
import { useUser } from "./UserContext";
import { useDataset } from "./DatasetContext";
import { useDraft, getPickedChampionKey } from "./DraftContext";
import { useDraftAnalysis } from "./DraftAnalysisContext";
import { usePersonal } from "./PersonalContext";
import {
    describeLlmRequest,
    LlmRequestDetails,
    useLlm,
    useLlmResponse,
} from "./LlmContext";

const MAX_TURNS = 12;
const MAX_CHARS = 6000;

// One cache per app session, shared by every provider instance.
const loadChampionKit = createChampionKitLoader((url) => fetch(url));

type Slot = { championKey: string; role: Role };

function createMatchupChatContext() {
    const { config } = useUser();
    const { dataset } = useDataset();
    const { allyTeam, opponentTeam, ownAllyIndex, selection, draftFinished } =
        useDraft();
    const { allyTeamComp, opponentTeamComp } = useDraftAnalysis();
    const { matches } = usePersonal();
    const { isConfigured } = useLlm();
    const { readAnswer, errorText } = useLlmResponse();

    // Overrides; when unset the matchup follows the draft state.
    const [myOverride, setMyOverride] = createSignal<Slot>();
    const [opponentOverride, setOpponentOverride] = createSignal<Slot>();
    const [phaseOverride, setPhaseOverride] = createSignal<MatchupPhase>();
    const [gameIdOverride, setGameIdOverride] = createSignal<number>();

    const [rosterOverride, setRosterOverride] =
        createSignal<MatchupChatInput["others"]>();
    const [playersOverride, setPlayersOverride] =
        createSignal<MatchupChatInput["players"]>();
    const [histories, setHistories] = createSignal(
        new Map<string, readonly ChatTurn[]>(),
    );
    type Briefing =
        | { status: "loading" | "done" }
        | { status: "failed"; error: unknown };
    const [briefings, setBriefings] = createSignal(new Map<string, Briefing>());
    const [pending, setPending] = createSignal<{
        key: string;
        question?: string;
    }>();
    const [failed, setFailed] = createSignal(
        new Map<string, { question: string; error: unknown }>(),
    );
    const [requests, setRequests] = createSignal(
        new Map<string, LlmRequestDetails>(),
    );
    const busy = () => pending() !== undefined;

    const allyPicks = createMemo(() =>
        allyTeam.map((pick) => ({
            championKey: getPickedChampionKey(pick),
            role: pick.role,
        })),
    );
    const [manualAlly, setManualAlly] = createSignal<string>();
    const manualAllies = createMemo(() =>
        ownAllyIndex() === undefined
            ? allyPicks().flatMap(({ championKey }) =>
                  championKey === undefined ? [] : [championKey],
              )
            : [],
    );
    const selectedAllyIndex = () => {
        const key = manualAlly();
        if (key !== undefined && manualAllies().includes(key)) {
            return allyPicks().findIndex((pick) => pick.championKey === key);
        }
        return selection.type === "pick" && selection.team === "ally"
            ? selection.index
            : undefined;
    };
    // The predicted composition can include hovers; only locked enemies count.
    const lockedEnemyComp = createMemo(
        () =>
            new Map(
                [...opponentTeamComp()].filter(([, key]) =>
                    opponentTeam.some(
                        (pick) => getPickedChampionKey(pick) === key,
                    ),
                ),
            ),
    );
    const matchup = createMemo(() => {
        const mine = myOverride();
        return resolveMatchupSlots(
            mine ? [mine] : allyPicks(),
            mine ? 0 : ownAllyIndex(),
            mine ? undefined : selectedAllyIndex(),
            allyTeamComp(),
            lockedEnemyComp(),
        );
    });
    const me = () => matchup().me;
    const myChampionKey = () =>
        myOverride()?.championKey ??
        selectAllyMatchupPick(
            allyPicks(),
            ownAllyIndex(),
            selectedAllyIndex(),
            allyTeamComp(),
            lockedEnemyComp(),
        )?.championKey;
    const opponent = () => opponentOverride() ?? matchup().opponent;

    const phase = createMemo<MatchupPhase>(
        () => phaseOverride() ?? (draftFinished() ? "in-game" : "champ-select"),
    );

    const matchupKey = createMemo(() => {
        const a = me();
        const b = opponent();
        const currentPhase = phaseOverride();
        if (!a || !b || !currentPhase) return;
        const pair = `${a.championKey}:${a.role}:${b.championKey}:${b.role}`;
        if (currentPhase === "champ-select") return `${currentPhase}:${pair}`;
        // Without a game id the chat still works, keyed by the pair alone.
        const gameId = gameIdOverride();
        return gameId === undefined
            ? `${currentPhase}:${pair}`
            : `${currentPhase}:${gameId}:${pair}`;
    });
    const isReady = () => matchupKey() !== undefined;
    const lastRequest = () => requests().get(matchupKey() ?? "");
    const briefing = () => briefings().get(matchupKey() ?? "");
    const failedQuestion = () => failed().get(matchupKey() ?? "");
    const question = () => {
        const current = pending();
        return (
            (current?.key === matchupKey() ? current?.question : undefined) ??
            failedQuestion()?.question
        );
    };
    const questionError = () => {
        const failure = failedQuestion();
        return failure && errorText(failure.error);
    };
    const briefingError = () => {
        const state = briefing();
        return state?.status === "failed" ? errorText(state.error) : undefined;
    };

    const emptyHistory: readonly ChatTurn[] = [];
    const history = () => histories().get(matchupKey() ?? "") ?? emptyHistory;
    const setHistory = (key: string, turns: readonly ChatTurn[]) =>
        setHistories((current) => new Map(current).set(key, turns));

    const championName = (key: string) =>
        dataset()?.championData[key]?.name ?? key;

    const kitFor = (slot: () => Slot | undefined) => {
        const source = createMemo(() => {
            if (!phaseOverride() || !isConfigured()) return;
            const version = dataset()?.version;
            const pick = slot();
            const id = pick && dataset()?.championData[pick.championKey]?.id;
            return version && id
                ? { version, id, locale: config.language }
                : undefined;
        });
        const [kit] = createResource(source, ({ version, id, locale }) =>
            loadChampionKit(version, locale, id),
        );
        return {
            value: () => (source() ? kit() : undefined),
            loading: () => kit.loading,
        };
    };
    // eslint-disable-next-line solid/reactivity
    const myKit = kitFor(() => me());
    // eslint-disable-next-line solid/reactivity
    const opponentKit = kitFor(() => opponent());
    const kitsLoading = () => myKit.loading() || opponentKit.loading();

    const briefingReady = () =>
        isReady() && isConfigured() && !kitsLoading() && !busy();
    const kitsUnavailable = () =>
        !kitsLoading() &&
        (myKit.value() === undefined || opponentKit.value() === undefined);
    const newBriefing = () => !briefing() && history().length === 0;
    const manualBriefingReady = () =>
        briefingReady() && (newBriefing() || briefing()?.status === "failed");
    const autoBriefingKey = () =>
        config.llm.autoBriefing !== false &&
        briefingReady() &&
        !kitsUnavailable() &&
        newBriefing() &&
        !failedQuestion()
            ? matchupKey()
            : undefined;

    function buildInput(): MatchupChatInput | undefined {
        const data = dataset();
        const mine = me();
        const theirs = opponent();
        if (!data || !mine || !theirs) return undefined;

        // The current-patch dataset can omit a role's matchup table.
        const stats = data.championData[mine.championKey]?.statsByRole[
            mine.role
        ]?.matchup?.[theirs.role]
            ? matchupStatsFor(
                  data,
                  mine.championKey,
                  mine.role,
                  theirs.championKey,
                  theirs.role,
              )
            : {
                  matchup: { games: 0, wins: 0 },
                  mine: getStats(data, mine.championKey, mine.role),
                  theirs: getStats(data, theirs.championKey, theirs.role),
              };
        const side = (
            slot: Slot,
            kit: ChampionKit | undefined,
            overall: { games: number; wins: number },
        ): MatchupSide => ({
            championName: championName(slot.championKey),
            role: displayNameByRole[slot.role],
            kit,
            overall,
        });

        const pick = analyzePersonalMatches(matches(), data).byPick.find(
            (p) => p.championKey === mine.championKey && p.role === mine.role,
        );

        const others = (team: typeof allyTeam, skip: Slot) =>
            team.flatMap((p) => {
                const key = getPickedChampionKey(p);
                return key === undefined ||
                    p.role === undefined ||
                    (key === skip.championKey && p.role === skip.role)
                    ? []
                    : [
                          {
                              championName: championName(key),
                              role: displayNameByRole[p.role],
                          },
                      ];
            });

        return {
            phase: phase(),
            me: side(mine, myKit.value(), stats.mine),
            opponent: side(theirs, opponentKit.value(), stats.theirs),
            matchup: stats.matchup,
            player: pick
                ? {
                      games: pick.metrics.games,
                      wins: pick.metrics.wins,
                      kda: pick.metrics.kda?.value,
                      csPerMin: pick.metrics.csPerMin?.value,
                  }
                : undefined,
            others:
                phase() === "in-game"
                    ? (rosterOverride() ?? {
                          allies: others(allyTeam, mine),
                          enemies: others(opponentTeam, theirs),
                      })
                    : undefined,
            players: phase() === "in-game" ? playersOverride() : undefined,
            responseLanguage: llmResponseLanguage(
                config.llm.responseLanguage,
                config.language,
            ),
        };
    }

    async function requestAnswer(key: string, messages: ChatMessage[]) {
        const baseUrl = config.llm.baseUrl;
        const model = config.llm.model.trim();
        setRequests((current) =>
            new Map(current).set(
                key,
                describeLlmRequest(baseUrl, model, messages),
            ),
        );
        return readAnswer(await llmChat(baseUrl, model, messages));
    }

    async function send(text: string) {
        const key = matchupKey();
        const normalized = text.trim();
        if (!key || !normalized || busy() || kitsLoading() || !isConfigured())
            return;
        const input = buildInput();
        if (!input) return;
        const previous = history();
        setPending({ key, question: normalized });
        setFailed((current) => {
            const next = new Map(current);
            next.delete(key);
            return next;
        });
        try {
            const answer = await requestAnswer(
                key,
                toChatMessages(
                    buildMatchupContext(input),
                    appendTurn(previous, "user", normalized),
                    MAX_TURNS,
                    MAX_CHARS,
                ),
            );
            setHistory(key, completeChatExchange(previous, normalized, answer));
        } catch (error) {
            setFailed((current) =>
                new Map(current).set(key, { question: normalized, error }),
            );
        } finally {
            setPending(undefined);
        }
    }

    async function generateBriefing(
        names: readonly string[],
        mode: "automatic" | "manual",
    ) {
        const key = matchupKey();
        if (
            !key ||
            (mode === "automatic"
                ? autoBriefingKey() !== key
                : !manualBriefingReady())
        )
            return;
        const input = buildInput();
        if (!input) return;
        const messages = buildMatchupBriefing(input, names);
        const setBriefing = (state: Briefing) =>
            setBriefings((current) => new Map(current).set(key, state));
        setBriefing({ status: "loading" });
        setPending({ key });
        try {
            const answer = await requestAnswer(key, messages);
            setHistory(key, [
                ...completeChatExchange(
                    emptyHistory,
                    messages[1].content,
                    answer,
                ),
                ...(histories().get(key) ?? emptyHistory),
            ]);
            setBriefing({ status: "done" });
        } catch (error) {
            setBriefing({ status: "failed", error });
        } finally {
            setPending(undefined);
        }
    }

    return {
        me,
        myChampionKey,
        manualAllies,
        manualAlly,
        setManualAlly,
        opponent,
        lastRequest,
        phase,
        isReady,
        isConfigured,
        history,
        busy,
        kitsLoading,
        question,
        questionError,
        briefing,
        briefingError,
        manualBriefingReady,
        kitsUnavailable,
        autoBriefingKey,
        generateBriefing,
        send,
        setMe: setMyOverride,
        setOpponent: setOpponentOverride,
        setPhase: setPhaseOverride,
        setGameId: setGameIdOverride,
        setRoster: setRosterOverride,
        setPlayers: setPlayersOverride,
        questions: () => suggestedQuestions(phase()),
    };
}

const MatchupChatContext =
    createContext<ReturnType<typeof createMatchupChatContext>>();

export function MatchupChatProvider(props: { children: JSXElement }) {
    const ctx = createMatchupChatContext();

    return (
        <MatchupChatContext.Provider value={ctx}>
            {props.children}
        </MatchupChatContext.Provider>
    );
}

export function useMatchupChat() {
    const useCtx = useContext(MatchupChatContext);
    if (!useCtx) throw new Error("No MatchupChatContext found");

    return useCtx;
}
