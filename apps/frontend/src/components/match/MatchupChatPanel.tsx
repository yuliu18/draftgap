import {
    For,
    Show,
    createEffect,
    createSignal,
    createUniqueId,
    on,
} from "solid-js";
import { MessageKey } from "@draftgap/core/src/i18n/messages";
import { useMatchupChat } from "../../contexts/MatchupChatContext";
import { useI18n } from "../../contexts/I18nContext";
import { useDataset } from "../../contexts/DatasetContext";
import { useUser } from "../../contexts/UserContext";
import { championName } from "../../utils/i18n";
import { ProButton, ProPanel, ProPanelHead } from "../common/Pro";
import { LlmRequestDisclosure } from "../dialogs/ExplainDialog";

export function MatchupChatPanel(props: { class?: string; loading?: boolean }) {
    const chat = useMatchupChat();
    const { t, roleName } = useI18n();
    const { dataset } = useDataset();
    const { config } = useUser();
    const [text, setText] = createSignal("");
    const [showAllQuestions, setShowAllQuestions] = createSignal(false);
    const questionsId = createUniqueId();
    let configNotice: HTMLParagraphElement | undefined;
    let log: HTMLDivElement | undefined;
    createEffect(
        on([chat.history, chat.question], ([, question], previous) => {
            if (question || previous?.[1]) {
                queueMicrotask(() => {
                    if (log) log.scrollTop = log.scrollHeight;
                });
            }
        }),
    );
    const blocked = () => !chat.isReady() || chat.kitsLoading();
    const enabled = () => chat.isConfigured() && !chat.busy() && !blocked();
    const automaticAlly = () =>
        !chat.manualAllies().includes(chat.manualAlly() ?? "");
    const name = (key: string) => {
        const champ = dataset()?.championData[key];
        return champ ? championName(champ, config) : key;
    };
    const waitingMessage = () => {
        if (chat.phase() === "in-game") return t("matchupChat.waitingForGame");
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
        <ProPanel class={props.class} aria-label={t("matchupChat.title")}>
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
                        {chat.phase() === "champ-select"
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
                    chat.phase() === "champ-select" &&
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
                ref={log}
                class="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3"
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
                <Show
                    when={
                        chat.briefing()?.status === "done" && chat.history()[1]
                    }
                >
                    <div class="whitespace-pre-wrap break-words rounded-lg border border-pg-ln bg-pg-s2 px-3 py-2 leading-[18px]">
                        <strong class="block">
                            {t("matchupChat.briefing")}
                        </strong>
                        {chat.history()[1]?.content}
                    </div>
                </Show>
                <Show when={chat.briefing()?.status === "loading"}>
                    <p role="status" class="text-pg-mu">
                        {t("matchupChat.briefingBusy")}
                    </p>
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
                        onClick={() => void chat.generateManualBriefing()}
                    >
                        {t("matchupChat.generateBriefing")}
                    </ProButton>
                </Show>
                <For
                    each={
                        chat.briefing()?.status === "done"
                            ? chat.history().slice(2)
                            : chat.history()
                    }
                >
                    {(turn) => (
                        <p
                            class="max-w-[90%] whitespace-pre-wrap break-words rounded-lg border px-3 py-2 leading-[18px]"
                            classList={{
                                "self-end border-pg-ac/30 bg-pg-acb":
                                    turn.role === "user",
                                "self-start border-pg-ln bg-pg-s2":
                                    turn.role === "assistant",
                            }}
                        >
                            {turn.content}
                        </p>
                    )}
                </For>
                <Show when={chat.question()}>
                    <p class="max-w-[90%] self-end whitespace-pre-wrap break-words rounded-lg border border-pg-ac/30 bg-pg-acb px-3 py-2 leading-[18px]">
                        {chat.question()}
                    </p>
                </Show>
                <Show
                    when={
                        chat.busy() && chat.question() && !chat.questionError()
                    }
                >
                    <p role="status" class="text-pg-mu">
                        {t("matchupChat.busy")}
                    </p>
                </Show>
                <Show when={chat.questionError()}>
                    {(error) => (
                        <p role="alert" class="text-pg-neg">
                            {t("matchupChat.error", { error: error() })}
                        </p>
                    )}
                </Show>
                <Show when={chat.lastRequest()} keyed>
                    {(details) => <LlmRequestDisclosure request={details} />}
                </Show>
            </div>
            <form
                class="flex shrink-0 flex-col gap-2 border-t border-pg-ln p-3"
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
            >
                <div id={questionsId} class="grid grid-cols-2 gap-1">
                    <For
                        each={
                            showAllQuestions()
                                ? chat.questions()
                                : chat.questions().slice(0, 3)
                        }
                    >
                        {(question) => (
                            <button
                                type="button"
                                disabled={
                                    chat.busy() ||
                                    (chat.isConfigured() && blocked())
                                }
                                class="min-w-0 rounded border border-pg-ln2 px-2 py-1 text-left text-[11px] leading-tight text-pg-mu hover:bg-pg-s2 disabled:opacity-60"
                                onClick={() =>
                                    submit(t(question as MessageKey))
                                }
                            >
                                {t(question as MessageKey)}
                            </button>
                        )}
                    </For>
                    <Show when={chat.questions().length > 3}>
                        <button
                            type="button"
                            class="rounded px-2 py-1 text-left text-[11px] text-pg-mu hover:bg-pg-s2"
                            aria-controls={questionsId}
                            aria-expanded={showAllQuestions()}
                            onClick={() =>
                                setShowAllQuestions(!showAllQuestions())
                            }
                        >
                            {t(
                                showAllQuestions()
                                    ? "matchupChat.fewerQuestions"
                                    : "matchupChat.moreQuestions",
                            )}
                        </button>
                    </Show>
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
            </form>
        </ProPanel>
    );
}
