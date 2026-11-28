import { For, JSX, Show, createMemo, createSignal } from "solid-js";
import { format } from "date-fns";
import { useDraftFilters } from "../../contexts/DraftFiltersContext";
import { useDataset } from "../../contexts/DatasetContext";
import { useI18n } from "../../contexts/I18nContext";
import { useUser } from "../../contexts/UserContext";
import { usePersonal } from "../../contexts/PersonalContext";
import { useOpenBuild } from "../../hooks/useOpenBuild";
import { createFocusSuggestion } from "../../hooks/createFocusSuggestion";
import { championName } from "../../utils/i18n";
import { getLaneMatchup } from "../../utils/lane-matchup";
import { formatPercent, formatSigned, signClass } from "../../utils/format";
import { cn } from "../../utils/style";
import { ChampionIcon } from "../icons/ChampionIcon";
import { Dialog, DialogTrigger } from "../common/Dialog";
import { ExplainDialog } from "../dialogs/ExplainDialog";
import { ProButton, ProPanel, ProPanelHead } from "../common/Pro";

function Portrait(props: {
    championKey: string | undefined;
    red?: boolean;
    compact?: boolean;
}) {
    return (
        <span
            class={cn(
                "flex size-14 items-center justify-center overflow-hidden rounded border bg-[repeating-linear-gradient(135deg,#1b2028_0_6px,#171b21_6px_12px)]",
                props.compact && "size-8",
                props.red
                    ? "border-pg-red-ln"
                    : "border-pg-ac shadow-[0_0_0_1px_var(--color-pg-ac)]",
            )}
        >
            <Show
                when={props.championKey}
                fallback={<span class="text-pg-dim">?</span>}
            >
                <ChampionIcon
                    championKey={props.championKey!}
                    size={props.compact ? 30 : 54}
                    class="rounded-none"
                />
            </Show>
        </span>
    );
}

function Stat(props: { label: string; children: JSX.Element }) {
    return (
        <div class="flex h-8 items-center justify-between border-b border-pg-ln">
            <dt class="text-pg-mu">{props.label}</dt>
            <dd class="font-semibold tabular-nums">{props.children}</dd>
        </div>
    );
}

function ExplainSuggestionsButton(props: { compact?: boolean }) {
    const { displayedSuggestions } = useDraftFilters();
    const { t } = useI18n();
    const [open, setOpen] = createSignal(false);
    return (
        <Dialog open={open()} onOpenChange={setOpen}>
            <DialogTrigger
                as={ProButton}
                size={props.compact ? "sm" : "lg"}
                class="justify-start font-normal text-pg-mu"
            >
                {t("draft.explain")}
            </DialogTrigger>
            <Show when={open()}>
                <ExplainDialog suggestions={displayedSuggestions()} />
            </Show>
        </Dialog>
    );
}

