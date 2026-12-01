import { describe, expect, test } from "bun:test";
import {
    LIVE_OPTIONS,
    liveEnemySignals,
    liveOptionsFor,
    liveSituationalOptions,
    mapLiveItemProfiles,
    parseLiveGame,
    sameLiveChampion,
    type LiveItemProfiles,
} from "./live-enemy-items";

const itemJson = {
    data: {
        "3075": {
            name: "Thornmail",
            description: "Armor",
            tags: ["Health", "Armor"],
            stats: { FlatHPPoolMod: 150, FlatArmorMod: 75 },
        },
        "3065": {
            name: "Spirit Visage",
            description: "Magic resist",
            tags: ["SpellBlock"],
            stats: { FlatSpellBlockMod: 60 },
        },
        "3072": {
            name: "Bloodthirster",
            description: "Life steal",
            tags: ["Damage", "LifeSteal"],
            stats: { FlatPhysicalDamageMod: 80, PercentLifeStealMod: 0.15 },
        },
        "4633": {
            name: "Riftmaker",
            description: "Omnivamp",
            tags: ["SpellDamage", "SpellVamp"],
            stats: { FlatMagicDamageMod: 70 },
        },
        "3033": {
            name: "Mortal Reminder",
            description:
                "Physical damage applies <keyword>Grievous Wounds</keyword>.",
            tags: ["Damage", "ArmorPenetration"],
            stats: { FlatPhysicalDamageMod: 35 },
        },
        "3036": {
            name: "Lord Dominik's Regards",
            description: "Armor penetration",
            tags: ["Damage", "ArmorPenetration"],
            stats: { FlatPhysicalDamageMod: 35 },
        },
        "3135": {
            name: "Void Staff",
            description: "Magic penetration",
            tags: ["MagicPenetration", "SpellDamage"],
            stats: { FlatMagicDamageMod: 95 },
        },
        "3071": {
            name: "Black Cleaver",
            description: "",
            tags: ["Damage"],
            stats: { FlatPhysicalDamageMod: 45 },
        },
        "3047": {
            name: "Plated Steelcaps",
            description: "",
            tags: ["Armor", "Boots"],
            stats: { FlatArmorMod: 25 },
        },
        "3143": {
            name: "Randuin's Omen",
            description: "",
            tags: ["Armor"],
            stats: { FlatArmorMod: 75 },
        },
        notAnId: { name: "x", tags: [], stats: {} },
    },
};

const profiles: LiveItemProfiles = mapLiveItemProfiles(itemJson);

const player = (
    riotId: string,
    champion: string,
    team: string,
    items: number[],
) => ({
    riotId,
    riotIdGameName: riotId.split("#")[0],
    summonerName: riotId,
    rawChampionName: `game_character_displayname_${champion}`,
    championName: champion,
    team,
    items: items.map((itemID, slot) => ({ itemID, slot })),
});

describe("mapLiveItemProfiles", () => {
    test("reads stats, healing, penetration and Grievous Wounds from item.json", () => {
        expect(profiles[3075]).toEqual({
            name: "Thornmail",
            armor: 75,
            magicResist: 0,
            physicalDamage: 0,
            magicDamage: 0,
            heals: false,
            armorPenetration: false,
            magicPenetration: false,
            antiHeal: false,
        });
        expect(profiles[3072].heals).toBe(true);
        expect(profiles[4633].heals).toBe(true);
        expect(profiles[3033].antiHeal).toBe(true);
        expect(profiles[3033].armorPenetration).toBe(true);
        expect(profiles[3135].magicPenetration).toBe(true);
    });

    test("ignores non-numeric keys and malformed input", () => {
        expect(Object.keys(profiles)).not.toContain("notAnId");
        expect(mapLiveItemProfiles(null)).toEqual({});
        expect(mapLiveItemProfiles({ data: [] })).toEqual({});
    });
});

