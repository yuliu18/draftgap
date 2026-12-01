import { Component, For } from "solid-js";
import { useI18n } from "../../../contexts/I18nContext";
import { BuildPanel, useShareFormat } from "./BuildPanel";
import { WinrateText } from "../analysis/analysisFormat";
import { VerticalEntityStats } from "./EntityStats";
import { useBuild } from "../../../contexts/BuildContext";
import { useDataset } from "../../../contexts/DatasetContext";

const ZERO_TO_FOUR = [0, 1, 2, 3, 4] as const;

export const ItemStats: Component = () => {
    const { buildAnalysisResult, partialBuildDataset } = useBuild();
    const { t } = useI18n();

    const getDataForOrder = (order: number) => {
        const orderGames = Object.values(
            partialBuildDataset()!.items.statsByOrder[order],
        ).reduce((acc, item) => acc + item.games, 0);
        return Object.keys(
            buildAnalysisResult()!.items.statsByOrder[order] ?? {},
        )
            .map((id) => parseInt(id))
            .filter(
                (id) =>
                    partialBuildDataset()!.items.statsByOrder[order][id].games /
                        orderGames >
                    0.01,
            );
    };

    return (
        <BuildPanel title={t("build.items")}>
            <div class="flex gap-2 flex-wrap justify-between max-w-[1170px]">
                <For each={ZERO_TO_FOUR}>
                    {(i) => (
                        <div>
                            <p class="mb-2 text-xs font-semibold text-pg-mu">
                                {t("build.itemN", { n: i + 1 })}
                            </p>
                            <VerticalEntityStats
                                data={getDataForOrder(i)}
                                getGames={(id) =>
                                    partialBuildDataset()!.items.statsByOrder[
                                        i
                                    ][id].games
                                }
                                getRating={(id) =>
                                    buildAnalysisResult()!.items.statsByOrder[
                                        i
                                    ][id].totalRating
                                }
                            >
                                {([item]) => <Item order={i} itemId={item} />}
                            </VerticalEntityStats>
                        </div>
                    )}
                </For>
            </div>
        </BuildPanel>
    );
};

const Item: Component<{ order: number; itemId: number }> = (props) => {
    const { dataset } = useDataset();
    const share = useShareFormat();
    const { partialBuildDataset, buildAnalysisResult, setSelectedEntity } =
        useBuild();

    const result = () =>
        buildAnalysisResult()!.items.statsByOrder[props.order][props.itemId];
    const data = () =>
        partialBuildDataset()!.items.statsByOrder[props.order][props.itemId];

    return (
        <tr
            onClick={() =>
                setSelectedEntity({
                    type: "item",
                    itemType: props.order,
                    id: props.itemId,
                })
            }
        >
            <td class="px-2 py-2">
                <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${
                        dataset()!.version
                    }/img/item/${props.itemId}.png`}
                    class="size-12 rounded-sm"
                />
            </td>
            <td class="px-2 text-right">
                <WinrateText rating={result().totalRating} />
            </td>
            <td class="px-2 text-right text-pg-mu">
                {share(data().games / partialBuildDataset()!.games)}
            </td>
        </tr>
    );
};
