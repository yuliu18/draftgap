import {
    For,
    JSXElement,
    Show,
    createEffect,
    createMemo,
    createSignal,
    on,
    onCleanup,
} from "solid-js";
import {
    AccountAnalysis,
    COMPARISON_BASELINE,
    ChampionBaselines,
    Metric,
    PickMetrics,
    TrendDirection,
    TrendKey,
    analyzePersonalMatches,
} from "@draftgap/core/src/personal/analyzer";
import {
    filterPersonalMatchesByQueue,
    type PersonalQueueFilter,
} from "@draftgap/core/src/personal/queue-filter";
import { DialogContent, DialogHeader, DialogTitle } from "../common/Dialog";
import { ChampionLabel } from "../common/ChampionLabel";
import { usePersonal } from "../../contexts/PersonalContext";
import { useDataset } from "../../contexts/DatasetContext";
import { useI18n } from "../../contexts/I18nContext";
import { useUser } from "../../contexts/UserContext";
import {
    formatTrendNumber,
    formatTrendValue,
    trendSeries,
} from "@draftgap/core/src/personal/trend-series";
import { TrendSparkline } from "./TrendSparkline";
import { lolalyticsTier } from "@draftgap/core/src/builds/lolalytics-page";
import { fetchChampionBaseline } from "../../api/lolalytics-api";
import { getOwnRankTiers } from "../../api/own-rank-api";

const minutes = (m: Metric | undefined) =>
    m === undefined ? "-" : `${Math.round(m.value / 60)} min`;

function Card(props: { label: string; value: string; sub?: string }) {
    return (
        <div class="flex flex-col rounded-md border border-pg-ln bg-pg-s2 px-3 py-2">
            <span class="text-[11px] text-pg-dim">{props.label}</span>
            <span class="text-base font-semibold tabular-nums">
                {props.value}
            </span>
            <Show when={props.sub}>
                <span class="text-xs text-pg-dim">{props.sub}</span>
            </Show>
        </div>
    );
}

function Th(props: { children: JSXElement; class?: string }) {
    return (
        <th class={`px-2 py-1 text-right font-normal ${props.class ?? ""}`}>
            {props.children}
        </th>
    );
}