describe("parseLiveGame", () => {
    const players = [
        player("Me#EUW", "Jinx", "ORDER", [3072]),
        player("Ally#EUW", "Leona", "ORDER", [3075]),
        player("Foe#EUW", "MonkeyKing", "CHAOS", [3075, 3143]),
    ];

    test("finds the active player by Riot ID and splits the enemy team", () => {
        expect(parseLiveGame({ activePlayerName: "Me#EUW", players })).toEqual({
            self: { championId: "Jinx", team: "ORDER", items: [3072] },
            enemies: [
                {
                    championId: "MonkeyKing",
                    team: "CHAOS",
                    items: [3075, 3143],
                },
            ],
        });
    });

    test("falls back to the game name when the active name has no tag", () => {
        expect(
            parseLiveGame({ activePlayerName: "Me", players })?.self.championId,
        ).toBe("Jinx");
    });

    test("two players with the game name and an unknown tag is undefined", () => {
        const shared = [
            player("Me#EUW", "Jinx", "ORDER", []),
            player("Me#NA1", "Leona", "CHAOS", []),
        ];
        expect(
            parseLiveGame({ activePlayerName: "Me#XXX", players: shared }),
        ).toBeUndefined();
    });

    test("an exact Riot ID wins when the game name is shared", () => {
        const shared = [
            player("Me#EUW", "Jinx", "ORDER", []),
            player("Me#NA1", "Leona", "CHAOS", []),
        ];
        expect(
            parseLiveGame({ activePlayerName: "Me#NA1", players: shared })?.self
                .championId,
        ).toBe("Leona");
    });

    test("a single game-name match is still taken with an unknown tag", () => {
        expect(
            parseLiveGame({ activePlayerName: "Me#XXX", players })?.self
                .championId,
        ).toBe("Jinx");
    });

    test("no active player, no players or malformed data is undefined", () => {
        expect(
            parseLiveGame({ activePlayerName: "Nobody#EUW", players }),
        ).toBeUndefined();
        expect(
            parseLiveGame({ activePlayerName: "Me#EUW", players: [] }),
        ).toBeUndefined();
        expect(parseLiveGame(null)).toBeUndefined();
        expect(parseLiveGame({ activePlayerName: 3, players })).toBeUndefined();
    });
});

const game = (enemyItems: number[][]) => ({
    self: { championId: "Jinx", team: "ORDER", items: [] },
    enemies: enemyItems.map((items, i) => ({
        championId: `Enemy${i}`,
        team: "CHAOS",
        items,
    })),
});

describe("liveEnemySignals", () => {
    test("no enemy items gives no signal", () => {
        expect(liveEnemySignals(game([[], []]), profiles)).toEqual([]);
    });

    test("physical damage from items over the threshold asks for armor", () => {
        // 80 + 45 = 125 physical, 0 magic.
        expect(liveEnemySignals(game([[3072], [3071]]), profiles)).toEqual([
            {
                kind: "physicalDamage",
                amount: 125,
                championIds: ["Enemy0", "Enemy1"],
            },
            { kind: "healing", championIds: ["Enemy0"] },
        ]);
    });

    test("mixed damage gives no damage signal", () => {
        // 80 physical, 95 magic: neither reaches 60%.
        const kinds = liveEnemySignals(game([[3072], [3135]]), profiles).map(
            (s) => s.kind,
        );
        expect(kinds).not.toContain("physicalDamage");
        expect(kinds).not.toContain("magicDamage");
    });

    test("damage under the threshold gives no damage signal", () => {
        // 95 magic only, under 100.
        expect(liveEnemySignals(game([[3135]]), profiles)).toEqual([]);
    });

    test("one enemy with 60 armor or more asks for armor penetration", () => {
        expect(liveEnemySignals(game([[3075]]), profiles)).toEqual([
            { kind: "armor", amount: 75, championIds: ["Enemy0"] },
        ]);
        // 25 + 30... spread over two enemies does not count.
        expect(liveEnemySignals(game([[3047], [3047]]), profiles)).toEqual([]);
    });

    test("magic resist of 60 asks for magic penetration", () => {
        expect(liveEnemySignals(game([[3065]]), profiles)).toEqual([
            { kind: "magicResist", amount: 60, championIds: ["Enemy0"] },
        ]);
    });

    test("signals come in a fixed order: damage, healing, armor, magic resist", () => {
        const kinds = liveEnemySignals(
            game([
                [3072, 3071],
                [3075, 3143],
                [3065, 4633],
            ]),
            profiles,
        ).map((s) => s.kind);
        expect(kinds).toEqual([
            "physicalDamage",
            "healing",
            "armor",
            "magicResist",
        ]);
    });

    test("unknown item ids are ignored", () => {
        expect(liveEnemySignals(game([[999999]]), profiles)).toEqual([]);
    });
});

