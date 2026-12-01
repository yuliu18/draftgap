import { useBuild } from "../../contexts/BuildContext";
import { BuildSummaryCards } from "../views/builds/BuildSummaryCards";
import { BuildMatchupTable } from "../views/builds/BuildMatchupTable";
import { tooltip } from "../../directives/tooltip";
import { useDataset } from "../../contexts/DatasetContext";
import { DialogContent, DialogTitle } from "../common/Dialog";
import { Show } from "solid-js";
import { useI18n } from "../../contexts/I18nContext";
import { useUser } from "../../contexts/UserContext";
import {
    championName,
    itemName,
    runeName,
    statShardName,
    summonerSpellName,
} from "../../utils/i18n";
import { statShardIconUrl } from "../../utils/shard-icon";
// eslint-disable-next-line
tooltip;

export function BuildAnalysisDialog() {
    const { dataset } = useDataset();
    const { t, roleName } = useI18n();
    const { config } = useUser();
    const { championKey, championRole, selectedEntity } = useBuild();

    const title = () => {
        const selected = selectedEntity()!;
        switch (selected.type) {
            case "rune":
                if (selected.runeType.startsWith("shard-")) {
                    return statShardName(
                        dataset()!.statShardData[selected.id],
                        config,
                    );
                }
                return runeName(dataset()!.runeData[selected.id], config);
            case "item":
                if (
                    selected.itemType === "sets" ||
                    selected.itemType === "startingSets"
                ) {
                    const items = selected.id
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
                    return Object.entries(items)
                        .sort(
                            ([id1], [id2]) =>
                                dataset()!.itemData[parseInt(id2)].gold -
                                dataset()!.itemData[parseInt(id1)].gold,
                        )
                        .map(
                            ([id, amount]) =>
                                (amount > 1 ? `${amount} ` : "") +
                                itemName(
                                    dataset()!.itemData[parseInt(id)],
                                    config,
                                ),
                        )
                        .join(" + ");
                }
                return itemName(
                    dataset()!.itemData[selected.id as any],
                    config,
                );
            case "summonerSpells": {
                const [id1, id2] = selected.id.split("_");
                return (
                    summonerSpellName(
                        dataset()!.summonerSpellData[+id1],
                        config,
                    ) +
                    " + " +
                    summonerSpellName(
                        dataset()!.summonerSpellData[+id2],
                        config,
                    )
                );
            }
            case "skills": {
                switch (selected.skillsType) {
                    case "order":
                        return selected.id.split("").join(" > ");
                    case "level":
                        return t("build.skillLevelLong", {
                            skill: selected.id,
                            level: selected.level + 1,
                        });
                }
            }
        }
    };
    const subTitle = () =>
        championName(dataset()!.championData[championKey()!], config) +
        " " +
        roleName(championRole()!);

    const imageSrc = () => {
        const selected = selectedEntity()!;
        switch (selected.type) {
            case "rune":
                if (selected.runeType.startsWith("shard-")) {
                    const shard = dataset()!.statShardData[selected.id];
                    return statShardIconUrl(shard.key);
                }
                return `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/${dataset()!.runeData[
                    selectedEntity()!.id as any
                ].icon.toLowerCase()}`;
            case "item":
                if (
                    selected.itemType === "sets" ||
                    selected.itemType === "startingSets"
                ) {
                    const items = selected.id
                        .split("_")
                        .map((id) => parseInt(id))
                        .sort(
                            (a, b) =>
                                dataset()!.itemData[b].gold -
                                dataset()!.itemData[a].gold,
                        );

                    return `https://ddragon.leagueoflegends.com/cdn/${
                        dataset()!.version
                    }/img/item/${items[0]}.png`;
                }
                return `https://ddragon.leagueoflegends.com/cdn/${
                    dataset()!.version
                }/img/item/${selectedEntity()!.id}.png`;
            case "summonerSpells": {
                const id = selected.id.split("_")[0];
                const spell = dataset()!.summonerSpellData[+id];
                return `https://ddragon.leagueoflegends.com/cdn/${
                    dataset()!.version
                }/img/spell/${spell.id}.png`;
            }
            case "skills":
                return null;
        }
    };

    const imageSrc2 = () => {
        const selected = selectedEntity()!;

        switch (selected.type) {
            case "summonerSpells": {
                const id = selected.id.split("_")[1];
                const spell = dataset()!.summonerSpellData[+id];
                return `https://ddragon.leagueoflegends.com/cdn/${
                    dataset()!.version
                }/img/spell/${spell.id}.png`;
            }
        }
    };

    return (
        <DialogContent class="max-w-3xl border-pg-ln bg-pg-s1 p-5 font-pro text-[13px] text-pg-tx">
            <div class="flex items-center gap-3 pr-8">
                <Show when={imageSrc()}>
                    <div class="relative size-10 shrink-0 overflow-hidden rounded-md border border-pg-ln2 bg-pg-s2">
                        <img
                            src={imageSrc()!}
                            class="size-full"
                            alt={title()}
                            style={{
                                "image-rendering": (() => {
                                    const selected = selectedEntity()!;
                                    if (
                                        selected.type === "rune" &&
                                        selected.runeType.startsWith("shard")
                                    ) {
                                        return "pixelated";
                                    }
                                    return undefined;
                                })(),
                                "clip-path": imageSrc2()
                                    ? "polygon(0% 0%, 100% 0%, 0% 100%, 0% 100%)"
                                    : undefined,
                            }}
                        />
                        <Show when={imageSrc2()}>
                            <img
                                src={imageSrc2()}
                                class="absolute left-0 top-0 size-full"
                                alt={title()}
                                style={{
                                    "image-rendering": (() => {
                                        const selected = selectedEntity()!;
                                        if (
                                            selected.type === "rune" &&
                                            selected.runeType.startsWith(
                                                "shard",
                                            )
                                        ) {
                                            return "pixelated";
                                        }
                                        return undefined;
                                    })(),
                                    "clip-path":
                                        "polygon(100% 0%, 100% 100%, 0% 100%, 0% 100%)",
                                }}
                            />
                        </Show>
                    </div>
                </Show>
                <div class="flex flex-col justify-center w-full min-w-0">
                    <DialogTitle class="truncate text-base font-semibold normal-case leading-5 text-pg-tx">
                        {title()}
                    </DialogTitle>
                    <span class="text-xs text-pg-mu">{subTitle()}</span>
                </div>
            </div>
            <BuildSummaryCards />
            <div class="w-full overflow-x-hidden">
                <h3
                    class="text-xs font-semibold text-pg-mu"
                    // @ts-ignore
                    use:tooltip={{
                        content: (
                            <>{t("analysis.matchups.tip", { name: title() })}</>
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
                <BuildMatchupTable class="rounded-lg border border-pg-ln" />
            </div>
        </DialogContent>
    );
}
