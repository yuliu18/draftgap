import { Component, createMemo, createSignal, For, Show } from "solid-js";
import { Role } from "@draftgap/core/src/models/Role";
import { Team } from "@draftgap/core/src/models/Team";
import {
    AnalyzeChampionResult,
    AnalyzeDuoResult,
    AnalyzeMatchupResult,
} from "@draftgap/core/src/draft/analysis";
import { useI18n } from "../../../contexts/I18nContext";
import { useUser } from "../../../contexts/UserContext";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import { cn } from "../../../utils/style";
import { tooltip } from "../../../directives/tooltip";
import { ProPanel, ProPanelHead } from "../../common/Pro";
import { Dialog } from "../../common/Dialog";
import { WinrateDecompositionDialog } from "../../dialogs/WinrateDecompositionDialog";
import { ProChampion } from "./ProChampion";
import { deltaClass, ratingToDelta, useAnalysisFormat } from "./analysisFormat";
// eslint-disable-next-line
tooltip;

type Props = {
    team: Team;
    class?: string;
    onClickChampion?: (championKey: string) => void;
};

type ChampionContribution = {
    role: Role;
    championKey: string;
    base?: AnalyzeChampionResult;
    baseRating: number;
    duoRating: number;
    matchupRating: number;
    totalRating: number;
};

/** One team, champion by champion: base, matchups, duos and total. */
export const TotalChampionContributionTable: Component<Props> = (props) => {
    const { config } = useUser();
    const { t } = useI18n();
    const format = useAnalysisFormat();
    const {
        allyTeamComp,
        opponentTeamComp,
        allyDraftAnalysis,
        opponentDraftAnalysis,
    } = useDraftAnalysis();

    const [dialogOpen, setDialogOpen] = createSignal(false);
    const [chosen, setChosen] = createSignal<AnalyzeChampionResult>();

    const draftResult = () =>
        props.team === "ally" ? allyDraftAnalysis() : opponentDraftAnalysis();

    const rows = createMemo((): ChampionContribution[] => {
        const result = draftResult();
        if (!result) return [];

        const comp =
            props.team === "ally" ? allyTeamComp() : opponentTeamComp();
        const champions = [...comp.entries()].sort((a, b) => a[0] - b[0]);

        const baseByKey = new Map<string, AnalyzeChampionResult>();
        for (const r of result.allyChampionRating.championResults) {
            baseByKey.set(r.championKey, r);
        }
        const duosByKey = new Map<string, AnalyzeDuoResult[]>();
        for (const r of result.allyDuoRating.duoResults) {
            for (const key of [r.championKeyA, r.championKeyB]) {
                duosByKey.set(key, [...(duosByKey.get(key) ?? []), r]);
            }
        }
        const matchupsByKey = new Map<string, AnalyzeMatchupResult[]>();
        for (const r of result.matchupRating.matchupResults) {
            matchupsByKey.set(r.championKeyA, [
                ...(matchupsByKey.get(r.championKeyA) ?? []),
                r,
            ]);
        }

        return champions.map(([role, championKey]) => {
            const base = baseByKey.get(championKey);
            const baseRating = base?.rating ?? 0;
            const matchupRating = (matchupsByKey.get(championKey) ?? []).reduce(
                (acc, r) => acc + r.rating,
                0,
            );
            const duoRating = (duosByKey.get(championKey) ?? []).reduce(
                (acc, r) => acc + r.rating / 2,
                0,
            );
            return {
                role,
                championKey,
                base,
                baseRating,
                matchupRating,
                duoRating,
                totalRating: baseRating + matchupRating + duoRating,
            };
        });
    });

    const tip = () => (
        <>
            {t("analysis.contrib.intro")}
            <br />
            <br />
            <strong>{t("col.base")}</strong>: {t("analysis.contrib.base")}
            <br />
            <strong>{t("col.matchup")}</strong>: {t("analysis.contrib.matchup")}
            <br />
            <strong>{t("col.duo")}</strong>: {t("analysis.contrib.duo")}
            <br />
            <strong>{t("col.total")}</strong>: {t("analysis.contrib.total")}
        </>
    );

    const th = "px-4 py-2 text-right text-[11px] font-medium text-pg-dim";
    const td = "px-4 py-[9px] text-right tabular-nums";
    const delta = (rating: number) => (
        <td class={cn(td, "font-semibold", deltaClass(ratingToDelta(rating)))}>
            {format.delta(ratingToDelta(rating))}
        </td>
    );

    return (
        <ProPanel class={props.class}>
            <ProPanelHead
                title={
                    <span
                        // @ts-ignore
                        use:tooltip={{ content: tip() }}
                    >
                        {props.team === "ally"
                            ? t("pro.analysis.allyByChampion")
                            : t("pro.analysis.opponentByChampion")}
                    </span>
                }
            />
            <div class="overflow-x-auto">
                <table class="w-full border-collapse text-[13px] tabular-nums">
                    <thead>
                        <tr class="border-b border-pg-ln">
                            <th scope="col" class={cn(th, "text-left")}>
                                {t("draft.col.champion")}
                            </th>
                            <Show when={!config.ignoreChampionWinrates}>
                                <th scope="col" class={th}>
                                    {t("col.base")}
                                </th>
                            </Show>
                            <th scope="col" class={th}>
                                {t("pro.analysis.col.matchup")}
                            </th>
                            <th scope="col" class={th}>
                                {t("col.duo")}
                            </th>
                            <th scope="col" class={th}>
                                {t("col.total")}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <For each={rows()}>
                            {(row) => (
                                <tr class="border-b border-pg-ln last:border-b-0">
                                    <td class={cn(td, "text-left")}>
                                        <button
                                            type="button"
                                            class="max-w-full text-left hover:text-pg-ac focus-visible:outline-2 focus-visible:outline-pg-ac"
                                            onClick={() =>
                                                props.onClickChampion?.(
                                                    row.championKey,
                                                )
                                            }
                                        >
                                            <ProChampion
                                                championKey={row.championKey}
                                                role={row.role}
                                            />
                                        </button>
                                    </td>
                                    <Show when={!config.ignoreChampionWinrates}>
                                        <td class={td}>
                                            <button
                                                type="button"
                                                disabled={!row.base}
                                                class="tabular-nums hover:text-pg-ac focus-visible:outline-2 focus-visible:outline-pg-ac"
                                                onClick={() => {
                                                    setChosen(row.base);
                                                    setDialogOpen(true);
                                                }}
                                            >
                                                {format.points(row.baseRating)}
                                            </button>
                                        </td>
                                    </Show>
                                    {delta(row.matchupRating)}
                                    {delta(row.duoRating)}
                                    <td class={td}>
                                        {format.points(row.totalRating)}
                                    </td>
                                </tr>
                            )}
                        </For>
                    </tbody>
                </table>
                <Show when={rows().length === 0}>
                    <p class="px-4 py-6 text-center text-pg-mu">
                        {t("pro.analysis.empty")}
                    </p>
                </Show>
            </div>
            <Show when={props.team === "opponent"}>
                <p class="m-0 px-4 pb-3 pt-2 text-xs text-pg-dim">
                    {t("pro.analysis.note")}
                </p>
            </Show>
            <Show when={chosen() !== undefined}>
                <Dialog open={dialogOpen()} onOpenChange={setDialogOpen}>
                    <WinrateDecompositionDialog data={chosen()!} />
                </Dialog>
            </Show>
        </ProPanel>
    );
};
