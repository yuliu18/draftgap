import { Team } from "@draftgap/core/src/models/Team";
import { ChampionIcon } from "../icons/ChampionIcon";
import { MatchupResultTable } from "../views/analysis/MatchupResultTable";
import { StatRow } from "../views/builds/StatRow";
import { WinrateText } from "../views/analysis/analysisFormat";
import { tooltip } from "../../directives/tooltip";
import { DuoResultTable } from "../views/analysis/DuoResultTable";
import { useDraftAnalysis } from "../../contexts/DraftAnalysisContext";
import { useDataset } from "../../contexts/DatasetContext";
import { DialogContent, DialogTitle } from "../common/Dialog";
import { cn } from "../../utils/style";
import { displayNameByStatsSite, linkByStatsSite } from "../../utils/sites";
import { useUser } from "../../contexts/UserContext";
import { championName } from "../../utils/i18n";
import { useI18n } from "../../contexts/I18nContext";
// eslint-disable-next-line
tooltip;

type Props = {
    team: Team;
    championKey: string;
    openChampionDraftAnalysisModal: (team: Team, championKey: string) => void;
};

export function ChampionDraftAnalysisDialog(props: Props) {
    const { dataset } = useDataset();
    const { t, roleName, teamName } = useI18n();

    const {
        allyDraftAnalysis: allyDraftResult,
        opponentDraftAnalysis: opponentDraftResult,
        allyTeamComp,
        opponentTeamComp,
    } = useDraftAnalysis();
    const { config } = useUser();

    const draftResult = () =>
        props.team === "ally" ? allyDraftResult() : opponentDraftResult();
    const teamComp = () =>
        props.team === "ally" ? allyTeamComp() : opponentTeamComp();

    const champion = () => dataset()!.championData[props.championKey];
    const name = () => championName(champion(), config);
    const role = () =>
        [...teamComp()].find(
            ([, championKey]) => championKey === props.championKey,
        )?.[0];

    const isChampion = (r: { championKeyA: string; championKeyB: string }) =>
        r.championKeyA === props.championKey ||
        r.championKeyB === props.championKey;

    // The same totals the draft analysis view shows for one champion.
    const baseChampionRating = () =>
        draftResult()?.allyChampionRating.championResults.find(
            (r) => r.championKey === props.championKey,
        )?.rating ?? 0;
    const duoRating = () =>
        (draftResult()?.allyDuoRating.duoResults ?? [])
            .filter(isChampion)
            .reduce((acc, r) => acc + r.rating / 2, 0);
    const matchupRating = () =>
        (draftResult()?.matchupRating.matchupResults ?? [])
            .filter(isChampion)
            .reduce((acc, r) => acc + r.rating, 0);
    const totalRating = () =>
        baseChampionRating() + duoRating() + matchupRating();

    return (
        <DialogContent class="max-w-3xl border-pg-ln bg-pg-s1 p-5 font-pro text-[13px] text-pg-tx">
            <div class="flex items-center gap-3 pr-8">
                <ChampionIcon
                    championKey={props.championKey}
                    size={40}
                    class="rounded-md!"
                />
                <div class="flex min-w-0 flex-col justify-center">
                    <DialogTitle class="truncate text-base font-semibold normal-case leading-5 text-pg-tx">
                        {name()}
                    </DialogTitle>
                    <span class="text-xs text-pg-mu">
                        {teamName(props.team)} {roleName(role()!)}
                    </span>
                </div>
                <a
                    class={cn(
                        "ml-auto inline-flex h-8 items-center justify-center whitespace-nowrap rounded-md border border-pg-ln2 bg-pg-s2 px-3 transition-colors hover:border-pg-mu focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pg-ac",
                    )}
                    href={linkByStatsSite(
                        config.defaultStatsSite,
                        champion().id,
                        role()!,
                    )}
                    target="_blank"
                >
                    {displayNameByStatsSite(config.defaultStatsSite)}
                </a>
            </div>
            <StatRow
                stats={[
                    {
                        label: t("card.champion"),
                        value: <WinrateText rating={baseChampionRating()} />,
                        tip: <>{t("card.champBase.tip", { name: name() })}</>,
                    },
                    {
                        label: t("card.matchups"),
                        value: <WinrateText rating={matchupRating()} />,
                        href: "#matchup-champion-result",
                        tip: (
                            <>{t("card.champMatchups.tip", { name: name() })}</>
                        ),
                    },
                    {
                        label: t("card.duos"),
                        value: <WinrateText rating={duoRating()} />,
                        href: "#duo-champion-result",
                        tip: <>{t("card.champDuos.tip", { name: name() })}</>,
                    },
                    {
                        label: t("card.winrate"),
                        value: <WinrateText rating={totalRating()} />,
                        tip: <>{t("card.champTotal.tip", { name: name() })}</>,
                    },
                ]}
            />

            <div id="matchup-champion-result" class="overflow-x-hidden">
                <h3
                    class="text-xs font-semibold text-pg-mu"
                    // @ts-ignore
                    use:tooltip={{
                        content: (
                            <>{t("analysis.matchups.tip", { name: name() })}</>
                        ),
                    }}
                >
                    {t("analysis.matchups")}
                </h3>
                <p
                    class="mb-2 text-[11px] text-pg-dim"
                    // @ts-ignore
                    use:tooltip={{
                        content: <>{t("analysis.matchups.normalized.tip")}</>,
                    }}
                >
                    {t("analysis.matchups.normalized")}
                </p>
                <MatchupResultTable
                    showAll={true}
                    class="rounded-lg border border-pg-ln"
                    data={() => {
                        const data =
                            draftResult()
                                ?.matchupRating.matchupResults.filter(
                                    (result) =>
                                        result.championKeyA ===
                                            props.championKey ||
                                        result.championKeyB ===
                                            props.championKey,
                                )
                                .sort((a, b) => a.roleB - b.roleB) ?? [];

                        return data;
                    }}
                    onClickChampion={(team, championKey) => {
                        props.openChampionDraftAnalysisModal(
                            props.team === "ally"
                                ? team
                                : team === "ally"
                                  ? "opponent"
                                  : "ally",
                            championKey,
                        );
                    }}
                    truncateChampionNames
                />
            </div>

            <div id="duo-champion-result" class="overflow-x-hidden">
                <h3
                    class="mb-2 text-xs font-semibold text-pg-mu"
                    // @ts-ignore
                    use:tooltip={{
                        content: (
                            <>{t("analysis.duos.tip", { name: name() })}</>
                        ),
                    }}
                >
                    {t("analysis.duos")}
                </h3>
                <DuoResultTable
                    team={props.team}
                    class="rounded-lg border border-pg-ln"
                    halfDuoRating
                    data={() => {
                        const data = draftResult()!
                            .allyDuoRating.duoResults.filter(
                                (result) =>
                                    result.championKeyA === props.championKey ||
                                    result.championKeyB === props.championKey,
                            )
                            .map((r) => {
                                if (r.championKeyA === props.championKey) {
                                    return r;
                                }

                                return {
                                    ...r,
                                    championKeyA: r.championKeyB,
                                    roleA: r.roleB,
                                    championKeyB: r.championKeyA,
                                    roleB: r.roleA,
                                };
                            })
                            .sort((a, b) => a.roleB - b.roleB);

                        return data;
                    }}
                    onClickChampion={(championKey) => {
                        props.openChampionDraftAnalysisModal(
                            props.team,
                            championKey,
                        );
                    }}
                />
            </div>
        </DialogContent>
    );
}