export function LanePanel(props: { class?: string; compact?: boolean }) {
    const { dataset, dataset30Days } = useDataset();
    const { t, roleName, localeTag, dateLocale } = useI18n();
    const { config } = useUser();
    const { matches } = usePersonal();
    const openBuild = useOpenBuild();

    const { team, enemyComp, focus } = createFocusSuggestion();

    const matchup = () =>
        focus()
            ? getLaneMatchup(focus()!, enemyComp(), dataset30Days())
            : undefined;

    const nameOf = (key: string) =>
        championName(dataset()!.championData[key], config);

    const latest = createMemo(() => {
        const current = focus();
        if (!current || team() !== "ally") return [];
        return [...matches()]
            .filter((m) => m.championKey === current.championKey)
            .sort((a, b) => b.timestamp - a.timestamp)
            .slice(0, 3);
    });

    const kda = (perf: {
        kills?: number;
        deaths?: number;
        assists?: number;
    }) =>
        perf.kills === undefined ||
        perf.deaths === undefined ||
        perf.assists === undefined
            ? "—"
            : `${perf.kills}/${perf.deaths}/${perf.assists}`;

    return (
        <ProPanel aria-labelledby="lane-title" class={props.class}>
            <ProPanelHead
                title={<span id="lane-title">{t("pro.lane.title")}</span>}
                aside={focus() ? roleName(focus()!.role) : undefined}
                class={props.compact ? "h-7" : undefined}
            />
            <div
                class={
                    props.compact ? undefined : "min-h-0 flex-1 overflow-y-auto"
                }
            >
                <Show
                    when={focus()}
                    fallback={
                        <div
                            class={cn(
                                "flex flex-col gap-2 p-4",
                                props.compact && "items-start px-3 py-2",
                            )}
                        >
                            <p class="text-pg-dim">
                                {t("pro.lane.noChampion")}
                            </p>
                            <Show when={team() === "ally"}>
                                <ExplainSuggestionsButton
                                    compact={props.compact}
                                />
                            </Show>
                        </div>
                    }
                >
                    {(current) => (
                        <div
                            class={cn(
                                "flex flex-col gap-4 p-4",
                                props.compact && "gap-1 px-3 py-1.5",
                            )}
                        >
                            <div
                                class={cn(
                                    "flex items-center justify-between",
                                    props.compact && "justify-start gap-2",
                                )}
                            >
                                <Portrait
                                    championKey={current().championKey}
                                    compact={props.compact}
                                />
                                <span class="text-pg-dim">
                                    {t("pro.lane.vs")}
                                </span>
                                <Portrait
                                    championKey={matchup()?.opponentKey}
                                    compact={props.compact}
                                    red
                                />
                            </div>
                            <Show when={!props.compact}>
                                <Show
                                    when={matchup()}
                                    fallback={
                                        <p class="text-pg-dim">
                                            {t("pro.lane.noOpponent")}
                                        </p>
                                    }
                                >
                                    {(lane) => (
                                        <dl>
                                            <Show
                                                when={
                                                    lane().winrate !== undefined
                                                }
                                            >
                                                <Stat label={t("pro.lane.wr")}>
                                                    {formatPercent(
                                                        lane().winrate!,
                                                        1,
                                                        localeTag(),
                                                    )}
                                                </Stat>
                                            </Show>
                                            <Show
                                                when={
                                                    lane().delta !== undefined
                                                }
                                            >
                                                <Stat
                                                    label={t("pro.lane.delta")}
                                                >
                                                    <span
                                                        class={signClass(
                                                            lane().delta,
                                                        )}
                                                    >
                                                        {formatSigned(
                                                            lane().delta!,
                                                            1,
                                                            localeTag(),
                                                        )}
                                                    </span>
                                                </Stat>
                                            </Show>
                                        </dl>
                                    )}
                                </Show>
                            </Show>
                            <div
                                class={cn(
                                    "flex flex-col gap-2",
                                    props.compact && "flex-row items-center",
                                )}
                            >
                                <ProButton
                                    variant="primary"
                                    size={props.compact ? "sm" : "lg"}
                                    onClick={() =>
                                        openBuild(
                                            current().championKey,
                                            current().role,
                                        )
                                    }
                                >
                                    {t("pro.buildOf", {
                                        name: nameOf(current().championKey),
                                    })}
                                </ProButton>
                                <Show when={team() === "ally"}>
                                    <ExplainSuggestionsButton
                                        compact={props.compact}
                                    />
                                </Show>
                            </div>
                            <Show when={!props.compact && team() === "ally"}>
                                <div>
                                    <h3 class="flex h-8 items-center border-b border-pg-ln text-xs font-semibold text-pg-mu">
                                        {t("pro.lane.latest", {
                                            name: nameOf(current().championKey),
                                        })}
                                    </h3>
                                    <Show
                                        when={latest().length > 0}
                                        fallback={
                                            <p class="py-2 text-pg-dim">
                                                {t("pro.lane.noGames", {
                                                    name: nameOf(
                                                        current().championKey,
                                                    ),
                                                })}
                                            </p>
                                        }
                                    >
                                        <For each={latest()}>
                                            {(match) => (
                                                <div class="flex h-8 items-center justify-between border-b border-pg-ln">
                                                    <span class="text-pg-mu">
                                                        {format(
                                                            new Date(
                                                                match.timestamp,
                                                            ),
                                                            "d MMM",
                                                            {
                                                                locale: dateLocale(),
                                                            },
                                                        )}
                                                    </span>
                                                    <span
                                                        class={cn(
                                                            "font-semibold",
                                                            match.win
                                                                ? "text-pg-pos"
                                                                : "text-pg-neg",
                                                        )}
                                                    >
                                                        {match.win
                                                            ? t("pro.win")
                                                            : t("pro.loss")}
                                                    </span>
                                                    <span class="text-pg-mu tabular-nums">
                                                        {match.perf
                                                            ? kda(match.perf)
                                                            : "—"}
                                                    </span>
                                                </div>
                                            )}
                                        </For>
                                    </Show>
                                </div>
                            </Show>
                        </div>
                    )}
                </Show>
            </div>
        </ProPanel>
    );
}
