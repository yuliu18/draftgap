import { describe, expect, test } from "bun:test";
import { TREND_BUCKET_SIZE, TrendBucket } from "./analyzer";
import {
    formatTrendNumber,
    formatTrendValue,
    trendSeries,
} from "./trend-series";

const bucket = (
    over: { winrate?: number; kda?: number },
    games = TREND_BUCKET_SIZE,
) =>
    ({
        games,
        wins: 0,
        winrate: over.winrate,
        kda:
            over.kda === undefined
                ? undefined
                : { value: over.kda, sample: 10 },
        startTimestamp: 0,
        endTimestamp: 0,
    }) as unknown as TrendBucket;

describe("trendSeries", () => {
    test("collects the metric of each full bucket, oldest to newest", () => {
        const s = trendSeries(
            [bucket({ kda: 1.5 }), bucket({ kda: 2 }), bucket({ kda: 1.8 })],
            "kda",
        );
        expect(s.values).toEqual([1.5, 2, 1.8]);
        expect(s.last).toBe(1.8);
    });

    test("ignores the partial bucket and buckets without the metric", () => {
        const s = trendSeries(
            [
                bucket({ kda: 1 }),
                bucket({}),
                bucket({ kda: 3 }),
                bucket({ kda: 9 }, 4),
            ],
            "kda",
        );
        expect(s.values).toEqual([1, 3]);
        expect(s.last).toBe(3);
    });

    test("winrate reads the bucket winrate", () => {
        const s = trendSeries([bucket({ winrate: 0.5 })], "winrate");
        expect(s).toEqual({ values: [0.5], last: 0.5 });
    });

    test("no full bucket gives an empty series", () => {
        expect(trendSeries([bucket({ kda: 1 }, 3)], "kda")).toEqual({
            values: [],
            last: undefined,
        });
        expect(trendSeries([], "kda")).toEqual({
            values: [],
            last: undefined,
        });
    });
});

describe("formatTrendNumber", () => {
    test("decimal comma in Spanish, point in English", () => {
        expect(formatTrendNumber(1.85, 2, "es_ES")).toBe("1,85");
        expect(formatTrendNumber(1.85, 2, "en_US")).toBe("1.85");
        expect(formatTrendNumber(3.3, 1, "es_ES")).toBe("3,3");
    });

    test("other languages use the English UI format", () => {
        expect(formatTrendNumber(1.5, 1, "zh_CN")).toBe("1.5");
    });

    test("keeps the requested decimals", () => {
        expect(formatTrendNumber(412.6, 0, "en_US")).toBe("413");
        expect(formatTrendNumber(2, 2, "es_ES")).toBe("2,00");
    });
});

describe("formatTrendValue", () => {
    test("winrate is a percentage with the language separator", () => {
        expect(formatTrendValue("winrate", 0.5, "es_ES")).toBe("50,0 %");
        expect(formatTrendValue("winrate", 0.5, "en_US")).toBe("50.0%");
    });

    test("each metric keeps its decimals", () => {
        expect(formatTrendValue("kda", 1.85, "es_ES")).toBe("1,85");
        expect(formatTrendValue("csPerMin", 7.25, "en_US")).toBe("7.3");
        expect(formatTrendValue("damagePerMin", 812.4, "en_US")).toBe("812");
        expect(formatTrendValue("visionPerMin", 1.2, "es_ES")).toBe("1,20");
    });

    test("a missing value is a dash", () => {
        expect(formatTrendValue("kda", undefined, "es_ES")).toBe("-");
    });
});
