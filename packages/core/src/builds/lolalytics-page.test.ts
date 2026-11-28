import { describe, expect, test } from "bun:test";
import { QueryClient } from "@tanstack/query-core";
import fixture from "./__fixtures__/lolalytics-ahri.json";
import {
    BuildDataNeedsDesktopError,
    LolalyticsPageData,
    extractLolalyticsPageData,
    lolalyticsPageUrl,
    pageDataToBuildSource,
} from "./lolalytics-page";
import {
    fetchBuildData,
    fullDatasetFromLolalyticsData,
    partialDatasetFromLolalyticsData,
} from "./data";
import { Role } from "../models/Role";
import { Dataset } from "../models/dataset/Dataset";

// Fixture: real https://lolalytics.com/lol/ahri/build/ (and /vs/zed/) pages,
// patch=30, tier=emerald_plus, parsed and trimmed (see `source` in the file).
const build = fixture.build as unknown as LolalyticsPageData;
const matchup = fixture.matchup as unknown as LolalyticsPageData;

// Stat shards as in apps/dataset/src/index.ts.
const SHARDS: Record<number, { slots: number[] }> = {
    5001: { slots: [1, 2] },
    5005: { slots: [0] },
    5007: { slots: [0] },
    5008: { slots: [0, 1] },
    5010: { slots: [1] },
    5011: { slots: [2] },
    5013: { slots: [2] },
};
const runeIds = new Set(
    Object.keys(build.runes.stats)
        .map((k) => parseInt(k))
        .filter((id) => id >= 8000),
);
runeIds.delete(8229); // not in the dataset: must be skipped, not fail
const dataset = {
    version: "16.23.1",
    date: "",
    championData: {
        "103": { id: "Ahri" },
        "238": { id: "Zed" },
        "62": { id: "MonkeyKing" },
    },
    itemData: {},
    runePathData: {},
    summonerSpellData: {},
    runeData: Object.fromEntries([...runeIds].map((id) => [id, { id }])),
    statShardData: Object.fromEntries(
        Object.entries(SHARDS).map(([id, v]) => [
            id,
            { id, positions: v.slots.map((slot) => ({ slot, index: 0 })) },
        ]),
    ),
} as unknown as Dataset;

const wins = (games: number, wr: number) => Math.round(games * (wr / 100));
const partial = (page: LolalyticsPageData) =>
    partialDatasetFromLolalyticsData(
        dataset,
        "103",
        Role.Middle,
        pageDataToBuildSource(page),
    );

// Minimal qwik/json document: every value of an object is a base36 index.
function qwikHtml(root: Record<string, unknown>, withEnemy: boolean) {
    const objs: unknown[] = [];
    const push = (v: unknown): string => {
        const idx = objs.length;
        objs.push(null);
        if (Array.isArray(v)) objs[idx] = v.map(push);
        else if (v !== null && typeof v === "object")
            objs[idx] = Object.fromEntries(
                Object.entries(v).map(([k, x]) => [k, push(x)]),
            );
        else objs[idx] = v;
        return idx.toString(36);
    };
    push({ decoy: 1 });
    push({
        ...root,
        analysed: 5,
        avgWr: 51,
        ...(withEnemy ? { enemy: {} } : {}),
    });
    return `<html><script type="qwik/json">${JSON.stringify({ objs })}</script></html>`;
}

describe("lolalyticsPageUrl", () => {
    test("champion page: tier, patch and lane, no region", () => {
        expect(lolalyticsPageUrl("16.23.1", "Ahri", "middle")).toBe(
            "https://lolalytics.com/lol/ahri/build/?tier=emerald_plus&patch=16.23&lane=middle",
        );
    });
    test("30 days patch value is kept", () => {
        expect(lolalyticsPageUrl("30", "Ahri", "middle")).toContain("patch=30");
    });
    test("matchup page uses /vs/<champion>/ and vslane, no region", () => {
        const url = lolalyticsPageUrl("30", "Ahri", "middle", "Zed", "top");
        expect(url).toBe(
            "https://lolalytics.com/lol/ahri/vs/zed/build/?tier=emerald_plus&patch=30&lane=middle&vslane=top",
        );
        expect(url).not.toContain("region");
    });
    test("MonkeyKing maps to wukong", () => {
        expect(lolalyticsPageUrl("30", "MonkeyKing", "top")).toContain(
            "/lol/wukong/",
        );
    });
});

