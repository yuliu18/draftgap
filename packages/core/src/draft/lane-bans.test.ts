import { describe, expect, test } from "bun:test";
import { getLaneBanSuggestions } from "./lane-bans";
import { getBanSuggestions } from "./bans";
import { Dataset } from "../models/dataset/Dataset";
import { defaultChampionRoleData } from "../models/dataset/ChampionRoleData";
import { Role } from "../models/Role";
import { Suggestion } from "./suggestions";
import { DraftResult } from "./analysis";

type Spec = {
    games: number;
    wins: number;
    /** Matchups in the same role: enemy key -> [games, wins] */
    vs?: Record<string, [number, number]>;
};

function createDataset(champions: Record<string, Spec>, role: Role = Role.Top) {
    const championData: Dataset["championData"] = {};
    for (const [key, spec] of Object.entries(champions)) {
        const statsByRole = Object.fromEntries(
            [0, 1, 2, 3, 4].map((r) => [r, defaultChampionRoleData()]),
        ) as Dataset["championData"][string]["statsByRole"];
        const data = statsByRole[role];
        data.games = spec.games;
        data.wins = spec.wins;
        for (const [enemy, [games, wins]] of Object.entries(spec.vs ?? {})) {
            data.matchup[role][enemy] = { championKey: enemy, games, wins };
        }
        championData[key] = { id: key, key, name: key, i18n: {}, statsByRole };
    }
    return {
        version: "test",
        date: "",
        championData,
        itemData: {},
        runeData: {},
        runePathData: {},
        statShardData: {},
        summonerSpellData: {},
    } satisfies Dataset;
}

const suggestion = (
    championKey: string,
    role: Role = Role.Top,
): Suggestion => ({
    championKey,
    role,
    draftResult: { winrate: 0.5 } as DraftResult,
});

// own: 50% base. vs garen 46.9% (-3.1), vs darius 49% (-1), vs teemo 53% (+3).
const dataset = createDataset({
    own: {
        games: 10000,
        wins: 5000,
        vs: {
            garen: [1000, 469],
            darius: [1000, 490],
            teemo: [1000, 530],
        },
    },
    own2: { games: 10000, wins: 5000, vs: { garen: [1000, 550] } },
    garen: { games: 1000, wins: 500 },
    darius: { games: 1000, wins: 500 },
    teemo: { games: 1000, wins: 500 },
    unknown: { games: 1000, wins: 500 },
});
const enemies = ["garen", "darius", "teemo", "unknown"].map((k) =>
    suggestion(k),
);

describe("getLaneBanSuggestions", () => {
    test("orders by pickrate times how much the enemy lowers my champion", () => {
        const bans = getLaneBanSuggestions(
            dataset,
            enemies,
            Role.Top,
            [{ championKey: "own", weight: 1 }],
            new Set(),
        );
        expect(bans.map((b) => b.championKey)).toEqual([
            "garen",
            "darius",
            "teemo",
            "unknown",
        ]);
        expect(bans[0]!.laneDelta).toBeCloseTo(-3.1);
        expect(bans[0]!.score).toBeCloseTo(0.25 * 0.031);
        expect(bans[0]!.threats[0]!.role).toBe(Role.Top);
        expect(bans[0]!.threats[0]!.probability).toBeCloseTo(0.25);
        expect(bans[0]!.laneDeltas).toEqual([
            { championKey: "own", delta: bans[0]!.laneDelta! },
        ]);
    });

    test("a champion that helps mine, or has no data, scores 0", () => {
        const bans = getLaneBanSuggestions(
            dataset,
            enemies,
            Role.Top,
            [{ championKey: "own", weight: 1 }],
            new Set(),
        );
        const teemo = bans.find((b) => b.championKey === "teemo")!;
        expect(teemo.laneDelta).toBeCloseTo(3);
        expect(teemo.score).toBe(0);
        const unknown = bans.find((b) => b.championKey === "unknown")!;
        expect(unknown.laneDelta).toBeUndefined();
        expect(unknown.laneDeltas).toEqual([]);
        expect(unknown.score).toBe(0);
    });

    test("averages the deltas weighted by champion weight", () => {
        const bans = getLaneBanSuggestions(
            dataset,
            [suggestion("garen")],
            Role.Top,
            [
                { championKey: "own", weight: 3 },
                { championKey: "own2", weight: 1 },
            ],
            new Set(),
        );
        // (3 * -3.1 + 1 * +5) / 4 = -1.075
        expect(bans[0]!.laneDelta).toBeCloseTo(-1.075);
        expect(bans[0]!.laneDeltas!.map((d) => d.championKey)).toEqual([
            "own",
            "own2",
        ]);
    });

    test("skips own champions without matchup data for that enemy", () => {
        const bans = getLaneBanSuggestions(
            dataset,
            [suggestion("darius")],
            Role.Top,
            [
                { championKey: "own", weight: 1 },
                { championKey: "own2", weight: 9 },
            ],
            new Set(),
        );
        expect(bans[0]!.laneDelta).toBeCloseTo(-1);
        expect(bans[0]!.laneDeltas!.map((d) => d.championKey)).toEqual(["own"]);
    });

    test("excludes unavailable champions and renormalizes probabilities", () => {
        const bans = getLaneBanSuggestions(
            dataset,
            enemies,
            Role.Top,
            [{ championKey: "own", weight: 1 }],
            new Set(["garen"]),
        );
        expect(bans.map((b) => b.championKey)).not.toContain("garen");
        expect(bans[0]!.championKey).toBe("darius");
        expect(bans[0]!.threats[0]!.probability).toBeCloseTo(1 / 3);
    });

    test("only lists the enemies of the given role", () => {
        const bans = getLaneBanSuggestions(
            dataset,
            [...enemies, suggestion("garen", Role.Middle)],
            Role.Top,
            [{ championKey: "own", weight: 1 }],
            new Set(),
        );
        expect(bans.filter((b) => b.championKey === "garen")).toHaveLength(1);
    });

    test("without own champions it is the role-only whole-team ranking", () => {
        const withSuggestions = [
            { ...suggestion("garen"), draftResult: { winrate: 0.53 } },
            { ...suggestion("darius"), draftResult: { winrate: 0.5 } },
            { ...suggestion("teemo", Role.Middle) },
        ] as Suggestion[];
        expect(
            getLaneBanSuggestions(
                dataset,
                withSuggestions,
                Role.Top,
                [],
                new Set(),
            ),
        ).toEqual(
            getBanSuggestions(dataset, withSuggestions, new Set(), Role.Top),
        );
    });

    test("an empty role pool gives no suggestions", () => {
        expect(
            getLaneBanSuggestions(
                dataset,
                [suggestion("garen", Role.Middle)],
                Role.Top,
                [{ championKey: "own", weight: 1 }],
                new Set(),
            ),
        ).toEqual([]);
        expect(
            getLaneBanSuggestions(dataset, [], Role.Top, [], new Set()),
        ).toEqual([]);
    });
});