/** The analyzer body, shared by the dialog and the Cuenta page. */
export function AccountAnalyzerContent(props: { scroll?: boolean }) {
    const { matches } = usePersonal();
    const { dataset } = useDataset();
    const { t, roleName } = useI18n();
    const { config } = useUser();
    // Numbers follow the UI language: decimal comma in Spanish.
    const pct = (v?: number) => formatTrendValue("winrate", v, config.language);
    const num = (m: Metric | undefined, decimals = 1) =>
        m === undefined
            ? "-"
            : formatTrendNumber(m.value, decimals, config.language);

    const [queue, setQueue] = createSignal<PersonalQueueFilter>("all");
    const filtered = createMemo(() =>
        filterPersonalMatchesByQueue(matches(), queue()),
    );
    const [ranks, setRanks] =
        createSignal<Awaited<ReturnType<typeof getOwnRankTiers>>>();
    let mounted = true;
    let rankRequestInFlight = false;
    let retryAfterRequest = false;
    const refreshTier = async (matchesChanged: boolean) => {
        if (!mounted || ranks()) return;
        if (rankRequestInFlight) {
            if (matchesChanged) retryAfterRequest = true;
            return;
        }
        rankRequestInFlight = true;
        try {
            do {
                retryAfterRequest = false;
                // A failed lookup is "not available yet": the retry continues.
                const result = await getOwnRankTiers().catch(() => undefined);
                if (!mounted) return;
                if (result) {
                    clearInterval(rankRetry);
                    setRanks(result);
                    return;
                }
            } while (retryAfterRequest);
        } finally {
            rankRequestInFlight = false;
        }
    };
    const rankRetry = setInterval(() => void refreshTier(false), 30_000);
    createEffect(on(matches, () => void refreshTier(true)));
    onCleanup(() => {
        mounted = false;
        clearInterval(rankRetry);
    });

    const ownTier = createMemo(() => {
        const selected = queue();
        const tiers = ranks();
        return selected === "all"
            ? (tiers?.solo ?? tiers?.flex)
            : tiers?.[selected];
    });
    const [baselines, setBaselines] = createSignal<
        Record<string, ChampionBaselines>
    >({});
    const requests = new Map<
        string,
        ReturnType<typeof fetchChampionBaseline>
    >();
    createEffect(() => {
        const tier = ownTier();
        const matchesInQueue = filtered().matches;
        if (!tier || !matchesInQueue.some((match) => match.perf !== undefined))
            return;
        const champions = dataset()?.championData;
        if (!champions) return;
        const shownKeys = new Set(
            matchesInQueue.map((match) => match.championKey),
        );
        let active = true;
        onCleanup(() => {
            active = false;
        });
        void (async () => {
            // Fetch one at a time and share the request across rows for the same champion.
            for (const key of shownKeys) {
                const id = champions[key]?.id;
                if (!id) continue;
                const cacheKey = `${id}:${tier}`;
                let request = requests.get(cacheKey);
                if (!request) {
                    request = fetchChampionBaseline(id, tier);
                    requests.set(cacheKey, request);
                }
                const baseline = await request;
                // A failed lookup is not kept, so a later run can try again.
                if (!baseline) requests.delete(cacheKey);
                if (!active) return;
                if (baseline)
                    setBaselines((current) => ({
                        ...current,
                        [tier]: { ...current[tier], [key]: baseline },
                    }));
            }
        })();
    });

    const analysis = createMemo<AccountAnalysis>(() =>
        analyzePersonalMatches(
            [...filtered().matches],
            dataset(),
            baselines()[ownTier() ?? ""] ?? {},
        ),
    );

    const baselineLabel = (baseline: string) => {
        const tier =
            baseline === COMPARISON_BASELINE
                ? "emerald_plus"
                : lolalyticsTier(baseline.toUpperCase());
        return t("analyzer.compare.baseline", {
            tier: tier ? t(`analyzer.tier.${tier}`) : baseline,
        });
    };

    const n = (m: Metric | undefined) =>
        m ? t("analyzer.sample", { n: m.sample }) : undefined;

    const kda = (m: PickMetrics) => num(m.kda, 2);
    const kdaAverage = (m: PickMetrics) =>
        m.kills && m.deaths && m.assists
            ? `${num(m.kills)} / ${num(m.deaths)} / ${num(m.assists)}`
            : "-";

    const directionLabel = (d: TrendDirection) => t(`analyzer.trend.${d}`);
    const trendRows: [string, TrendKey][] = [
        ["analyzer.metric.winrate", "winrate"],
        ["analyzer.metric.kda", "kda"],
        ["analyzer.metric.cs", "csPerMin"],
        ["analyzer.metric.damage", "damagePerMin"],
        ["analyzer.metric.vision", "visionPerMin"],
    ];

    const formRow = (label: string, m: PickMetrics) => (
        <tr>
            <td class="px-2 py-1">{label}</td>
            <td class="px-2 py-1 text-right">
                {m.wins}/{m.games} ({pct(m.winrate)})
            </td>
            <td class="px-2 py-1 text-right">
                {kda(m)} <span class="text-xs text-pg-dim">{n(m.kda)}</span>
            </td>
        </tr>
    );

    const streakLabel = () => {
        const current = analysis().streaks.current;
        if (!current) return t("analyzer.streak.none");
        if (current.length === 1) {
            return t(
                current.type === "win"
                    ? "analyzer.streak.winOne"
                    : "analyzer.streak.lossOne",
            );
        }
        return t(
            current.type === "win"
                ? "analyzer.streak.win"
                : "analyzer.streak.loss",
            { n: current.length },
        );
    };

    const analysisBody = (
        <Show
            when={analysis().matchesWithPerf > 0}
            fallback={<span class="text-pg-dim">{t("analyzer.empty")}</span>}
        >
            <div
                class={`flex flex-col gap-4 ${props.scroll ? "max-h-[70vh] overflow-y-auto pr-1" : ""}`}
            >
                <span class="text-xs text-pg-dim">
                    {t("analyzer.partial", {
                        withPerf: analysis().matchesWithPerf,
                        total: analysis().overall.games,
                    })}
                </span>

                <h3 class="border-b border-pg-ln pb-2 text-xs font-semibold text-pg-mu">
                    {t("analyzer.section.summary")}
                </h3>
                <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <Card
                        label={t("analyzer.metric.games")}
                        value={`${analysis().overall.games}`}
                    />
                    <Card
                        label={t("analyzer.metric.winrate")}
                        value={pct(analysis().overall.winrate)}
                    />
                    <Card
                        label={t("analyzer.metric.kda")}
                        value={kda(analysis().overall)}
                        sub={`${kdaAverage(analysis().overall)} ${n(analysis().overall.kda) ?? ""}`}
                    />
                    <Card
                        label={t("analyzer.metric.cs")}
                        value={num(analysis().overall.csPerMin)}
                        sub={n(analysis().overall.csPerMin)}
                    />
                    <Card
                        label={t("analyzer.metric.gold")}
                        value={num(analysis().overall.goldPerMin, 0)}
                        sub={n(analysis().overall.goldPerMin)}
                    />
                    <Card
                        label={t("analyzer.metric.damage")}
                        value={num(analysis().overall.damagePerMin, 0)}
                        sub={n(analysis().overall.damagePerMin)}
                    />
                    <Card
                        label={t("analyzer.metric.vision")}
                        value={num(analysis().overall.visionPerMin, 2)}
                        sub={n(analysis().overall.visionPerMin)}
                    />
                    <Card
                        label={t("analyzer.metric.duration")}
                        value={minutes(analysis().overall.duration)}
                        sub={n(analysis().overall.duration)}
                    />
                </div>

                <h3 class="border-b border-pg-ln pb-2 text-xs font-semibold text-pg-mu">
                    {t("analyzer.section.picks")}
                </h3>
                <table class="w-full text-[13px] tabular-nums">
                    <thead class="text-[11px] font-medium text-pg-dim">
                        <tr>
                            <th class="px-2 py-1 text-left font-normal">
                                {t("pool.col.role")}
                            </th>
                            <th class="px-2 py-1 text-left font-normal">
                                {t("pool.col.champion")}
                            </th>
                            <Th>{t("analyzer.metric.games")}</Th>
                            <Th>{t("analyzer.metric.winrate")}</Th>
                            <Th>{t("analyzer.col.vsAverage")}</Th>
                            <Th>{t("analyzer.metric.kda")}</Th>
                            <Th>{t("analyzer.metric.average")}</Th>
                            <Th>{t("analyzer.metric.cs")}</Th>
                            <Th>{t("analyzer.metric.gold")}</Th>
                            <Th>{t("analyzer.metric.damage")}</Th>
                            <Th>{t("analyzer.metric.vision")}</Th>
                            <Th>{t("analyzer.metric.duration")}</Th>
                        </tr>
                    </thead>
                    <tbody>
                        <For each={analysis().byPick}>
                            {(pick) => (
                                <tr class="border-t border-pg-ln">
                                    <td class="px-2 py-1">
                                        <span class="text-pg-mu">
                                            {roleName(pick.role)}
                                        </span>
                                    </td>
                                    <td class="px-2 py-1">
                                        <Show
                                            when={
                                                dataset()?.championData[
                                                    pick.championKey
                                                ]
                                            }
                                            fallback={pick.championKey}
                                        >
                                            <ChampionLabel
                                                championKey={pick.championKey}
                                            />
                                        </Show>
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {pick.metrics.games}
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {pct(pick.metrics.winrate)}
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        <Show
                                            when={pick.comparison}
                                            fallback={t(
                                                "analyzer.compare.none",
                                            )}
                                        >
                                            {(c) => (
                                                <>
                                                    <span
                                                        classList={{
                                                            "text-pg-pos":
                                                                c().delta > 0,
                                                            "text-pg-neg":
                                                                c().delta < 0,
                                                        }}
                                                    >
                                                        {c().delta > 0
                                                            ? "+"
                                                            : ""}
                                                        {formatTrendNumber(
                                                            c().delta * 100,
                                                            1,
                                                            config.language,
                                                        )}
                                                        {" ("}
                                                        {pct(
                                                            c().championWinrate,
                                                        )}
                                                        {")"}
                                                    </span>
                                                    <div class="text-xs text-pg-dim">
                                                        {baselineLabel(
                                                            c().baseline,
                                                        )}
                                                    </div>
                                                </>
                                            )}
                                        </Show>
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {kda(pick.metrics)}
                                        <div class="text-xs text-pg-dim">
                                            {n(pick.metrics.kda)}
                                        </div>
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {kdaAverage(pick.metrics)}
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {num(pick.metrics.csPerMin)}
                                        <div class="text-xs text-pg-dim">
                                            {n(pick.metrics.csPerMin)}
                                        </div>
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {num(pick.metrics.goldPerMin, 0)}
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {num(pick.metrics.damagePerMin, 0)}
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {num(pick.metrics.visionPerMin, 2)}
                                    </td>
                                    <td class="px-2 py-1 text-right">
                                        {minutes(pick.metrics.duration)}
                                    </td>
                                </tr>
                            )}
                        </For>
                    </tbody>
                </table>
                <span class="text-xs text-pg-dim">
                    {t("analyzer.compare.note")}
                </span>

                <h3 class="border-b border-pg-ln pb-2 text-xs font-semibold text-pg-mu">
                    {t("analyzer.section.recent")}
                </h3>
                <table class="w-full max-w-md text-[13px] tabular-nums">
                    <tbody>
                        {formRow(
                            t("analyzer.recent.last", { n: 10 }),
                            analysis().recent.last10,
                        )}
                        {formRow(
                            t("analyzer.recent.last", { n: 20 }),
                            analysis().recent.last20,
                        )}
                    </tbody>
                </table>

                <h3 class="border-b border-pg-ln pb-2 text-xs font-semibold text-pg-mu">
                    {t("analyzer.section.trends")}
                </h3>
                <table class="w-full text-[13px] tabular-nums">
                    <thead class="text-[11px] font-medium text-pg-dim">
                        <tr>
                            <th class="px-2 py-1 text-left font-normal" />
                            <th class="px-2 py-1 text-left font-normal" />
                            <Th>{t("analyzer.trend.last")}</Th>
                            <Th>{t("analyzer.trend.direction")}</Th>
                        </tr>
                    </thead>
                    <tbody>
                        <For each={trendRows}>
                            {([label, key]) => {
                                const series = () =>
                                    trendSeries(analysis().trends.buckets, key);
                                const title = () =>
                                    series()
                                        .values.map(
                                            (v, i) =>
                                                `${t("analyzer.trend.block")} ${i + 1}: ${formatTrendValue(key, v, config.language)}`,
                                        )
                                        .join("\n");
                                return (
                                    <tr class="border-t border-pg-ln">
                                        <td class="whitespace-nowrap px-2 py-1">
                                            {t(label as any)}
                                        </td>
                                        <td class="w-full min-w-24 px-2 py-1">
                                            <TrendSparkline
                                                values={series().values}
                                                title={title()}
                                            />
                                        </td>
                                        <td class="whitespace-nowrap px-2 py-1 text-right">
                                            {formatTrendValue(
                                                key,
                                                series().last,
                                                config.language,
                                            )}
                                        </td>
                                        <td class="whitespace-nowrap px-2 py-1 text-right">
                                            {directionLabel(
                                                analysis().trends.direction[
                                                    key
                                                ],
                                            )}
                                        </td>
                                    </tr>
                                );
                            }}
                        </For>
                    </tbody>
                </table>

                <h3 class="border-b border-pg-ln pb-2 text-xs font-semibold text-pg-mu">
                    {t("analyzer.section.streaks")}
                </h3>
                <div class="flex flex-wrap gap-2">
                    <Card
                        label={t("analyzer.streak.current")}
                        value={streakLabel()}
                    />
                    <div class="flex flex-col justify-center text-[13px]">
                        <span>
                            {t("analyzer.streak.longestWin", {
                                n: analysis().streaks.longestWin,
                            })}
                        </span>
                        <span>
                            {t("analyzer.streak.longestLoss", {
                                n: analysis().streaks.longestLoss,
                            })}
                        </span>
                    </div>
                </div>
            </div>
        </Show>
    );

    return (
        <div class="flex flex-col gap-3">
            <label class="flex items-center gap-2 text-sm text-pg-mu">
                {t("analyzer.queue.label")}
                <select
                    class="rounded-md border border-pg-ln bg-pg-s2 px-2 py-1"
                    value={queue()}
                    onChange={(event) => {
                        const value = event.currentTarget.value;
                        if (
                            value === "all" ||
                            value === "solo" ||
                            value === "flex"
                        ) {
                            setQueue(value);
                        }
                    }}
                >
                    <option value="all">{t("analyzer.queue.all")}</option>
                    <option value="solo">{t("analyzer.queue.solo")}</option>
                    <option value="flex">{t("analyzer.queue.flex")}</option>
                </select>
            </label>
            <Show when={filtered().missingQueue > 0}>
                <p class="text-xs text-pg-dim">
                    {t("analyzer.queue.missing", {
                        count: filtered().missingQueue,
                    })}
                </p>
            </Show>
            {analysisBody}
        </div>
    );
}

export function AccountAnalyzerDialog() {
    const { t } = useI18n();

    return (
        <DialogContent class="max-w-5xl">
            <DialogHeader>
                <DialogTitle>{t("analyzer.title")}</DialogTitle>
            </DialogHeader>
            <AccountAnalyzerContent scroll />
        </DialogContent>
    );
}
