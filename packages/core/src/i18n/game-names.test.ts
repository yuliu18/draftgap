import { expect, test } from "bun:test";
import { buildEntityName, buildShardName } from "./game-names";

const spanish = { language: "es_ES" };
const forced = { ...spanish, gameNamesLanguage: "en" } as const;

const entities = [
    [1054, "Escudo de Doran", "Doran's Shield"],
    [8010, "Conquistador", "Conqueror"],
    [8000, "Precisión", "Precision"],
] as const;

for (const [id, localized, english] of entities) {
    test(`build entity ${id} follows the preference with English fallback`, () => {
        const names = { [id]: localized };
        expect(buildEntityName(spanish, names, id, english)).toBe(localized);
        expect(
            buildEntityName(
                { ...spanish, gameNamesLanguage: "app" },
                names,
                id,
                english,
            ),
        ).toBe(localized);
        expect(buildEntityName(forced, names, id, english)).toBe(english);
        expect(buildEntityName(spanish, undefined, id, english)).toBe(english);
        for (const gameNamesLanguage of ["app", "en"] as const) {
            expect(
                buildEntityName(
                    { language: "en_US", gameNamesLanguage },
                    names,
                    id,
                    english,
                ),
            ).toBe(english);
        }
    });
}

test("stat shard names follow the setting and fall back for unknown keys", () => {
    const shards = [
        ["HealthScaling", "Escalado de vida", "Health Scaling"],
        ["AttackSpeed", "Velocidad de ataque", "Attack Speed"],
        ["CDRScaling", "Celeridad de habilidad", "Ability Haste"],
        ["AdaptiveForce", "Fuerza adaptable", "Adaptive Force"],
        ["Flex", "Flexible", "Flex"],
        ["Health", "Vida", "Health"],
        [
            "TenacityAndSlowResist",
            "Tenacidad y resistencia a ralentización",
            "Tenacity and Slow Resist",
        ],
    ] as const;
    for (const [key, localized, english] of shards) {
        expect(buildShardName(spanish, key, "Dataset fallback")).toBe(
            localized,
        );
        expect(buildShardName(forced, key, "Dataset fallback")).toBe(english);
    }
    expect(buildShardName(forced, "Unknown", "Dataset fallback")).toBe(
        "Dataset fallback",
    );
    const english = { language: "en_US" };
    expect(
        buildShardName(
            { ...english, gameNamesLanguage: "en" },
            "AttackSpeed",
            "Dataset fallback",
        ),
    ).toBe(buildShardName(english, "AttackSpeed", "Dataset fallback"));
});
