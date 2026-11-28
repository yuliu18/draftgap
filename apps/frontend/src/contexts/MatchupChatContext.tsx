import {
    JSXElement,
    batch,
    createEffect,
    on,
    onCleanup,
    untrack,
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
    type BriefingPopup,
    enqueueBriefingPopup,
} from "@draftgap/core/src/llm/briefing-popup";
import {
    briefingStabilityDelay,
    carryMatchupHistory,
    forgetBriefingAttempt,
    isCurrentDraftGame,
    matchupChatPhase,
    shouldAutoBrief,
    syncedDraftGameId,
    validManualAlly,
    type ManualAllyChoice,
} from "@draftgap/core/src/llm/matchup-session";
import { createMatchChatScouting } from "../components/match/createMatchChatScouting";
import { useMedia } from "../hooks/useMedia";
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

    const { isDesktop } = useMedia();
    const scouting = createMatchChatScouting();
    const [buildNames, setBuildNames] = createSignal<
        (slot: Slot) => readonly string[]
    >(() => []);
    const registerBuildNames = (names: (slot: Slot) => readonly string[]) =>
        setBuildNames(() => names);
    const [draftGameId, setDraftGameId] = createSignal<
        () => number | undefined
    >(() => undefined);
    const registerDraftGameId = (readGameId: () => number | undefined) =>
        setDraftGameId(() => readGameId);
    const requestGameIds = new Map<string, number>();
    const [histories, setHistories] = createSignal<
        ReadonlyMap<string, readonly ChatTurn[]>
    >(new Map<string, readonly ChatTurn[]>());
    type Briefing =
        | { status: "loading" | "done" }
        | { status: "failed"; error: unknown };
    const [briefings, setBriefings] = createSignal(new Map<string, Briefing>());
    const [briefingPopups, setBriefingPopups] = createSignal<
        readonly BriefingPopup[]
    >([]);
    const briefingPopup = () => briefingPopups()[0];
    const dismissBriefingPopup = () =>
        setBriefingPopups((queue) => queue.slice(1));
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
    let automaticallyAttempted: ReadonlySet<string> = new Set();

    const allyPicks = createMemo(() =>
        allyTeam.map((pick) => ({
            championKey: getPickedChampionKey(pick),
            role: pick.role,
        })),
    );
    const [manualChoice, setManualChoice] = createSignal<ManualAllyChoice>();
    const currentManualChoice = createMemo(() =>
        validManualAlly(manualChoice(), allyPicks()),
    );
    createEffect(() => {
        if (!currentManualChoice()) setManualChoice(undefined);
    });
    const manualAlly = () => currentManualChoice()?.championKey;
    const setManualAlly = (championKey: string | undefined) => {
        const index =
            championKey === undefined
                ? -1
                : allyPicks().findIndex(
                      (pick) => pick.championKey === championKey,
                  );
        setManualChoice(
            index === -1 || championKey === undefined
                ? undefined
                : { index, championKey },
        );
    };
    const manualAllies = createMemo(() =>
        ownAllyIndex() === undefined
            ? allyPicks().flatMap(({ championKey }) =>
                  championKey === undefined ? [] : [championKey],
              )
            : [],
    );
    const selectedAllyIndex = () =>
        selection.type === "pick" && selection.team === "ally"
            ? selection.index
            : undefined;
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
    const slots = (index: number | undefined) =>
        resolveMatchupSlots(
            allyPicks(),
            ownAllyIndex(),
            index,
            allyTeamComp(),
            lockedEnemyComp(),
        );
    const gameSlots = createMemo(() => ({
        me: scouting.myPick(),
        opponent: scouting.opponentPick(),
    }));
    const phase = createMemo(() =>
        matchupChatPhase(
            scouting.activeGame(),
            !!gameSlots().me,
            !!gameSlots().opponent,
        ),
    );
    const defaultSlots = createMemo(() =>
        phase() === "in-game" ? gameSlots() : slots(selectedAllyIndex()),
    );
    const manualSlots = createMemo(() => {
        const choice = currentManualChoice();
        if (phase() === "in-game" || ownAllyIndex() !== undefined || !choice)
            return;
        return slots(choice.index);
    });
    const currentSlots = () => manualSlots() ?? defaultSlots();
    const me = () => currentSlots().me;
    const opponent = () => currentSlots().opponent;
    const defaultMyChampion = () =>
        defaultSlots().me?.championKey ??
        (phase() === "champ-select"
            ? selectAllyMatchupPick(
                  allyPicks(),
                  ownAllyIndex(),
                  selectedAllyIndex(),
                  allyTeamComp(),
                  lockedEnemyComp(),
              )?.championKey
            : undefined);
    const myChampionKey = () =>
        manualSlots() ? manualAlly() : defaultMyChampion();
    const pairFor = ({ me, opponent }: { me?: Slot; opponent?: Slot }) =>
        me && opponent
            ? `${me.championKey}:${me.role}:${opponent.championKey}:${opponent.role}`
            : undefined;
    const keyFor = (pair: string | undefined) => {
        if (!pair) return;
        const id = scouting.gameId();
        return phase() === "in-game" && id !== undefined
            ? `in-game:${id}:${pair}`
            : `${phase()}:${pair}`;
    };
    const defaultKey = createMemo(() => keyFor(pairFor(defaultSlots())));
    const matchupKey = createMemo(() => keyFor(pairFor(currentSlots())));
    const draftSource = createMemo(() => {
        const pair = pairFor(gameSlots());
        if (phase() !== "in-game" || !pair) return;
        const source = `champ-select:${pair}`;
        const sourceGame = requestGameIds.get(source);
        const targetGame = scouting.gameId();
        return isCurrentDraftGame(sourceGame, targetGame) ? source : undefined;
    });
    const displayedKey = () => {
        const source = draftSource();
        return source &&
            pending()?.key === source &&
            !histories().get(matchupKey() ?? "")?.length
            ? source
            : matchupKey();
    };
    const isReady = () => matchupKey() !== undefined;
    const lastRequest = () => requests().get(displayedKey() ?? "");
    const briefing = () => briefings().get(displayedKey() ?? "");
    const failedQuestion = () => failed().get(displayedKey() ?? "");
    const question = () => {
        const current = pending();
        return (
            (current?.key === displayedKey() ? current?.question : undefined) ??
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
    const history = () => histories().get(displayedKey() ?? "") ?? emptyHistory;
    const setHistory = (key: string, turns: readonly ChatTurn[]) =>
        setHistories((current) => new Map(current).set(key, turns));

    function moveEntry<T>(
        current: Map<string, T>,
        source: string,
        target: string,
    ) {
        const value = current.get(source);
        if (value === undefined) return current;
        const next = new Map(current);
        next.delete(source);
        if (!next.has(target)) next.set(target, value);
        return next;
    }

    createEffect(() => {
        const source = draftSource();
        const target = defaultKey();
        if (!source || !target || pending()?.key === source) return;
        const current = histories();
        const carried = carryMatchupHistory(current, source, target);
        const failedBriefing =
            !current.get(target)?.length &&
            !briefings().has(target) &&
            briefings().get(source)?.status === "failed";
        if (carried === current && !failedBriefing) return;
        batch(() => {
            automaticallyAttempted = forgetBriefingAttempt(
                automaticallyAttempted,
                source,
            );
            requestGameIds.delete(source);
            if (carried !== current) setHistories(carried);
            setBriefings((states) => moveEntry(states, source, target));
            setFailed((states) => moveEntry(states, source, target));
            setRequests((states) => moveEntry(states, source, target));
        });
    });

    const championName = (key: string) =>
        dataset()?.championData[key]?.name ?? key;

    const kitFor = (key: () => string | undefined) => {
        const source = createMemo(() => {
            if (!isDesktop || !isConfigured()) return;
            const data = dataset();
            const championKey = key();
            const id = championKey && data?.championData[championKey]?.id;
            return data && id
                ? `${data.version}:${config.language}:${id}`
                : undefined;
        });
        const [kit] = createResource(source, (value) => {
            const [version, locale, id] = value.split(":");
            return loadChampionKit(version, locale, id);
        });
        return {
            value: () => (source() && !kit.loading ? kit() : undefined),
            loading: () => kit.loading,
        };
    };
    // kitFor tracks its accessor in the resource source memo.
    /* eslint-disable solid/reactivity */
    const defaultMyKit = kitFor(defaultMyChampion);
    const defaultOpponentKit = kitFor(
        () => defaultSlots().opponent?.championKey,
    );
    const manualMyKit = kitFor(() =>
        manualSlots() ? manualAlly() : undefined,
    );
    const manualOpponentKit = kitFor(
        () => manualSlots()?.opponent?.championKey,
    );
    /* eslint-enable solid/reactivity */
    const myKit = () => (manualSlots() ? manualMyKit : defaultMyKit);
    const opponentKit = () =>
        manualSlots() ? manualOpponentKit : defaultOpponentKit;
    const kitsLoading = () => myKit().loading() || opponentKit().loading();

    const kitsUnavailable = () =>
        !kitsLoading() &&
        (myKit().value() === undefined || opponentKit().value() === undefined);
    const manualBriefingReady = () =>
        isReady() &&
        isConfigured() &&
        !kitsLoading() &&
        !busy() &&
        ((!briefing() && history().length === 0) ||
            briefing()?.status === "failed");

    const [stableKey, setStableKey] = createSignal<string>();
    const stabilityDelay = createMemo(() =>
        briefingStabilityDelay(
            phase() === "in-game",
            ownAllyIndex() !== undefined,
        ),
    );
    createEffect(
        on([defaultKey, stabilityDelay], ([key, delay]) => {
            setStableKey(undefined);
            if (!key) return;
            const timer = window.setTimeout(() => setStableKey(key), delay);
            onCleanup(() => window.clearTimeout(timer));
        }),
    );

    function buildInput(automatic = false): MatchupChatInput | undefined {
        const data = dataset();
        const { me: mine, opponent: theirs } = automatic
            ? defaultSlots()
            : currentSlots();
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
            me: side(
                mine,
                (automatic ? defaultMyKit : myKit()).value(),
                stats.mine,
            ),
            opponent: side(
                theirs,
                (automatic ? defaultOpponentKit : opponentKit()).value(),
                stats.theirs,
            ),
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
                    ? (scouting.chatRoster() ?? {
                          allies: others(allyTeam, mine),
                          enemies: others(opponentTeam, theirs),
                      })
                    : undefined,
            players: phase() === "in-game" ? scouting.chatPlayers() : undefined,
            responseLanguage: llmResponseLanguage(
                config.llm.responseLanguage,
                config.language,
            ),
        };
    }

    async function requestAnswer(key: string, messages: ChatMessage[]) {
        // Record provenance only at creation, never adopt an older manual
        // conversation just because a follow-up was sent during client sync.
        if (key.startsWith("champ-select:") && !requests().has(key)) {
            const draftId = syncedDraftGameId(
                !config.disableLeagueClientIntegration,
                ownAllyIndex(),
                draftGameId()(),
            );
            if (draftId !== undefined) requestGameIds.set(key, draftId);
        }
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

    async function generateBriefing(key: string, automatic: boolean) {
        const input = buildInput(automatic);
        if (!input) return;
        if (automatic)
            automaticallyAttempted = new Set(automaticallyAttempted).add(key);
        const names = buildNames()(
            (automatic ? defaultSlots() : currentSlots()).me!,
        );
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
            // Publish only on request completion, not when chat state is carried
            // from champ select to the in-game key or read by another screen.
            setBriefingPopups((queue) =>
                enqueueBriefingPopup(
                    queue,
                    {
                        me: input.me.championName,
                        opponent: input.opponent.championName,
                        text: answer,
                    },
                    {
                        desktop: isDesktop,
                        configured: isConfigured(),
                        setting: config.llm.autoBriefing,
                    },
                ),
            );
        } catch (error) {
            setBriefing({ status: "failed", error });
        } finally {
            setPending(undefined);
        }
    }

    function generateManualBriefing() {
        const key = matchupKey();
        if (key && manualBriefingReady()) return generateBriefing(key, false);
    }

    createEffect(() => {
        const key = defaultKey();
        const source = draftSource();
        const current = histories();
        const states = briefings();
        if (!isDesktop || !key || automaticallyAttempted.has(key)) return;
        // Don't race the carry-over effect on the first in-game update.
        if (source && (current.get(source)?.length || states.has(source)))
            return;
        if (
            shouldAutoBrief({
                ready: true,
                configured: isConfigured(),
                setting: config.llm.autoBriefing,
                kitsLoaded:
                    !!defaultMyKit.value() && !!defaultOpponentKit.value(),
                busy: busy(),
                briefingState: states.get(key)?.status,
                historyEmpty: !current.get(key)?.length && !failed().has(key),
                keyStable: stableKey() === key,
                draftComplete: draftFinished(),
                inGame: phase() === "in-game",
            })
        ) {
            untrack(() => void generateBriefing(key, true));
        }
    });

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
        briefingPopup,
        dismissBriefingPopup,
        briefingError,
        manualBriefingReady,
        kitsUnavailable,
        generateManualBriefing,
        send,
        scouting,
        registerBuildNames,
        registerDraftGameId,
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
