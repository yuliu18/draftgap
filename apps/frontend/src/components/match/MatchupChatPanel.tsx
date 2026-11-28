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
import { Icon } from "solid-heroicons";
import { informationCircle, lightBulb } from "solid-heroicons/solid-mini";
import { ProButton, ProPanel, ProPanelHead } from "../common/Pro";
import { Markdown } from "../common/Markdown";
import { LlmRequestDisclosure } from "../dialogs/ExplainDialog";

export function MatchupChatPanel(props: { class?: string; loading?: boolean }) {
    const chat = useMatchupChat();
    const { t, roleName } = useI18n();
    const { dataset } = useDataset();
    const { config } = useUser();
    const [text, setText] = createSignal("");
    // Secondary parts stay behind buttons so the answers get the room.
    const [showQuestions, setShowQuestions] = createSignal(false);
    const [showDetails, setShowDetails] = createSignal(false);
    const questionsId = createUniqueId();
    const detailsId = createUniqueId();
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
        else setShowQuestions(false);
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
                    <>
                        <span class="rounded border border-pg-ln2 bg-pg-s2 px-2 py-0.5">
                            {chat.phase() === "champ-select"
                                ? t("nav.select")
                                : t(
                                      props.loading
                                          ? "match.loadingPhase"
                                          : "match.live",
                                  )}
                        </span>
                        <button
                            type="button"
                            class="-mr-1 flex size-6 items-center justify-center rounded text-pg-mu hover:bg-pg-s2 hover:text-pg-tx aria-expanded:text-pg-ac focus-visible:outline-2 focus-visible:outline-pg-ac"
                            aria-label={t("matchupChat.details")}
                            title={t("matchupChat.details")}
                            aria-controls={detailsId}
                            aria-expanded={showDetails()}
                            onClick={() => setShowDetails(!showDetails())}
                        >
                            <Icon path={informationCircle} class="size-4" />
                        </button>
                    </>
                }
            />
            <Show when={showDetails()}>
                <div
                    id={detailsId}
                    class="flex max-h-[45%] shrink-0 flex-col gap-2 overflow-y-auto border-b border-pg-ln p-3 text-[11px] text-pg-dim"
                >
                    <p>{t("matchupChat.disclaimer")}</p>
                    <Show when={chat.lastRequest()} keyed>
                        {(details) => (
                            <LlmRequestDisclosure request={details} />
                        )}
                    </Show>
                </div>
            </Show>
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
                    <div class="break-words rounded-lg border border-pg-ln bg-pg-s2 px-3 py-2 leading-[18px]">
                        <strong class="mb-1.5 block text-[11px] uppercase tracking-wide text-pg-mu">
                            {t("matchupChat.briefing")}
                        </strong>
                        <Markdown text={chat.history()[1]?.content ?? ""} />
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
                        <Show
                            when={turn.role === "assistant"}
                            fallback={
                                <p class="max-w-[90%] self-end whitespace-pre-wrap break-words rounded-lg border border-pg-ac/30 bg-pg-acb px-3 py-2 leading-[18px]">
                                    {turn.content}
                                </p>
                            }
                        >
                            <Markdown
                                class="self-stretch rounded-lg border border-pg-ln bg-pg-s2 px-3 py-2 leading-[18px]"
                                text={turn.content}
                            />
                        </Show>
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
            </div>
            <form
                class="flex shrink-0 flex-col gap-2 border-t border-pg-ln p-3"
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
            >
                <Show when={showQuestions()}>
                    <div id={questionsId} class="grid grid-cols-2 gap-1">
                        <For each={chat.questions()}>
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
                    </div>
                </Show>
                <div class="flex gap-2">
                    <button
                        type="button"
                        class="flex size-8 shrink-0 items-center justify-center rounded-md border border-pg-ln2 text-pg-mu hover:bg-pg-s2 hover:text-pg-tx aria-expanded:border-pg-ac/40 aria-expanded:text-pg-ac focus-visible:outline-2 focus-visible:outline-pg-ac"
                        aria-label={t("matchupChat.suggestions")}
                        title={t("matchupChat.suggestions")}
                        aria-controls={questionsId}
                        aria-expanded={showQuestions()}
                        onClick={() => setShowQuestions(!showQuestions())}
                    >
                        <Icon path={lightBulb} class="size-4" />
                    </button>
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
            </form>
        </ProPanel>
    );
}