describe("liveSituationalOptions", () => {
    const rows = [
        {
            "3075": { wins: 60, games: 100 },
            "3143": { wins: 40, games: 80 },
            "3033": { wins: 55, games: 90 },
            "3036": { wins: 50, games: 95 },
            "3047": { wins: 30, games: 300 },
        },
        { "3075": { wins: 10, games: 20 }, "3135": { wins: 1, games: 2 } },
    ];
    const signals = liveEnemySignals(
        game([
            [3072, 3071],
            [3075, 3143],
        ]),
        profiles,
    );

    test("takes the best option of each signal in turn, at most three", () => {
        const options = liveSituationalOptions(signals, rows, 1000, profiles, {
            owned: [],
            boots: [3047],
        });
        expect(options.map((o) => [o.signal.kind, o.choice.value])).toEqual([
            ["physicalDamage", 3075],
            ["healing", 3033],
            ["armor", 3036],
        ]);
        expect(options).toHaveLength(LIVE_OPTIONS);
        expect(options[0].choice).toEqual({
            value: 3075,
            wins: 70,
            games: 120,
            rawWinrate: 70 / 120,
        });
    });

    test("items the player already has and boots are never offered", () => {
        const options = liveSituationalOptions(signals, rows, 1000, profiles, {
            owned: [3075, 3033],
            boots: [3047],
        });
        expect(options.map((o) => o.choice.value)).toEqual([3143, 3036]);
    });

    test("a signal with no item in the champion's rows is skipped", () => {
        const magicSignals = liveEnemySignals(game([[3065]]), profiles);
        expect(
            liveSituationalOptions(magicSignals, rows, 1000, profiles, {
                owned: [],
                boots: [],
            }),
        ).toEqual([]);
    });

    test("an item under 1% of the champion's games is not offered", () => {
        const options = liveSituationalOptions(
            signals,
            rows,
            100000,
            profiles,
            {
                owned: [],
                boots: [],
            },
        );
        // 3047 (300 games) is the only row at 0.3%... none reach 1%.
        expect(options).toEqual([]);
    });

    test("no champion games gives no options", () => {
        expect(
            liveSituationalOptions(signals, rows, 0, profiles, {
                owned: [],
                boots: [],
            }),
        ).toEqual([]);
    });
});

describe("sameLiveChampion", () => {
    test("matches Data Dragon ids regardless of letter case", () => {
        expect(sameLiveChampion("Fiddlesticks", "FiddleSticks")).toBe(true);
        expect(sameLiveChampion("MonkeyKing", "MonkeyKing")).toBe(true);
        expect(sameLiveChampion("Jinx", "Jayce")).toBe(false);
        expect(sameLiveChampion(undefined, "Jinx")).toBe(false);
    });
});

describe("magic damage", () => {
    test("magic damage from items over the threshold offers magic resist", () => {
        // 95 + 70 = 165 magic, 0 physical.
        const signals = liveEnemySignals(game([[3135], [4633]]), profiles);
        expect(signals[0]).toEqual({
            kind: "magicDamage",
            amount: 165,
            championIds: ["Enemy0", "Enemy1"],
        });
        const options = liveSituationalOptions(
            signals,
            [
                {
                    "3065": { wins: 30, games: 50 },
                    "3075": { wins: 60, games: 100 },
                },
            ],
            1000,
            profiles,
            { owned: [], boots: [] },
        );
        expect(options[0]).toMatchObject({
            signal: { kind: "magicDamage" },
            choice: { value: 3065 },
        });
        expect(options.map((o) => o.choice.value)).not.toContain(3075);
    });
});

describe("liveOptionsFor", () => {
    const liveJson = {
        activePlayerName: "Me#EUW",
        players: [
            player("Me#EUW", "FiddleSticks", "ORDER", []),
            player("Foe#EUW", "Jinx", "CHAOS", [3072, 3071]),
        ],
    };
    const statsByOrder = [{ "3143": { wins: 5, games: 10 } }];
    const base = {
        liveJson,
        dataDragonChampionId: "FiddleSticks",
        statsByOrder,
        championGames: 10,
        profiles,
        boots: [] as number[],
    };

    test("another champion gives no options", () => {
        expect(
            liveOptionsFor({ ...base, dataDragonChampionId: "Jinx" }).options,
        ).toEqual([]);
    });

    test("the same champion in another letter case gives options", () => {
        const result = liveOptionsFor({
            ...base,
            dataDragonChampionId: "Fiddlesticks",
        });
        expect(result.options.map((o) => o.choice.value)).toEqual([3143]);
        expect(result.reloadProfiles).toBe(false);
    });

    test("no game gives no options and no reload", () => {
        expect(liveOptionsFor({ ...base, liveJson: null })).toEqual({
            options: [],
            reloadProfiles: false,
        });
        expect(liveOptionsFor({ ...base, liveJson: undefined })).toEqual({
            options: [],
            reloadProfiles: false,
        });
    });

    test("a game with empty profiles asks to reload them", () => {
        expect(liveOptionsFor({ ...base, profiles: {} })).toEqual({
            options: [],
            reloadProfiles: true,
        });
    });
});

describe("parseLiveGame with a shared exact name", () => {
    test("an active name that matches two players exactly is undefined", () => {
        const players = [
            player("Me#EUW", "Jinx", "ORDER", []),
            player("Me#NA1", "Darius", "CHAOS", []),
        ];
        // Both have riotIdGameName "Me".
        expect(
            parseLiveGame({ activePlayerName: "Me", players }),
        ).toBeUndefined();
    });
});
