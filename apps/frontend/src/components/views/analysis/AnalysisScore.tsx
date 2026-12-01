import { For } from "solid-js";
import { Icon } from "solid-heroicons";
import { arrowLeft } from "solid-heroicons/solid-mini";
import { ratingToWinrate } from "@draftgap/core/src/rating/ratings";
import { ProButton, ProPanel, ProPanelHead } from "../../common/Pro";
import { useI18n } from "../../../contexts/I18nContext";
import { useUser } from "../../../contexts/UserContext";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import { useDraftView } from "../../../contexts/DraftViewContext";
import { cn } from "../../../utils/style";
import { tooltip } from "../../../directives/tooltip";
import { deltaClass, ratingToDelta, useAnalysisFormat } from "./analysisFormat";
// eslint-disable-next-line
tooltip;

/** A lead under this many points reads as an even draft. */
const EVEN_POINTS = 0.5;

type FactorKey = "champions" | "matchups" | "duos";

/** Back to the champion options. */
export function AnalysisBackButton() {
    const { t } = useI18n();
    const { setCurrentDraftView } = useDraftView();

    return (
        <ProButton
            size="sm"
            class="text-xs text-pg-tx"
            onClick={() => setCurrentDraftView({ type: "draft" })}
        >
            <Icon path={arrowLeft} class="size-3.5" />
            {t("pro.analysis.back")}
        </ProButton>
    );
}