describe("extractLolalyticsPageData", () => {
    const root = {
        header: build.header,
        runes: build.runes,
        startSet: build.startSet,
    };
    test("reads the build object of a champion page", () => {
        const data = extractLolalyticsPageData(qwikHtml(root, true));
        expect(data.header).toEqual(build.header);
        expect(data.runes.stats["8112"]).toEqual(build.runes.stats["8112"]);
    });
    test("reads a matchup page, which has no enemy key", () => {
        const data = extractLolalyticsPageData(qwikHtml(root, false));
        expect(data.header.n).toBe(build.header.n);
    });
    test("throws on a page without qwik data", () => {
        expect(() => extractLolalyticsPageData("<html></html>")).toThrow(
            "Lolalytics page has no qwik/json data",
        );
    });
    test("throws on a page with an unexpected shape", () => {
        const html = qwikHtml(
            { header: {}, runes: build.runes, startSet: [] },
            true,
        );
        expect(() => extractLolalyticsPageData(html)).toThrow(
            "unexpected shape",
        );
    });
});

describe("page data -> PartialBuildDataset", () => {
    test("games and wins come from the header", () => {
        const p = partial(build);
        expect(p.games).toBe(655343);
        expect(p.wins).toBe(wins(655343, 53.09));
        expect(p.championKey).toBe("103");
    });

    test("runes: primary and secondary from the row index", () => {
        const { runes } = partial(build);
        const [, wr, games] = build.runes.stats["8112"][0];
        expect(runes.primary[8112]).toEqual({ wins: wins(games, wr), games });
        const [, swr, sgames] = build.runes.stats["8226"][1];
        expect(runes.secondary[8226]).toEqual({
            wins: wins(sgames, swr),
            games: sgames,
        });
        // 8106 is picked as primary (row 0) and secondary (row 1)
        expect(runes.primary[8106].games).toBe(build.runes.stats["8106"][0][2]);
        expect(runes.secondary[8106].games).toBe(
            build.runes.stats["8106"][1][2],
        );
    });

    test("stat shards: offense, defense and the f-suffixed flex slot", () => {
        const { shards } = partial(build).runes;
        expect(shards.offense[5005].games).toBe(611825);
        expect(shards.offense[5008].games).toBe(36670);
        expect(shards.defense[5001].games).toBe(505386);
        expect(shards.defense[5013].games).toBe(9710);
        expect(shards.flex[5008].games).toBe(build.runes.stats["5008f"][0][2]);
        expect(shards.flex[5010].games).toBe(build.runes.stats["5010f"][0][2]);
    });

    test("items: order 1-5, boots without no-boots/base boots, sorted starting sets", () => {
        const { items } = partial(build);
        expect(items.statsByOrder).toHaveLength(5);
        expect(items.statsByOrder[0][3118]).toEqual({
            wins: wins(404596, 53.12),
            games: 404596,
        });
        expect(Object.keys(items.statsByOrder[4]).length).toBeGreaterThan(0);
        expect(items.boots[3020].games).toBe(374682);
        expect(items.boots[1001]).toBeUndefined();
        expect(items.boots[9999]).toBeUndefined();
        expect(items.startingSets["1056_2003_2003"]).toEqual({
            wins: wins(650052, 53.1),
            games: 650052,
        });
    });

    test("summoner spells: order-insensitive key", () => {
        const { summonerSpells } = partial(build);
        expect(summonerSpells["14_4"]).toEqual({
            wins: wins(457974, 53.54),
            games: 457974,
        });
    });

    test("skills: order [games, wins] and per-level Q W E R", () => {
        const { skills } = partial(build);
        expect(skills.order.QWE).toEqual({
            wins: wins(595814, 53.4),
            games: 595814,
        });
        expect(skills.level).toHaveLength(build.skillEarly!.length);
        expect(skills.level[0].W).toEqual({
            wins: wins(536262, 53.1),
            games: 536262,
        });
        expect(skills.level[5].R.games).toBe(654071);
    });
});

