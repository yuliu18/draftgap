import {
    ColumnDef,
    createSolidTable,
    getCoreRowModel,
    getSortedRowModel,
    Row,
    SortingState,
} from "@tanstack/solid-table";
import { createSignal, For, JSXElement, Show } from "solid-js";
import { BanRoleThreat, BanSuggestion } from "@draftgap/core/src/draft/bans";
import { LaneBanSuggestion } from "@draftgap/core/src/draft/lane-bans";
import { Role } from "@draftgap/core/src/models/Role";
import { useI18n } from "../../contexts/I18nContext";
import { useDraft } from "../../contexts/DraftContext";
import { useDataset } from "../../contexts/DatasetContext";
import { useDraftFilters } from "../../contexts/DraftFiltersContext";
import { useDraftSuggestions } from "../../contexts/DraftSuggestionsContext";
import { useUser } from "../../contexts/UserContext";
import { championName, championSortName } from "../../utils/i18n";
import { Icon } from "solid-heroicons";
import { cursorArrowRays } from "solid-heroicons/solid-mini";
import { hoverChampion, hoverPending } from "../../api/lcu-hover-api";
import { useMedia } from "../../hooks/useMedia";
import { createTableKeyboardNavigation } from "../../hooks/createTableKeyboardNavigation";
import { championMatchesSearch } from "../../utils/search";
import { focusSearch } from "./Search";
import { createMustSelectToast } from "../../utils/toast";
import { formatPercentage } from "../../utils/rating";
import { tooltip } from "../../directives/tooltip";
import { Table } from "../common/Table";
import ChampionCell from "../common/ChampionCell";
import { RoleIcon } from "../icons/roles/RoleIcon";
import { ChampionContextMenuContent } from "./ChampionContextMenu";
// eslint-disable-next-line
tooltip;

const DISPLAY_EPSILON = 0.00005;

function formatPoints(value: number) {
    const sign =
        value > DISPLAY_EPSILON ? "+" : value < -DISPLAY_EPSILON ? "-" : "";
    return `${sign}${formatPercentage(Math.abs(value))}`;
}

function pointsClass(value: number) {
    if (value > DISPLAY_EPSILON) return "text-winrate-good";
    if (value < -DISPLAY_EPSILON) return "text-winrate-meh";
    return "text-neutral-400";
}

function HeaderWithTooltip(props: { label: string; tooltip: JSXElement }) {
    return (
        <span
            // @ts-ignore
            use:tooltip={{ content: props.tooltip }}
        >
            {props.label}
        </span>
    );
}

function LaneDeltas(props: {
    deltas: { championKey: string; delta: number }[];
}) {
    const { t, localeTag } = useI18n();
    const { dataset } = useDataset();
    const { config } = useUser();

    return (
        <Show
            when={props.deltas.length > 0}
            fallback={
                <span class="text-neutral-400">{t("ban.lane.noData")}</span>
            }
        >
            <For each={props.deltas}>
                {(d) => (
                    <span class={pointsClass(d.delta / 100)}>
                        {t("ban.lane.against", {
                            name: championName(
                                dataset()!.championData[d.championKey],
                                config,
                            ),
                            value: d.delta.toLocaleString(localeTag(), {
                                signDisplay: "exceptZero",
                                minimumFractionDigits: 1,
                                maximumFractionDigits: 1,
                            }),
                        })}
                    </span>
                )}
            </For>
        </Show>
    );
}

function ThreatBreakdown(props: {
    threats: BanRoleThreat[];
    laneDeltas?: { championKey: string; delta: number }[];
}) {
    const { t, roleName } = useI18n();

    return (
        <div class="flex flex-col gap-1 text-base normal-case">
            <span class="text-neutral-400">
                {props.laneDeltas
                    ? t("ban.lane.threatTitle")
                    : t("ban.threatTitle")}
            </span>
            <Show when={props.laneDeltas}>
                <LaneDeltas deltas={props.laneDeltas!} />
            </Show>
            <For each={props.threats}>
                {(threat) => (
                    <div class="flex items-center gap-2">
                        <RoleIcon role={threat.role} class="h-5" />
                        <span class="w-20">{roleName(threat.role)}</span>
                        <span class="w-24 text-neutral-400">
                            {t("ban.pickShort", {
                                value: formatPercentage(threat.probability, 1),
                            })}
                        </span>
                        <span class={`w-20 ${pointsClass(threat.delta)}`}>
                            {t("ban.wr", { value: formatPoints(threat.delta) })}
                        </span>
                        <span class={pointsClass(Math.max(0, threat.threat))}>
                            {formatPoints(Math.max(0, threat.threat))}
                        </span>
                    </div>
                )}
            </For>
        </div>
    );
}

