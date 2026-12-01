import { Component } from "solid-js";
import { useBuild } from "../../../contexts/BuildContext";
import { BuildPanel, useShareFormat } from "./BuildPanel";
import { WinrateText } from "../analysis/analysisFormat";
import { HorizontalEntityStats } from "./EntityStats";
import { useDataset } from "../../../contexts/DatasetContext";
import { useI18n } from "../../../contexts/I18nContext";

export const BootsStats: Component = () => {
    const { buildAnalysisResult, partialBuildDataset } = useBuild();
    const { t } = useI18n();

    return (
        <BuildPanel title={t("build.boots")}>
            <HorizontalEntityStats
                data={Object.keys(buildAnalysisResult()!.items.boots).filter(
                    (id) =>
                        partialBuildDataset()!.items.boots[parseInt(id)].games /
                            partialBuildDataset()!.games >
                        0.01,
                )}
                getGames={(id) => partialBuildDataset()!.items.boots[id].games}
                getRating={(id) =>
                    buildAnalysisResult()!.items.boots[id].totalRating
                }
            >
                {([id]) => <Boot itemId={parseInt(id)} />}
            </HorizontalEntityStats>
        </BuildPanel>
    );
};

const Boot: Component<{ itemId: number }> = (props) => {
    const { dataset } = useDataset();
    const share = useShareFormat();
    const { partialBuildDataset, buildAnalysisResult, setSelectedEntity } =
        useBuild();

    const result = () => buildAnalysisResult()!.items.boots[props.itemId];
    const data = () => partialBuildDataset()!.items.boots[props.itemId];

    return (
        <button
            class="flex flex-col gap-1 text-[13px] items-center"
            classList={{
                "opacity-20":
                    data().games / partialBuildDataset()!.games < 0.01,
            }}
            onClick={() =>
                setSelectedEntity({
                    type: "item",
                    itemType: "boots",
                    id: props.itemId,
                })
            }
        >
            <img
                src={`https://ddragon.leagueoflegends.com/cdn/${
                    dataset()!.version
                }/img/item/${props.itemId}.png`}
                class="size-12 rounded-sm"
            />
            <div>
                <WinrateText rating={result().totalRating} />
                <div class="text-pg-mu">
                    {share(data().games / partialBuildDataset()!.games)}
                </div>
            </div>
        </button>
    );
};
