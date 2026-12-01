import { useI18n } from "../../../contexts/I18nContext";
import { useUser } from "../../../contexts/UserContext";
import { championSortName } from "../../../utils/i18n";
import {
    CellContext,
    ColumnDef,
    createSolidTable,
    getCoreRowModel,
    getSortedRowModel,
    SortingState,
} from "@tanstack/solid-table";
import { createSignal, JSX, Show } from "solid-js";
import { Team } from "@draftgap/core/src/models/Team";
import { AnalyzeDuoResult } from "@draftgap/core/src/draft/analysis";
import { ProChampion } from "./ProChampion";
import { WinrateText } from "./analysisFormat";
import { Table } from "../../common/Table";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import { useDataset } from "../../../contexts/DatasetContext";
import { WinrateDecompositionDialog } from "../../dialogs/WinrateDecompositionDialog";
import { Dialog } from "../../common/Dialog";

interface Props {
    team: Team;
    data?: () => AnalyzeDuoResult[];
    onClickChampion?: (championKey: string) => void;
    halfDuoRating?: boolean;
}

export function DuoResultTable(
    props: Props & JSX.HTMLAttributes<HTMLDivElement>,
) {
    const { dataset } = useDataset();
    const { t } = useI18n();
    const { config } = useUser();
    const { allyDraftAnalysis, opponentDraftAnalysis } = useDraftAnalysis();

    const [confidenceAnalysisModalIsOpen, setConfidenceAnalysisModalIsOpen] =
        createSignal(false);
    const [chosenResult, setChosenResult] = createSignal<{
        games: number;
        wins: number;
        rating: number;
    }>();

    const draftAnalysis = () =>
        props.team === "ally" ? allyDraftAnalysis() : opponentDraftAnalysis();

    const champion = (id: "A" | "B"): ColumnDef<AnalyzeDuoResult> => ({
        id: `champion${id}`,
        header: () => t("draft.col.champion"),
        accessorFn: (result) =>
            id === "A" ? result.championKeyA : result.championKeyB,
        cell: (info) => (
            <ProChampion
                championKey={info.getValue<string>()}
                role={
                    id === "A"
                        ? info.row.original.roleA
                        : info.row.original.roleB
                }
            />
        ),
        meta: {
            align: "left",
            cellClass: "h-10 cursor-pointer hover:bg-pg-s2",
            onClickCell: (
                e: MouseEvent,
                info: CellContext<AnalyzeDuoResult, unknown>,
            ) => {
                e.stopPropagation();
                props.onClickChampion?.(info.getValue<string>());
            },
        },
        sortingFn: (a, b, columnId) =>
            championSortName(
                dataset()!.championData[a.getValue<string>(columnId)],
                dataset()!.championData[b.getValue<string>(columnId)],
                config,
            ),
    });

    const columns: ColumnDef<AnalyzeDuoResult>[] = [
        champion("A"),
        champion("B"),
        {
            id: "Winrate",
            header: () => t("draft.col.winrate"),
            accessorFn: (duo) => duo.rating,
            cell: (info) => (
                <WinrateText
                    rating={info.getValue<number>()}
                    games={info.row.original.games}
                />
            ),
            meta: {
                align: "right",
                cellClass: "h-10 cursor-pointer hover:bg-pg-s2",
                onClickCell: (
                    e: MouseEvent,
                    info: CellContext<AnalyzeDuoResult, unknown>,
                ) => {
                    e.stopPropagation();
                    setChosenResult(info.row.original);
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

            const data = draftAnalysis()?.allyDuoRating?.duoResults;
            if (!data) {
                return [];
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
