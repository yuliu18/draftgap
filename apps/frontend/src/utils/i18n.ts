import { createSignal } from "solid-js";
import { ChampionData } from "@draftgap/core/src/models/dataset/ChampionData";
import { ItemData } from "@draftgap/core/src/models/dataset/ItemData";
import {
    RuneData,
    RunePathData,
    StatShardData,
} from "@draftgap/core/src/models/dataset/RuneData";
import { SummonerSpellData } from "@draftgap/core/src/models/dataset/SummonerSpellData";
import { DraftGapConfig } from "@draftgap/core/src/models/user/Config";
import {
    LocalizedGameNames,
    localizedName,
} from "@draftgap/core/src/i18n/ddragon-names";
import {
    buildEntityName,
    buildShardName,
} from "@draftgap/core/src/i18n/game-names";
import { SPANISH_LANGUAGE } from "@draftgap/core/src/i18n/messages";

// Names loaded from Data Dragon for the current UI language (set by the
// I18nProvider). Undefined while loading or when loading failed, in which
// case every lookup falls back to the dataset's English name.
const [gameNames, setGameNames] = createSignal<LocalizedGameNames>();
export { setGameNames };

export function championName(champion: ChampionData, config: DraftGapConfig) {
    if (config.language === "en_US") {
        return champion.name;
    }
    if (config.language === SPANISH_LANGUAGE) {
        return localizedName(
            gameNames()?.champions,
            champion.key,
            champion.name,
        );
    }

    return champion.i18n[config.language]?.name ?? champion.name;
}

export function championSortName(
    a: ChampionData,
    b: ChampionData,
    config: DraftGapConfig,
) {
    return championName(a, config).localeCompare(
        championName(b, config),
        isSpanish(config) ? "es-ES" : undefined,
    );
}

const isSpanish = (config: DraftGapConfig) =>
    config.language === SPANISH_LANGUAGE;

export function itemName(item: ItemData, config: DraftGapConfig) {
    return buildEntityName(config, gameNames()?.items, item.id, item.name);
}

export function runeName(rune: RuneData, config: DraftGapConfig) {
    return buildEntityName(config, gameNames()?.runes, rune.id, rune.name);
}

export function runePathName(path: RunePathData, config: DraftGapConfig) {
    return buildEntityName(config, gameNames()?.runePaths, path.id, path.name);
}

export function statShardName(shard: StatShardData, config: DraftGapConfig) {
    return buildShardName(config, shard.key, shard.name);
}

export function summonerSpellName(
    spell: SummonerSpellData,
    config: DraftGapConfig,
) {
    if (!isSpanish(config)) return spell.name;
    return localizedName(gameNames()?.summonerSpells, spell.key, spell.name);
}