const ROLE_ICON_SIZE = 32;

function ThreatRoles(props: { roles: Role[] }) {
    const secondaryRoles = () => props.roles.slice(1);
    const secondarySize = () =>
        ROLE_ICON_SIZE / Math.max(2, secondaryRoles().length);

    return (
        <div class="flex items-center gap-0.5">
            <RoleIcon
                role={props.roles[0]!}
                style={{ height: `${ROLE_ICON_SIZE}px` }}
            />
            <Show when={secondaryRoles().length > 0}>
                <div
                    class="flex flex-col justify-center"
                    style={{ height: `${ROLE_ICON_SIZE}px` }}
                >
                    <For each={secondaryRoles()}>
                        {(role) => (
                            <RoleIcon
                                role={role}
                                class="opacity-75"
                                style={{ height: `${secondarySize()}px` }}
                            />
                        )}
                    </For>
                </div>
            </Show>
        </div>
    );
}

export default function BanTable() {
    const { dataset } = useDataset();
    const { config } = useUser();
    const { isDesktop } = useMedia();
    const { selection, select, banChampion } = useDraft();
    const { search } = useDraftFilters();
    const { banSuggestions, banLane } = useDraftSuggestions();
    const { banLaneMode, setBanLaneMode } = useDraft();
    const { t, roleName } = useI18n();

    const laneMode = () => banLane() !== undefined && banLaneMode();
    const laneDeltas = (suggestion: BanSuggestion) =>
        laneMode()
            ? ((suggestion as LaneBanSuggestion).laneDeltas ?? [])
            : undefined;
    const laneHeader = () => {
        const lane = banLane();
        if (!lane) return "";
        const role = roleName(lane.role);
        const names = lane.champions.map((c) =>
            championName(dataset()!.championData[c.championKey], config),
        );
        if (lane.source === "intent") {
            return t("ban.lane.intent", { role, name: names[0]! });
        }
        if (lane.source === "pool") {
            return t("ban.lane.pool", { role, names: names.join(", ") });
        }
        return t("ban.lane.none", { role });
    };

    const filteredSuggestions = () => {
        let filtered = banSuggestions();

        if (search()) {
            filtered = filtered.filter((s) =>
                championMatchesSearch(
                    dataset()!.championData[s.championKey],
                    search(),
                    config,
                ),
            );
        }

        return filtered;
    };

    const mainThreat = (suggestion: BanSuggestion) => suggestion.threats[0]!;

    const columns: ColumnDef<BanSuggestion>[] = [
        {
            id: "role",
            header: () => (
                <HeaderWithTooltip
                    label={t("ban.col.roles")}
                    tooltip={t("ban.col.roles.tip")}
                />
            ),
            accessorFn: (suggestion) => mainThreat(suggestion).role,
            cell: (info) => (
                <ThreatRoles
                    roles={info.row.original.threats.map((t) => t.role)}
                />
            ),
            meta: {
                headerClass: "w-1",
            },
            sortDescFirst: false,
        },
        {
            id: "champion",
            header: () => t("draft.col.champion"),
            accessorFn: (suggestion) => suggestion.championKey,
            cell: (info) => (
                <div class="flex items-center gap-2">
                    <ChampionCell championKey={info.getValue<string>()} />
                    <Show
                        when={
                            isDesktop && !config.disableLeagueClientIntegration
                        }
                    >
                        <button
                            type="button"
                            class="shrink-0 rounded p-0.5 text-pg-mu hover:text-pg-tx aria-disabled:opacity-40"
                            aria-label={t("draft.hover.label")}
                            title={t("draft.hover.label")}
                            aria-disabled={hoverPending()}
                            onKeyDown={(e) => {
                                if (e.key === "Enter") e.stopPropagation();
                            }}
                            onClick={(e) => {
                                e.stopPropagation();
                                const key = info.row.original.championKey;
                                void hoverChampion(
                                    key,
                                    championName(
                                        dataset()!.championData[key],
                                        config,
                                    ),
                                    "ban",
                                    t,
                                );
                            }}
                        >
                            <Icon path={cursorArrowRays} class="size-4" />
                        </button>
                    </Show>
                </div>
            ),
            sortingFn: (a, b, id) =>
                championSortName(
                    dataset()!.championData[a.getValue<string>(id)],
                    dataset()!.championData[b.getValue<string>(id)],
                    config,
                ),
        },
        {
            id: "pickrate",
            header: () => (
                <HeaderWithTooltip
                    label={t("ban.col.pickrate")}
                    tooltip={t("ban.col.pickrate.tip")}
                />
            ),
            accessorFn: (suggestion) => mainThreat(suggestion).probability,
            cell: (info) => (
                <div class="flex justify-end text-neutral-300">
                    {formatPercentage(info.getValue<number>(), 1)}
                </div>
            ),
        },
        {
            id: "delta",
            header: () => (
                <HeaderWithTooltip
                    label={t("ban.col.winrate")}
                    tooltip={t(
                        laneMode()
                            ? "ban.lane.winrate.tip"
                            : "ban.col.winrate.tip",
                    )}
                />
            ),
            accessorFn: (suggestion) => mainThreat(suggestion).delta,
            cell: (info) => (
                <div
                    class={`flex justify-end ${pointsClass(info.getValue<number>())}`}
                    style={{ "font-variant-numeric": "tabular-nums" }}
                >
                    {formatPoints(info.getValue<number>())}
                </div>
            ),
        },
        {
            id: "score",
            header: () => (
                <HeaderWithTooltip
                    label={t("ban.col.value")}
                    tooltip={t(
                        laneMode() ? "ban.lane.value.tip" : "ban.col.value.tip",
                    )}
                />
            ),
            accessorFn: (suggestion) => suggestion.score,
            cell: (info) => (
                <div
                    class={`flex justify-end ${pointsClass(info.getValue<number>())}`}
                    style={{ "font-variant-numeric": "tabular-nums" }}
                >
                    <span
                        // @ts-ignore
                        use:tooltip={{
                            content: (
                                <ThreatBreakdown
                                    threats={info.row.original.threats}
                                    laneDeltas={laneDeltas(info.row.original)}
                                />
                            ),
                        }}
                    >
                        {formatPoints(info.getValue<number>())}
                    </span>
                </div>
            ),
        },
    ];

    const [sorting, setSorting] = createSignal<SortingState>([]);
    const table = createSolidTable({
        get data() {
            return filteredSuggestions();
        },
        columns,
        state: {
            get sorting() {
                return sorting();
            },
        },
        onSortingChange: setSorting,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
    });

    function ban(row: Row<BanSuggestion>, e: MouseEvent | KeyboardEvent) {
        if (!selection.team) {
            createMustSelectToast(t);
            return;
        }

        banChampion(selection.team, selection.index, row.original.championKey);

        if (e instanceof KeyboardEvent) {
            focusSearch();
        }
    }

    createTableKeyboardNavigation("ban-table", (team) =>
        select(team, undefined, { type: "ban" }),
    );

    return (
        <>
            <Show when={banLane()}>
                <div class="flex shrink-0 items-center gap-2 border-b border-pg-ln px-3 py-1.5 text-[12px] text-pg-mu">
                    <span class="min-w-0 flex-1 truncate">
                        <Show when={laneMode()}>{laneHeader()}</Show>
                    </span>
                    <div class="flex shrink-0 gap-1" role="group">
                        <For
                            each={
                                [
                                    { lane: true, label: "ban.lane.modeLane" },
                                    { lane: false, label: "ban.lane.modeTeam" },
                                ] as const
                            }
                        >
                            {(mode) => (
                                <button
                                    type="button"
                                    aria-pressed={laneMode() === mode.lane}
                                    class="rounded-md px-2 py-0.5 hover:text-pg-tx aria-pressed:bg-pg-s1 aria-pressed:text-pg-tx focus-visible:outline-2 focus-visible:outline-pg-ac"
                                    onClick={() => setBanLaneMode(mode.lane)}
                                >
                                    {t(mode.label)}
                                </button>
                            )}
                        </For>
                    </div>
                </div>
            </Show>
            <Table
                table={table}
                onClickRow={ban}
                rowContextMenu={(row) => (
                    <ChampionContextMenuContent
                        championKey={row.original.championKey}
                        role={mainThreat(row.original).role}
                    />
                )}
                id="ban-table"
            />
        </>
    );
}
