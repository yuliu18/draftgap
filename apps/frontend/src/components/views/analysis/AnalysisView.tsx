import { createSignal, Show } from "solid-js";
import { Team } from "@draftgap/core/src/models/Team";
import { useI18n } from "../../../contexts/I18nContext";
import { useDraftAnalysis } from "../../../contexts/DraftAnalysisContext";
import { Seg, ProPanel, ProPanelHead } from "../../common/Pro";
import { tooltip } from "../../../directives/tooltip";
import { AnalysisBackButton, AnalysisScore } from "./AnalysisScore";
import { DuoResultTable } from "./DuoResultTable";
import { MatchupResultTable } from "./MatchupResultTable";
import { ScalingChart } from "./ScalingChart";
import { TotalChampionContributionTable } from "./TotalChampionContributionTable";
// eslint-disable-next-line
tooltip;

export default function AnalysisView() {
    const { t } = useI18n();
    const {
        setAnalysisPick,
        allyTeamComp,
        opponentTeamComp,
        allyDraftAnalysis,
        opponentDraftAnalysis,
    } = useDraftAnalysis();
    const [showAllMatchups, setShowAllMatchups] = createSignal(false);

    const openChampionDraftAnalysisModal = (
        team: Team,
        championKey: string,
    ) => {
        setAnalysisPick({ team, championKey });
    };

    const hasPicks = () =>
        Boolean(allyDraftAnalysis() && opponentDraftAnalysis()) &&
        (allyTeamComp().size > 0 || opponentTeamComp().size > 0);

    const normalized = (tip: string) => (
        <span
            // @ts-ignore
            use:tooltip={{ content: <>{tip}</> }}
        >
            {t("analysis.matchups.normalized")}
        </span>
    );

    return (
        <Show
            when={hasPicks()}
            fallback={
                <ProPanel>
                    <ProPanelHead
                        title={t("app.tab.analysis")}
                        aside={<AnalysisBackButton />}
                    />
                    <p class="px-4 py-10 text-center text-pg-mu">
                        {t("pro.analysis.empty")}
                    </p>
                </ProPanel>
            }
        >
            <div class="flex min-w-0 flex-col gap-4">
                <AnalysisScore />

                <div
                    class="grid grid-cols-1 gap-4 min-[1100px]:grid-cols-2"
                    id="total-result"
                >
                    <TotalChampionContributionTable
                        team="ally"
                        onClickChampion={(key) =>
                            openChampionDraftAnalysisModal("ally", key)
                        }
                    />
                    <TotalChampionContributionTable
                        team="opponent"
                        onClickChampion={(key) =>
                            openChampionDraftAnalysisModal("opponent", key)
                        }
                    />
                </div>

                <ProPanel id="matchup-result">
                    <ProPanelHead
                        title={
                            <span
                                // @ts-ignore
                                use:tooltip={{
                                    content: (
                                        <>{t("analysis.matchupsAll.tip")}</>
                                    ),
                                }}
                            >
                                {t("analysis.matchups")}
                            </span>
                        }
                        aside={
                            <>
                                {normalized(
                                    t("analysis.matchups.normalizedBias.tip"),
                                )}
                                <Seg
                                    options={[
                                        {
                                            label: t("analysis.h2h"),
                                            value: false,
                                        },
                                        {
                                            label: t("analysis.all"),
                                            value: true,
                                        },
                                    ]}
                                    value={showAllMatchups()}
                                    onChange={setShowAllMatchups}
                                />
                            </>
                        }
                    />
                    <MatchupResultTable
                        showAll={showAllMatchups()}
                        onClickChampion={openChampionDraftAnalysisModal}
                    />
                </ProPanel>

                <div
                    class="grid grid-cols-1 gap-4 min-[1100px]:grid-cols-2"
                    id="duo-result"
                >
                    <ProPanel>
                        <ProPanelHead
                            title={
                                <span
                                    // @ts-ignore
                                    use:tooltip={{
                                        content: (
                                            <>{t("analysis.allyDuos.tip")}</>
                                        ),
                                    }}
                                >
                                    {t("analysis.allyDuos")}
                                </span>
                            }
                            aside={normalized(
                                t("analysis.duos.normalized.tip"),
                            )}
                        />
                        <DuoResultTable
                            team="ally"
                            onClickChampion={(key) =>
                                openChampionDraftAnalysisModal("ally", key)
                            }
                        />
                    </ProPanel>
                    <ProPanel>
                        <ProPanelHead
                            title={
                                <span
                                    // @ts-ignore
                                    use:tooltip={{
                                        content: (
                                            <>
                                                {t("analysis.opponentDuos.tip")}
                                            </>
                                        ),
                                    }}
                                >
                                    {t("analysis.opponentDuos")}
                                </span>
                            }
                            aside={normalized(
                                t("analysis.duos.normalized.tip"),
                            )}
                        />
                        <DuoResultTable
                            team="opponent"
                            onClickChampion={(key) =>
                                openChampionDraftAnalysisModal("opponent", key)
                            }
                        />
                    </ProPanel>
                </div>

                <ProPanel>
                    <ProPanelHead
                        title={t("analysis.scaling")}
                        aside={
                            <span
                                // @ts-ignore
                                use:tooltip={{
                                    content: (
                                        <>{t("analysis.teamNormalized.tip")}</>
                                    ),
                                }}
                            >
                                {t("analysis.teamNormalized")}
                            </span>
                        }
                    />
                    <div class="h-64 w-full max-w-2xl p-4">
                        <ScalingChart />
                    </div>
                </ProPanel>
            </div>
        </Show>
    );
}