describe("page data -> FullBuildDataset", () => {
    test("a matchup page becomes a matchup entry with its own stats", () => {
        const full = fullDatasetFromLolalyticsData(
            dataset,
            "103",
            Role.Middle,
            pageDataToBuildSource(build),
            [
                {
                    championKey: "238",
                    role: Role.Middle,
                    championData: pageDataToBuildSource(matchup),
                },
            ],
        );
        expect(full.matchups).toHaveLength(1);
        expect(full.matchups[0].games).toBe(27319);
        expect(full.matchups[0].wins).toBe(wins(27319, 51.65));
        expect(full.matchups[0].runes.primary[8112].games).toBe(
            matchup.runes.stats["8112"][0][2],
        );
        expect(full.matchups[0].skills.order.QWE.games).toBe(24637);
    });
});

describe("documented gaps", () => {
    test("G1: item sets are never filled (the page has none either)", () => {
        expect(partial(build).items.sets).toEqual({});
    });
    test("G2: a rune the dataset does not know is skipped, not an error", () => {
        const p = partial(build);
        expect(p.runes.primary[8229]).toBeUndefined();
        expect(p.runes.secondary[8229]).toBeUndefined();
        expect(p.runes.primary[8112]).toBeDefined();
    });
    test("G3: a missing item slot gives an empty slot, not an error", () => {
        const p = partial({ ...build, item5: undefined, item4: undefined });
        expect(p.items.statsByOrder[3]).toEqual({});
        expect(p.items.statsByOrder[4]).toEqual({});
        expect(Object.keys(p.items.statsByOrder[0]).length).toBeGreaterThan(0);
    });
    test("G4: unknown skill orders and malformed rows are dropped", () => {
        const p = partial({
            ...build,
            skillOrder: [["QQQ", 50, 1, 100], ...build.skillOrder!],
            spells: [["4_14", 50, 1] as never, ...build.spells!],
            boots: [[3020], ...build.boots!],
        });
        expect(Object.keys(p.skills.order)).not.toContain("QQQ");
        expect(Object.keys(p.summonerSpells)).toEqual(
            Object.keys(partial(build).summonerSpells),
        );
        expect(Object.keys(p.items.boots).length).toBe(
            Object.keys(partial(build).items.boots).length,
        );
    });
    test("G5: no skill or spell data gives empty maps", () => {
        const p = partial({
            ...build,
            skillOrder: undefined,
            skillEarly: undefined,
            spells: undefined,
        });
        expect(Object.keys(p.skills.order)).toEqual([]);
        expect(p.skills.level).toEqual([]);
        expect(p.summonerSpells).toEqual({});
    });
});

describe("R3-005 qwik/json hardening", () => {
    const wrap = (json: unknown) =>
        `<script type="qwik/json">${JSON.stringify(json)}</script>`;

    test("cyclic references do not recurse forever", () => {
        // objs[1] is the root; its header ("2") points at itself through "2" -> "2".
        const objs = [
            { decoy: 1 },
            {
                analysed: "3",
                avgWr: "3",
                runes: "4",
                startSet: "3",
                header: "2",
            },
            { n: "2", wr: "2" },
            5,
            { stats: "3" },
        ];
        let result: unknown;
        expect(() => {
            result = extractLolalyticsPageData(wrap({ objs }));
        }).toThrow("Lolalytics page has an unexpected shape");
        expect(result).toBeUndefined();
    });

    test("a self-referencing array resolves without hanging", () => {
        const objs = [
            {
                analysed: "1",
                avgWr: "1",
                runes: "2",
                startSet: "3",
                header: "4",
            },
            7,
            { stats: "5" },
            ["3"],
            { n: "1", wr: "1" },
            {},
        ];
        const data = extractLolalyticsPageData(wrap({ objs }));
        expect(data.startSet).toBeDefined();
    });

    test("missing or non-array objs throw the no build data error", () => {
        for (const json of [{}, { objs: null }, { objs: {} }, { objs: "x" }]) {
            expect(() => extractLolalyticsPageData(wrap(json))).toThrow(
                "Lolalytics page has no build data object",
            );
        }
    });
});

