import {
    For,
    Show,
    batch,
    createEffect,
    createSignal,
    on,
    onCleanup,
    onMount,
    untrack,
} from "solid-js";
import { MessageKey } from "@draftgap/core/src/i18n/messages";
import { Role } from "@draftgap/core/src/models/Role";
import {
    MatchupChatInput,
    MatchupPhase,
} from "@draftgap/core/src/llm/matchup-chat";
import { useMatchupChat } from "../../contexts/MatchupChatContext";
import { useI18n } from "../../contexts/I18nContext";
import { useDataset } from "../../contexts/DatasetContext";
import { useUser } from "../../contexts/UserContext";
import { useBuild } from "../../contexts/BuildContext";
import { championName, itemName, runeName } from "../../utils/i18n";
import { ProButton, ProPanel, ProPanelHead } from "../common/Pro";
import { DialogContent, DialogTitle } from "../common/Dialog";
import { LlmRequestDisclosure } from "../dialogs/ExplainDialog";

type Pick = { championKey: string; role: Role };

export function MatchupChatPanel(props: {
    class?: string;
    me?: Pick;
    opponent?: Pick;
    phase: MatchupPhase;
    gameId?: number;
    roster?: MatchupChatInput["others"];
    players?: MatchupChatInput["players"];
    loading?: boolean;
}) {
    const chat = useMatchupChat();
    const { t, roleName } = useI18n();
    const { dataset } = useDataset();
    const { config } = useUser();
    const [text, setText] = createSignal("");
    const { recommendedBuild } = useBuild();
    const [pageVisible, setPageVisible] = createSignal(!document.hidden);
    const [panelVisible, setPanelVisible] = createSignal(false);
    let panel: HTMLElement | undefined;
    let configNotice: HTMLParagraphElement | undefined;
    const blocked = () => !chat.isReady() || chat.kitsLoading();
    const enabled = () => chat.isConfigured() && !chat.busy() && !blocked();
    const automaticAlly = () =>
        !chat.manualAllies().includes(chat.manualAlly() ?? "");
    const name = (key: string) => {
        const champ = dataset()?.championData[key];
        return champ ? championName(champ, config) : key;
    };
    const waitingMessage = () => {
        const mine = chat.me();
        if (mine) {
            return t("matchupChat.waitingForOpponent", {
                champion: name(mine.championKey),
                role: roleName(mine.role),
            });
        }
        const key = chat.myChampionKey();
        return key === undefined
            ? t("matchupChat.waitingForChampion")
            : t("matchupChat.waitingForRole", { champion: name(key) });
    };
    createEffect(() =>
        batch(() => {
            chat.setMe(props.me);
            chat.setOpponent(props.opponent);
            chat.setPhase(props.phase);
            chat.setGameId(props.gameId);
            chat.setRoster(props.roster);
            chat.setPlayers(props.players);
        }),
    );
    onCleanup(() =>
        batch(() => {
            chat.setMe(undefined);
            chat.setOpponent(undefined);
            chat.setPhase(undefined);
            chat.setGameId(undefined);
            chat.setRoster(undefined);
            chat.setPlayers(undefined);
            chat.setManualAlly(undefined);
        }),
    );

    function buildNames() {
        const recommendation = recommendedBuild();
        const mine = chat.me();
        const data = dataset();
        if (!recommendation?.available || !mine || !data) return [];
        const build = recommendation.build;
        if (build.championKey !== mine.championKey || build.role !== mine.role)
            return [];
        const ids = [
            ...(build.startingItems?.choice.value ?? []),
            ...build.coreItems.map((slot) => slot.choice.value),
            ...(build.boots ? [build.boots.choice.value] : []),
        ];
        const names = ids.flatMap((id) => {
            const item = data.itemData[id];
            return item ? [itemName(item, config)] : [];
        });
        const keystone = build.runes?.primary[0]?.choice.value;
        const rune =
            keystone === undefined ? undefined : data.runeData[keystone];
        if (rune) names.push(runeName(rune, config));
        return [...new Set(names)];
    }

    onMount(() => {
        const updateVisibility = () => setPageVisible(!document.hidden);
        document.addEventListener("visibilitychange", updateVisibility);
        const observer = new IntersectionObserver((entries) => {
            setPanelVisible(entries.at(-1)?.isIntersecting ?? false);
        });
        if (panel) observer.observe(panel);
        onCleanup(() => {
            observer.disconnect();
            document.removeEventListener("visibilitychange", updateVisibility);
        });
    });
    createEffect(
        on(
            () =>
                pageVisible() && panelVisible()
                    ? chat.autoBriefingKey()
                    : undefined,
            (key) => {
                if (!key) return;
                const timer = window.setTimeout(() => {
                    if (
                        document.hidden ||
                        !untrack(panelVisible) ||
                        untrack(chat.autoBriefingKey) !== key ||
                        !panel?.getClientRects().length ||
                        panel.checkVisibility?.({
                            checkVisibilityCSS: true,
                        }) === false
                    )
                        return;
                    void chat.generateBriefing(buildNames(), "automatic");
                }, 2000);
                onCleanup(() => window.clearTimeout(timer));
            },
        ),
    );

    function submit(question?: string) {
        if (!chat.isConfigured()) {
            configNotice?.focus();
            return;
        }
        const message = question ?? text();
        if (!enabled() || !message.trim()) return;
        void chat.send(message);
        if (question === undefined) setText("");
    }

    return (
        <ProPanel
            ref={panel}
            class={props.class}
            aria-label={t("matchupChat.title")}
        >
            <ProPanelHead
                title={
                    chat.isReady()
                        ? t("matchupChat.heading", {
                              me: name(chat.me()!.championKey),
                              opponent: name(chat.opponent()!.championKey),
                          })
                        : t("matchupChat.title")
                }
                aside={
                    <span class="rounded border border-pg-ln2 bg-pg-s2 px-2 py-0.5">
                        {props.phase === "champ-select"
                            ? t("nav.select")
                            : t(
                                  props.loading
                                      ? "match.loadingPhase"
                                      : "match.live",
                              )}
                    </span>
                }
            />
            <Show
                when={
                    props.phase === "champ-select" &&
                    chat.manualAllies().length > 1
                }
            >
                <label class="flex items-center gap-2 px-4 pt-3 text-pg-mu">
                    {t("matchupChat.chooseAlly")}
                    <select
                        class="min-w-0 rounded border border-pg-ln2 bg-pg-bg px-2 py-1"
                        onChange={(event) =>
                            chat.setManualAlly(
                                event.currentTarget.value || undefined,
                            )
                        }
                    >
                        <option value="" selected={automaticAlly()}>
                            {t("matchupChat.automaticAlly")}
                        </option>
                        <For each={chat.manualAllies()}>
                            {(key) => (
                                <option
                                    value={key}
                                    selected={chat.manualAlly() === key}
                                >
                                    {name(key)}
                                </option>
                            )}
                        </For>
                    </select>
                </label>
            </Show>
            <div
                class="flex min-h-32 flex-1 flex-col gap-3 overflow-y-auto p-4"
                role="log"
            >
                <Show when={!chat.isConfigured()}>
                    <p ref={configNotice} tabindex={-1} class="text-pg-mu">
                        {t("explain.notConfigured")}
                    </p>
                </Show>
                <Show when={!chat.isReady()}>
                    <p class="text-pg-dim">{waitingMessage()}</p>
                </Show>
                <Show
                    when={
                        chat.isConfigured() &&
                        chat.isReady() &&
                        chat.kitsLoading() &&
                        !chat.busy()
                    }
                >
                    <p role="status" class="text-pg-mu">
                        {t("matchupChat.loadingKits")}
                    </p>
                </Show>
                <For
                    each={
                        chat.briefing()?.status === "done"
                            ? chat.history().slice(1)
                            : chat.history()
                    }
                >
                    {(turn, index) => (
                        <p
                            class="max-w-[90%] whitespace-pre-wrap break-words rounded-lg border px-3 py-2 leading-[18px]"
                            classList={{
                                "self-end border-pg-ac/30 bg-pg-acb":
                                    turn.role === "user",
                                "self-start border-pg-ln bg-pg-s2":
                                    turn.role === "assistant",
                            }}
                        >
                            <Show
                                when={
                                    index() === 0 &&
                                    chat.briefing()?.status === "done"
                                }
                            >
                                <strong class="block">
                                    {t("matchupChat.briefing")}
                                </strong>
                            </Show>
                            {turn.content}
                        </p>
                    )}
                </For>
                <Show when={chat.question()}>
                    <p class="max-w-[90%] self-end whitespace-pre-wrap break-words rounded-lg border border-pg-ac/30 bg-pg-acb px-3 py-2 leading-[18px]">
                        {chat.question()}
                    </p>
                </Show>
                <Show when={chat.busy()}>
                    <p role="status" class="text-pg-mu">
                        {t(
                            chat.briefing()?.status === "loading"
                                ? "matchupChat.briefingBusy"
                                : "matchupChat.busy",
                        )}
                    </p>
                </Show>
                <Show when={chat.questionError()}>
                    {(error) => (
                        <p role="alert" class="text-pg-neg">
                            {t("matchupChat.error", { error: error() })}
                        </p>
                    )}
                </Show>
                <Show when={chat.briefingError()}>
                    {(error) => (
                        <p role="alert" class="text-pg-neg">
                            {t("matchupChat.briefingError", { error: error() })}
                        </p>
                    )}
                </Show>
                <Show
                    when={
                        chat.isReady() &&
                        chat.isConfigured() &&
                        chat.kitsUnavailable()
                    }
                >
                    <p role="status" class="text-pg-mu">
                        {t("matchupChat.kitsUnavailable")}
                    </p>
                </Show>
                <Show when={chat.manualBriefingReady()}>
                    <ProButton
                        type="button"
                        class="self-start"
                        onClick={() =>
                            void chat.generateBriefing(buildNames(), "manual")
                        }
                    >
                        {t("matchupChat.generateBriefing")}
                    </ProButton>
                </Show>
            </div>
            <form
                class="flex flex-col gap-2 border-t border-pg-ln px-4 py-3"
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
            >
                <div class="flex flex-wrap gap-1">
                    <For each={chat.questions()}>
                        {(question) => (
                            <button
                                type="button"
                                disabled={
                                    chat.busy() ||
                                    (chat.isConfigured() && blocked())
                                }
                                class="rounded border border-pg-ln2 px-2 py-1 text-left text-[11px] text-pg-mu hover:bg-pg-s2 disabled:opacity-60"
                                onClick={() =>
                                    submit(t(question as MessageKey))
                                }
                            >
                                {t(question as MessageKey)}
                            </button>
                        )}
                    </For>
                </div>
                <div class="flex gap-2">
                    <input
                        aria-label={t("matchupChat.compose")}
                        placeholder={t("matchupChat.compose")}
                        class="h-8 min-w-0 flex-1 rounded-md border border-pg-ln2 bg-pg-bg px-3 focus-visible:outline-pg-ac disabled:opacity-60"
                        disabled={!enabled()}
                        value={text()}
                        onInput={(event) => setText(event.currentTarget.value)}
                    />
                    <ProButton
                        variant="primary"
                        type="submit"
                        disabled={!enabled() || !text().trim()}
                    >
                        {t("matchupChat.send")}
                    </ProButton>
                </div>
                <p class="text-[11px] text-pg-dim">
                    {t("matchupChat.disclaimer")}
                </p>
                <Show when={chat.lastRequest()} keyed>
                    {(details) => <LlmRequestDisclosure request={details} />}
                </Show>
            </form>
        </ProPanel>
    );
}

export function DraftMatchupChat() {
    const { t } = useI18n();
    return (
        <DialogContent class="block max-w-md bg-pg-bg p-3 font-pro text-[13px] text-pg-tx [&>button:last-child]:right-5 [&>button:last-child]:top-5">
            <DialogTitle class="sr-only">{t("matchupChat.title")}</DialogTitle>
            <MatchupChatPanel
                class="h-[min(36rem,75vh)] [&>div:first-child]:pr-12"
                phase="champ-select"
            />
        </DialogContent>
    );
}
