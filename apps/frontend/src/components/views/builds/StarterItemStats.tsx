import { Component, For, Show } from "solid-js";
import { BuildPanel, useShareFormat } from "./BuildPanel";
import { WinrateText } from "../analysis/analysisFormat";
import { HorizontalEntityStats } from "./EntityStats";
import { useBuild } from "../../../contexts/BuildContext";
import { useDataset } from "../../../contexts/DatasetContext";
import { useI18n } from "../../../contexts/I18nContext";

export const StarterItemStats: Component = () => {
    const { buildAnalysisResult, partialBuildDataset } = useBuild();
    const { t } = useI18n();

    return (
        <BuildPanel title={t("build.startingItems")}>
            <HorizontalEntityStats
                data={Object.keys(
                    buildAnalysisResult()!.items.startingSets,
                ).filter(
                    (id) =>
                        partialBuildDataset()!.items.startingSets[id].games /
                            partialBuildDataset()!.games >
                        0.01,
                )}
                getGames={(id) =>
                    partialBuildDataset()!.items.startingSets[id].games
                }
                getRating={(id) =>
                    buildAnalysisResult()!.items.startingSets[id].totalRating
                }
            >
                {([id]) => <StarterItem setId={id} />}
            </HorizontalEntityStats>
        </BuildPanel>
    );
};

const StarterItem: Component<{ setId: string }> = (props) => {
    const { dataset } = useDataset();
    const share = useShareFormat();
    const { partialBuildDataset, buildAnalysisResult, setSelectedEntity } =
        useBuild();

    const result = () => buildAnalysisResult()!.items.startingSets[props.setId];
    const data = () => partialBuildDataset()!.items.startingSets[props.setId];

    const items = () =>
        props.setId
            .split("_")
            .map((id) => parseInt(id))
            .reduce(
                (acc, id) => {
                    if (acc[id] !== undefined) {
                        acc[id] += 1;
                    } else {
                        acc[id] = 1;
                    }

                    return acc;
                },
                {} as Record<number, number>,
            );

    return (
        <button
            class="flex flex-col shrink-0 gap-1 text-[13px] items-center justify-between"
            classList={{
                "opacity-20":
                    data().games / partialBuildDataset()!.games < 0.01,
            }}
            onClick={() =>
                setSelectedEntity({
                    type: "item",
                    itemType: "startingSets",
                    id: props.setId,
                })
            }
        >
            <div class="flex flex-col gap-1">
                <For
                    each={Object.entries(items()).sort(
                        ([a], [b]) =>
                            dataset()!.itemData[Number(b)].gold -
                            dataset()!.itemData[Number(a)].gold,
                    )}
                >
                    {([id, number]) => (
                        <div class="relative">
                            <img
                                src={`https://ddragon.leagueoflegends.com/cdn/${
                                    dataset()!.version
                                }/img/item/${id}.png`}
                                class="size-12 rounded-sm"
                            />

                            <Show when={number > 1}>
                                <div class="absolute text-[11px] -bottom-1 -right-1 leading-none p-1 rounded-full bg-pg-s3 text-pg-tx w-[22px]">
                                    {number}
                                </div>
                            </Show>
                        </div>
                    )}
                </For>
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
