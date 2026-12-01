import { useI18n } from "../../../contexts/I18nContext";
import { useUser } from "../../../contexts/UserContext";
import { championSortName } from "../../../utils/i18n";
import {
    CellContext,
    ColumnDef,
    Row,
    createSolidTable,
    getCoreRowModel,
    getSortedRowModel,
    SortingState,
} from "@tanstack/solid-table";
import { createSignal, JSX, Show } from "solid-js";
import { Team } from "@draftgap/core/src/models/Team";
import { AnalyzeMatchupResult } from "@draftgap/core/src/draft/analysis";
import { Table } from "../../common/Table";
import { ProChampion } from "./ProChampion";
import { WinrateText } from "./analysisFormat";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import { useDataset } from "../../../contexts/DatasetContext";
import { Dialog } from "../../common/Dialog";
import { WinrateDecompositionDialog } from "../../dialogs/WinrateDecompositionDialog";

interface Props {
    showAll: boolean;
    data?: () => AnalyzeMatchupResult[];
    onClickChampion?: (team: Team, championKey: string) => void;
    truncateChampionNames?: boolean;
}

export function MatchupResultTable(
    props: Props & JSX.HTMLAttributes<HTMLDivElement>,
) {
    const { dataset } = useDataset();
    const { t } = useI18n();
    const { config } = useUser();
    const { allyDraftAnalysis } = useDraftAnalysis();

    const [confidenceAnalysisModalIsOpen, setConfidenceAnalysisModalIsOpen] =
        createSignal(false);
    const [chosenResult, setChosenResult] = createSignal<{
        games: number;
        wins: number;
        rating: number;
    }>();

    const clickChampion =
        (team: Team) =>
        // eslint-disable-next-line solid/reactivity
        (e: MouseEvent, info: CellContext<AnalyzeMatchupResult, unknown>) => {
            e.stopPropagation();
            props.onClickChampion?.(team, info.getValue<string>());
        };

    const sortByName = (
        a: Row<AnalyzeMatchupResult>,
        b: Row<AnalyzeMatchupResult>,
        id: string,
    ) =>
        championSortName(
            dataset()!.championData[a.getValue<string>(id)],
            dataset()!.championData[b.getValue<string>(id)],
            config,
        );

    const clickable = "h-10 cursor-pointer hover:bg-pg-s2";

    const columns: ColumnDef<AnalyzeMatchupResult>[] = [
        {
            id: "Ally",
            header: () => t("col.ally"),
            accessorFn: (result) => result.championKeyA,
            cell: (info) => (
                <ProChampion
                    championKey={info.getValue<string>()}
                    role={info.row.original.roleA}
                />
            ),
            meta: {
                align: "left",
                cellClass: clickable,
                onClickCell: clickChampion("ally"),
            },
            sortingFn: sortByName,
        },
        {
            id: "Winrate",
            header: () => t("draft.col.winrate"),
            accessorFn: (result) => result.rating,
            cell: (info) => (
                <WinrateText
                    rating={info.getValue<number>()}
                    games={info.row.original.games}
                />
            ),
            meta: {
                align: "right",
                cellClass: clickable,
                onClickCell: (
                    e: MouseEvent,
                    info: CellContext<AnalyzeMatchupResult, unknown>,
                ) => {
                    e.stopPropagation();
                    setChosenResult(info.row.original);
                    setConfidenceAnalysisModalIsOpen(true);
                },
            },
        },
        {
            id: "winner",
            header: () => t("col.winner"),
            accessorFn: (result) => result.rating > 0,
            cell: (info) => (
                <span
                    class={
                        info.getValue<boolean>() ? "text-pg-ac" : "text-pg-neg"
                    }
                    aria-hidden="true"
                >
                    {info.getValue<boolean>() ? "←" : "→"}
                </span>
            ),
            meta: { align: "right", cellClass: "h-10 text-center" },
        },
        {
            id: "Opponent",
            header: () => t("col.opponent"),
            accessorFn: (result) => result.championKeyB,
            cell: (info) => (
                <ProChampion
                    championKey={info.getValue<string>()}
                    role={info.row.original.roleB}
                />
            ),
            sortingFn: sortByName,
            meta: {
                align: "left",
                cellClass: clickable,
                onClickCell: clickChampion("opponent"),
            },
        },
        {
            id: "opponent-winrate",
            header: () => t("draft.col.winrate"),
            accessorFn: (result) => -result.rating,
            cell: (info) => (
                <WinrateText
                    rating={info.getValue<number>()}
                    games={info.row.original.games}
                />
            ),
            meta: {
                align: "right",
                cellClass: clickable,
                onClickCell: (
                    e: MouseEvent,
                    info: CellContext<AnalyzeMatchupResult, unknown>,
                ) => {
                    e.stopPropagation();
                    setChosenResult({
                        ...info.row.original,
                        rating: -info.row.original.rating,
                        wins: info.row.original.games - info.row.original.wins,
                    });
                    setConfidenceAnalysisModalIsOpen(true);
                },
            },
        },
    ];

    const [sorting, setSorting] = createSignal<SortingState>([]);
    const table = createSolidTable({
        get data() {
            if (props.data) {
                return props.data();
            }

            let data = allyDraftAnalysis()?.matchupRating?.matchupResults;
            if (!data) {
                return [];
            }

            if (!props.showAll) {
                data = data.filter((m) => m.roleA === m.roleB);
            }

            return data.sort((a, b) => a.roleA - b.roleA || a.roleB - b.roleB);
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

    return (
        <>
            <Table table={table} variant="pro" {...props} />
            <Show when={chosenResult() !== undefined}>
                <Dialog
                    open={confidenceAnalysisModalIsOpen()}
                    onOpenChange={setConfidenceAnalysisModalIsOpen}
                >
                    <WinrateDecompositionDialog data={chosenResult()!} />
                </Dialog>
            </Show>
        </>
    );
}
