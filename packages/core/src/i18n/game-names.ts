import type { DraftGapConfig } from "../models/user/Config";
import {
    type NameMap,
    STAT_SHARD_NAMES_EN,
    STAT_SHARD_NAMES_ES,
    localizedName,
} from "./ddragon-names";
import { SPANISH_LANGUAGE } from "./messages";

type GameNamesPreference = Pick<DraftGapConfig, "gameNamesLanguage">;
type BuildNamesConfig = GameNamesPreference & Pick<DraftGapConfig, "language">;

function useEnglishGameNames(config: GameNamesPreference) {
    return config.gameNamesLanguage === "en";
}

export function buildEntityName(
    config: BuildNamesConfig,
    localized: NameMap | undefined,
    id: string | number,
    english: string,
) {
    return config.language === SPANISH_LANGUAGE && !useEnglishGameNames(config)
        ? localizedName(localized, id, english)
        : english;
}

export function buildShardName(
    config: BuildNamesConfig,
    key: string,
    english: string,
) {
    if (config.language !== SPANISH_LANGUAGE) return english;
    const names = useEnglishGameNames(config)
        ? STAT_SHARD_NAMES_EN
        : STAT_SHARD_NAMES_ES;
    return localizedName(names, key, english);
}

export function gameNamesInstructions(
    input: GameNamesPreference & { responseLanguage: string },
) {
    return useEnglishGameNames(input) &&
        input.responseLanguage.trim().toLowerCase() !== "english"
        ? ["Write item and rune names in English, exactly as given."]
        : [];
}
