import { SkillOrder } from "@draftgap/core/src/models/build/BuildDataset";
import { useBuild } from "../../../contexts/BuildContext";
import { BuildPanel, useShareFormat } from "./BuildPanel";
import { WinrateText } from "../analysis/analysisFormat";
import { VerticalEntityStats } from "./EntityStats";
import { For, Show } from "solid-js";
import { Icon } from "solid-heroicons";
import { chevronRight } from "solid-heroicons/solid";
import { useI18n } from "../../../contexts/I18nContext";

export function SkillStats() {
    const { t } = useI18n();
    const share = useShareFormat();
    const { buildAnalysisResult, partialBuildDataset, setSelectedEntity } =
        useBuild();

    const totalOrderGames = () =>
        Object.values(partialBuildDataset()!.skills.order).reduce(
            (acc, skill) => acc + skill.games,
            0,
        );

    const totalGamesByLevel = () =>
        partialBuildDataset()!.skills.level.map((level) =>
            Object.values(level).reduce((acc, skill) => acc + skill.games, 0),
        );

    return (
        <div class="flex gap-4">
            <BuildPanel title={t("build.skillPriority")} class="shrink-0">
                <VerticalEntityStats
                    data={(
                        Object.keys(
                            buildAnalysisResult()!.skills.order,
                        ) as SkillOrder[]
                    ).filter(
                        (id) =>
                            partialBuildDataset()!.skills.order[id].games /
                                totalOrderGames() >
                            0.05,
                    )}
                    getGames={(id) =>
                        partialBuildDataset()!.skills.order[id].games
                    }
                    getRating={(id) =>
                        buildAnalysisResult()!.skills.order[id].totalRating
                    }
                >
                    {([id, games, rating]) => (
                        <tr
                            onClick={() =>
                                setSelectedEntity({
                                    type: "skills",
                                    skillsType: "order",
                                    id,
                                })
                            }
                        >
                            <td class="px-2 py-2 text-xl font-semibold text-pg-tx">
                                <div class="flex items-center gap-1">
                                    <For
                                        each={id
                                            .split("")
                                            .map(
                                                (ability, i) =>
                                                    [ability, i] as const,
                                            )}
                                    >
                                        {([ability, i]) => (
                                            <>
                                                <span>{ability}</span>
                                                <Show when={i < 2}>
                                                    <Icon
                                                        path={chevronRight}
                                                        class="size-4 text-pg-dim"
                                                        stroke-width={1}
                                                        stroke="currentColor"
                                                    />
                                                </Show>
                                            </>
                                        )}
                                    </For>
                                </div>
                            </td>
                            <td class="px-2 text-right">
                                <WinrateText rating={rating} />
                            </td>
                            <td class="px-2 text-right text-pg-mu">
                                {share(games / totalOrderGames())}
                            </td>
                        </tr>
                    )}
                </VerticalEntityStats>
            </BuildPanel>
            <BuildPanel title={t("build.skillOrder")} class="min-w-0 flex-1">
                <table class="border-collapse text-[13px] tabular-nums">
                    <thead>
                        <tr>
                            <th class="pb-2 pr-1.5 text-center text-[11px] font-medium text-pg-dim">
                                {t("build.level")}
                            </th>
                            <th class="px-1.5 pb-2 text-center text-[11px] font-medium text-pg-dim">
                                Q
                            </th>
                            <th class="px-1.5 pb-2 text-center text-[11px] font-medium text-pg-dim">
                                W
                            </th>
                            <th class="pb-2 pl-1.5 text-center text-[11px] font-medium text-pg-dim">
                                E
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        <For
                            each={partialBuildDataset()!
                                .skills.level.map((l, i) => [l, i] as const)
                                .slice(0, 5)}
                        >
                            {([data, i]) => (
                                <tr>
                                    <td class="border-t border-pg-ln py-2 pr-1.5 text-center text-pg-tx">
                                        {i + 1}
                                    </td>
                                    <For each={["Q", "W", "E"] as const}>
                                        {(skill) => (
                                            <td
                                                class={
                                                    "cursor-pointer border-t border-pg-ln p-1.5 text-center hover:bg-pg-s2"
                                                }
                                                onClick={() =>
                                                    setSelectedEntity({
                                                        type: "skills",
                                                        skillsType: "level",
                                                        level: i,
                                                        id: skill,
                                                    })
                                                }
                                            >
                                                <div class="flex flex-col gap-1 items-center">
                                                    <WinrateText
                                                        class={
                                                            data[skill].games /
                                                                totalGamesByLevel()[
                                                                    i
                                                                ] >
                                                            0.05
                                                                ? ""
                                                                : "opacity-20"
                                                        }
                                                        rating={
                                                            buildAnalysisResult()!
                                                                .skills.levels[
                                                                i
                                                            ][skill].totalRating
                                                        }
                                                    />
                                                    <span class="text-right text-pg-mu">
                                                        {share(
                                                            data[skill].games /
                                                                totalGamesByLevel()[
                                                                    i
                                                                ],
                                                        )}
                                                    </span>
                                                </div>
                                            </td>
                                        )}
                                    </For>
                                </tr>
                            )}
                        </For>
                    </tbody>
                </table>
            </BuildPanel>
        </div>
    );
}
