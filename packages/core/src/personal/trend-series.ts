import { uiLocale } from "../i18n/messages";
import {
    TREND_BUCKET_SIZE,
    TrendBucket,
    TrendKey,
    trendValue,
} from "./analyzer";

/** Values of one metric over the full buckets, oldest to newest. */
export function trendSeries(buckets: readonly TrendBucket[], key: TrendKey) {
    const values = buckets
        .filter((b) => b.games === TREND_BUCKET_SIZE)
        .map((b) => trendValue(b, key))
        .filter((v): v is number => v !== undefined);
    return { values, last: values.at(-1) };
}

const tag = (language: string) =>
    uiLocale(language) === "es" ? "es-ES" : "en";

/** Decimal comma in Spanish, point otherwise (the UI language rule). */
export function formatTrendNumber(
    value: number,
    decimals: number,
    language: string,
) {
    return value.toLocaleString(tag(language), {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: false,
    });
}

const DECIMALS: Record<TrendKey, number> = {
    winrate: 1,
    kda: 2,
    csPerMin: 1,
    damagePerMin: 0,
    visionPerMin: 2,
};

/** Winrate is a 0..1 fraction shown as `50,0 %` (es) / `50.0%` (en). */
export function formatTrendValue(
    key: TrendKey,
    value: number | undefined,
    language: string,
) {
    if (value === undefined) return "-";
    if (key === "winrate") {
        const n = formatTrendNumber(value * 100, DECIMALS.winrate, language);
        return uiLocale(language) === "es" ? `${n} %` : `${n}%`;
    }
    return formatTrendNumber(value, DECIMALS[key], language);
}