describe("R3-006 row validation", () => {
    test("rune stat rows that are not arrays or hold non-finite numbers are dropped", () => {
        const stats = {
            "8112": [[10, 50, 100], "x", [1, null, 3], [1, 2]],
        } as never;
        const source = pageDataToBuildSource({
            ...build,
            runes: { stats },
        });
        expect(source.runes.stats["8112"]).toEqual([[10, 50, 100]]);
        const nonArray = pageDataToBuildSource({
            ...build,
            runes: { stats: { "8112": "oops" } as never },
        });
        expect(nonArray.runes.stats["8112"]).toEqual([]);
    });

    test("skill order rows with non-array or non-finite values are dropped", () => {
        const source = pageDataToBuildSource({
            ...build,
            skillOrder: [
                null as never,
                "QWE" as never,
                ["QWE", 50, 1, null] as never,
                ["QEW", "x", 1, 100] as never,
                ["WQE", 50, 1, 100],
            ],
        });
        expect(source.skills.skillOrder).toEqual([["WQE", 100, 50]]);
    });

    test("skillEarly levels and rows that are not valid never produce NaN or throw", () => {
        const source = pageDataToBuildSource({
            ...build,
            skillEarly: [
                null as never,
                [[50, 1, 100], null, ["x", 1, 100], [50, 1, null]] as never,
                [[60, 1, 10]],
            ],
        });
        const early = source.skills.skillEarly;
        expect(early).toHaveLength(3);
        expect(early[0]).toEqual([]);
        // Positions are kept (Q, W, E, R): bad entries carry no games.
        expect(early[1]).toEqual([
            [100, 50],
            [0, 0],
            [0, 0],
            [0, 0],
        ]);
        expect(early[2]).toEqual([[10, 6]]);
        const p = partial({ ...build, skillEarly: [[[50, 1, null]]] as never });
        expect(JSON.stringify(p.skills.level)).not.toContain("null");
    });
});