/** Score panel: estimated win rates, split bar, reason and factor table. */
export function AnalysisScore() {
    const { t, teamName } = useI18n();
    const { config } = useUser();
    const { allyDraftAnalysis, opponentDraftAnalysis } = useDraftAnalysis();
    const format = useAnalysisFormat();

    const ally = () => allyDraftAnalysis()!;
    const rival = () => opponentDraftAnalysis()!;

    /**
     * Rating of each factor for both teams, the same numbers the old stat
     * cards showed. `diff` is the rating the factor adds to the ally total,
     * so the differences add up to it (matchups are one rating, seen from
     * the ally side).
     */
    const factors = () => {
        const rows: {
            key: FactorKey;
            ally: number;
            rival: number;
            diff: number;
        }[] = [];
        if (!config.ignoreChampionWinrates) {
            const a = ally().allyChampionRating.totalRating;
            const r = rival().allyChampionRating.totalRating;
            rows.push({ key: "champions", ally: a, rival: r, diff: a - r });
        }
        rows.push({
            key: "matchups",
            ally: ally().matchupRating.totalRating,
            rival: rival().matchupRating.totalRating,
            diff: ally().matchupRating.totalRating,
        });
        const da = ally().allyDuoRating.totalRating;
        const dr = rival().allyDuoRating.totalRating;
        rows.push({ key: "duos", ally: da, rival: dr, diff: da - dr });
        return rows;
    };

    const allyPoints = () => ratingToWinrate(ally().totalRating) * 100;
    const rivalPoints = () => ratingToWinrate(rival().totalRating) * 100;
    const lead = () => ratingToDelta(ally().totalRating);
    const barWidth = () =>
        (allyPoints() / (allyPoints() + rivalPoints())) * 100;

    const factorName = (key: FactorKey) =>
        ({
            champions: t("pro.analysis.by.champions"),
            matchups: t("pro.analysis.by.matchups"),
            duos: t("pro.analysis.by.duos"),
        })[key];

    const reason = () => {
        const total = lead();
        if (Math.abs(total) < EVEN_POINTS) return t("pro.analysis.even");

        // Factor with the largest absolute difference, preferring the ones
        // that push the same way as the lead.
        const rows = factors();
        const sameSide = rows.filter((r) => r.diff * total > 0);
        const top = [...(sameSide.length ? sameSide : rows)].sort(
            (a, b) => Math.abs(b.diff) - Math.abs(a.diff),
        )[0];

        return t(
            total > 0 ? "pro.analysis.advantage" : "pro.analysis.disadvantage",
            {
                pts: format.number(Math.abs(total)),
                factor: factorName(top.key),
            },
        );
    };

    const label = (key: FactorKey) =>
        ({
            champions: t("pro.analysis.factor.champions"),
            matchups: t("analysis.matchups"),
            duos: t("analysis.duos"),
        })[key];

    const factorTip = (key: FactorKey) => {
        const params = {
            team: teamName("ally"),
            teamLower: teamName("ally").toLowerCase(),
        };
        return {
            champions: t("card.teamChampions.tip", params),
            matchups: t("card.teamMatchups.tip", params),
            duos: t("card.teamDuos.tip", params),
        }[key];
    };

    const th = "px-4 py-2 text-right text-[11px] font-medium text-pg-dim";
    const td = "px-4 py-[9px] text-right tabular-nums";

    return (
        <ProPanel aria-labelledby="analysis-score-title">
            <ProPanelHead
                title={
                    <span id="analysis-score-title">
                        {t("app.tab.analysis")}
                    </span>
                }
                aside={<AnalysisBackButton />}
            />
            <div class="grid grid-cols-1 items-center gap-4 px-6 py-[18px] sm:grid-cols-[1fr_auto_1fr] sm:gap-6">
                <div class="flex flex-col gap-1">
                    <span class="text-[11px] text-pg-mu">
                        {t("pro.analysis.you")}
                    </span>
                    <span class="text-[32px] font-bold leading-none tabular-nums text-pg-ac">
                        {format.winrate(ally().totalRating)}
                    </span>
                </div>
                <div
                    class="w-full sm:w-[420px]"
                    role="img"
                    aria-label={t("pro.analysis.barLabel", {
                        ally: format.winrate(ally().totalRating),
                        rival: format.winrate(rival().totalRating),
                    })}
                >
                    <div class="h-2.5 overflow-hidden rounded-[5px] bg-pg-neg">
                        <div
                            class="h-full bg-pg-ac"
                            style={{ width: `${barWidth()}%` }}
                        />
                    </div>
                    <p class="mt-2 text-center text-xs text-pg-mu">
                        {reason()}
                    </p>
                </div>
                <div class="flex flex-col gap-1 sm:items-end sm:text-right">
                    <span class="text-[11px] text-pg-mu">
                        {t("col.opponent")}
                    </span>
                    <span class="text-[32px] font-bold leading-none tabular-nums text-pg-neg">
                        {format.winrate(rival().totalRating)}
                    </span>
                </div>
            </div>
            <div class="overflow-x-auto">
                <table
                    class="w-full border-collapse text-[13px] tabular-nums"
                    aria-label={t("pro.analysis.factors")}
                >
                    <thead>
                        <tr class="border-y border-pg-ln">
                            <th scope="col" class={cn(th, "text-left")}>
                                {t("pro.analysis.factor")}
                            </th>
                            <th scope="col" class={th}>
                                {t("pro.analysis.you")}
                            </th>
                            <th scope="col" class={th}>
                                {t("col.opponent")}
                            </th>
                            <th scope="col" class={th}>
                                {t("pro.analysis.diff")}
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <For each={factors()}>
                            {(row) => (
                                <tr class="border-b border-pg-ln">
                                    <td class={cn(td, "text-left")}>
                                        <span
                                            // @ts-ignore
                                            use:tooltip={{
                                                content: factorTip(row.key),
                                            }}
                                        >
                                            {label(row.key)}
                                        </span>
                                    </td>
                                    <td class={td}>
                                        {format.winrate(row.ally)}
                                    </td>
                                    <td class={td}>
                                        {format.winrate(row.rival)}
                                    </td>
                                    <td
                                        class={cn(
                                            td,
                                            "font-semibold",
                                            deltaClass(ratingToDelta(row.diff)),
                                        )}
                                    >
                                        {format.delta(ratingToDelta(row.diff))}
                                    </td>
                                </tr>
                            )}
                        </For>
                        <tr class="bg-pg-s2 font-bold">
                            <td class={cn(td, "text-left")}>
                                {t("col.total")}
                            </td>
                            <td class={td}>
                                {format.winrate(ally().totalRating)}
                            </td>
                            <td class={td}>
                                {format.winrate(rival().totalRating)}
                            </td>
                            <td class={cn(td, deltaClass(lead()))}>
                                {format.delta(lead())}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </ProPanel>
    );
}
