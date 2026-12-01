import { Component } from "solid-js";
import { BuildPanel, useShareFormat } from "./BuildPanel";
import { WinrateText } from "../analysis/analysisFormat";
import { HorizontalEntityStats } from "./EntityStats";
import { useBuild } from "../../../contexts/BuildContext";
import { useDataset } from "../../../contexts/DatasetContext";
import { useI18n } from "../../../contexts/I18nContext";

export const SummonerSpellsStats: Component = () => {
    const { buildAnalysisResult, partialBuildDataset } = useBuild();
    const { t } = useI18n();
    return (
        <BuildPanel title={t("build.summonerSpells")}>
            <HorizontalEntityStats
                data={Object.keys(buildAnalysisResult()!.summonerSpells).filter(
                    (id) =>
                        partialBuildDataset()!.summonerSpells[id].games /
                            partialBuildDataset()!.games >
                        0.01,
                )}
                getGames={(id) =>
                    partialBuildDataset()!.summonerSpells[id].games
                }
                getRating={(id) =>
                    buildAnalysisResult()!.summonerSpells[id].totalRating
                }
            >
                {([id]) => <SummonerSpells setId={id} />}
            </HorizontalEntityStats>
        </BuildPanel>
    );
};

const SummonerSpells: Component<{ setId: string }> = (props) => {
    const { dataset } = useDataset();
    const share = useShareFormat();
    const { partialBuildDataset, buildAnalysisResult, setSelectedEntity } =
        useBuild();

    const result = () => buildAnalysisResult()!.summonerSpells[props.setId];
    const data = () => partialBuildDataset()!.summonerSpells[props.setId];

    const spells = () =>
        props.setId
            .split("_")
            .map((id) => parseInt(id))
            .sort((a, b) => {
                // Natural number sort except 4 (flash) is before all
                if (a === 4) return -1;
                if (b === 4) return 1;
                return a - b;
            });

    return (
        <button
            class="flex flex-col shrink-0 gap-1 text-[13px] items-center justify-between"
            classList={{
                "opacity-20":
                    data().games / partialBuildDataset()!.games < 0.01,
            }}
            onClick={() =>
                setSelectedEntity({
                    type: "summonerSpells",
                    id: props.setId,
                })
            }
        >
            <div class="flex flex-col gap-1">
                <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${
                        dataset()!.version
                    }/img/spell/${
                        dataset()!.summonerSpellData[spells()[0]].id
                    }.png`}
                    class="size-12 rounded-sm"
                />
                <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${
                        dataset()!.version
                    }/img/spell/${
                        dataset()!.summonerSpellData[spells()[1]].id
                    }.png`}
                    class="size-12 rounded-sm"
                />
            </div>
            <div>
                <WinrateText rating={result().totalRating} />
                <div class="text-pg-mu">
                    {share(data().games / partialBuildDataset()!.games)}
                </div>
            </div>
        </button>
    );
};