describe("fetchBuildData with a page fetcher", () => {
    const html = (page: LolalyticsPageData) =>
        qwikHtml(
            {
                header: page.header,
                runes: page.runes,
                startSet: page.startSet,
                spells: page.spells,
                boots: page.boots,
                item1: page.item1,
                item2: page.item2,
                item3: page.item3,
                item4: page.item4,
                item5: page.item5,
                skillOrder: page.skillOrder,
                skillEarly: page.skillEarly,
            },
            false,
        );
    const opponents = new Map([[Role.Middle, "238"]]);

    test("fetches the champion page, the 30 days page and one page per matchup", async () => {
        const urls: string[] = [];
        const [partialDs, fullDs] = await fetchBuildData(
            new QueryClient(),
            dataset,
            "103",
            Role.Middle,
            opponents,
            async (url) => {
                urls.push(url);
                return html(url.includes("/vs/") ? matchup : build);
            },
        );
        expect(urls.sort()).toEqual(
            [
                "https://lolalytics.com/lol/ahri/build/?tier=emerald_plus&patch=16.23&lane=middle",
                "https://lolalytics.com/lol/ahri/build/?tier=emerald_plus&patch=30&lane=middle",
                "https://lolalytics.com/lol/ahri/vs/zed/build/?tier=emerald_plus&patch=30&lane=middle&vslane=middle",
            ].sort(),
        );
        expect(partialDs.games).toBe(655343);
        expect(fullDs.matchups.map((m) => m.championKey)).toEqual(["238"]);
    });

    test("keys every page by tier and falls back below 500 games", async () => {
        const calls: string[] = [];
        const client = new QueryClient();
        const fetchPage = async (url: string) => {
            calls.push(url);
            const tier = new URL(url).searchParams.get("tier");
            const n = tier === "iron" ? 500 : tier === "gold" ? 499 : 655343;
            return html({ ...build, header: { ...build.header, n } });
        };
        const load = (tier: "iron" | "gold") =>
            fetchBuildData(
                client,
                dataset,
                "103",
                Role.Middle,
                opponents,
                fetchPage,
                tier,
            );
        const [iron, ironFull, ironTier] = await load("iron");
        expect(iron.games).toBe(500);
        expect(ironFull.matchups[0].games).toBe(500);
        expect(ironTier).toBe("iron");
        expect(calls).toHaveLength(3);
        expect(
            calls.every(
                (url) => url.includes("?tier=iron&") && !url.includes("queue="),
            ),
        ).toBe(true);
        calls.length = 0;
        const [gold, goldFull, goldTier] = await load("gold");
        expect(gold.games).toBe(655343);
        expect(goldFull.matchups[0].games).toBe(655343);
        expect(goldTier).toBe("emerald_plus");
        expect(
            calls.filter(
                (url) =>
                    url.includes("?tier=gold&") && url.includes("patch=16.23"),
            ),
        ).toHaveLength(1);
        expect(
            calls.filter((url) => url.includes("?tier=emerald_plus&")),
        ).toHaveLength(3);
    });

    test.each(["16.23", "30"])(
        "a failing gold champion page for patch %s falls back for the whole build",
        async (patch) => {
            const [partial, full, tier] = await fetchBuildData(
                new QueryClient(),
                dataset,
                "103",
                Role.Middle,
                opponents,
                async (url) => {
                    const params = new URL(url).searchParams;
                    const isMatchup = url.includes("/vs/");
                    if (params.get("tier") === "gold") {
                        if (!isMatchup && params.get("patch") === patch)
                            throw new Error("gold page unavailable");
                        return html({
                            ...build,
                            header: { ...build.header, n: 500 },
                        });
                    }
                    return html(isMatchup ? matchup : build);
                },
                "gold",
            );
            expect(tier).toBe("emerald_plus");
            expect(partial.games).toBe(build.header.n);
            expect(full.games).toBe(build.header.n);
            expect(
                full.matchups.map(({ championKey, games }) => [
                    championKey,
                    games,
                ]),
            ).toEqual([["238", matchup.header.n]]);
        },
    );

    test("starts default tier pages without waiting for the patch page", async () => {
        const calls: string[] = [];
        let finishPatch!: () => void;
        const patchPending = new Promise<void>((resolve) => {
            finishPatch = resolve;
        });
        const pending = fetchBuildData(
            new QueryClient(),
            dataset,
            "103",
            Role.Middle,
            opponents,
            async (url) => {
                calls.push(url);
                if (url.includes("patch=16.23")) await patchPending;
                return html(build);
            },
        );
        try {
            expect(calls).toHaveLength(3);
        } finally {
            finishPatch();
            await pending;
        }
    });

    test("a matchup page that fails drops only that matchup", async () => {
        const [, fullDs, tier] = await fetchBuildData(
            new QueryClient(),
            dataset,
            "103",
            Role.Middle,
            opponents,
            async (url) => {
                if (url.includes("/vs/")) throw new Error("404");
                return html(build);
            },
            "gold",
        );
        expect(fullDs.matchups).toEqual([]);
        expect(fullDs.games).toBe(655343);
        expect(tier).toBe("gold");
    });

    test("a failing champion page fails the build; desktop error propagates", async () => {
        await expect(
            fetchBuildData(
                new QueryClient(),
                dataset,
                "103",
                Role.Middle,
                opponents,
                async () => {
                    throw new BuildDataNeedsDesktopError();
                },
            ),
        ).rejects.toBeInstanceOf(BuildDataNeedsDesktopError);
    });
});
