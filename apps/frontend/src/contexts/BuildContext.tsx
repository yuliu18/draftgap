import { useQueryClient, createQuery } from "@tanstack/solid-query";
import {
    JSXElement,
    createContext,
    createEffect,
    createMemo,
    createResource,
    createSignal,
    batch,
    on,
    onCleanup,
    useContext,
} from "solid-js";
import { analyzeBuild } from "@draftgap/core/src/builds/analysis";
import { recommendBuild } from "@draftgap/core/src/builds/recommended-build";
import { fetchBuildData } from "@draftgap/core/src/builds/data";
import { defaultBuildPickIndex } from "@draftgap/core/src/builds/default-build-pick";
import {
    enemyDamageFocus,
    ItemDefenseTags,
    mapItemDefenseTags,
    situationalItems,
} from "@draftgap/core/src/builds/situational-items";
import {
    liveEnemySignals,
    liveSituationalOptions,
    LiveItemProfiles,
    mapLiveItemProfiles,
    parseLiveGame,
    sameLiveChampion,
} from "@draftgap/core/src/builds/live-enemy-items";
import { getTeamDamageDistribution } from "@draftgap/core/src/damage-distribution/damage-distribution";
import { getPickedChampionKey, useDraft } from "./DraftContext";
import { Team } from "@draftgap/core/src/models/Team";
import { BuildEntity } from "@draftgap/core/src/models/build/BuildEntity";
import { useDraftAnalysis } from "./DraftAnalysisContext";
import { useDataset } from "./DatasetContext";
import { useDraftView } from "./DraftViewContext";
import { DEFAULT_BUILD_TIER } from "@draftgap/core/src/builds/lolalytics-page";
import { rankedQueueFor } from "@draftgap/core/src/scouting/game-queue";
import { useMedia } from "../hooks/useMedia";
import { getGameStatus } from "../api/scouting-api";
import { getLiveGame } from "../api/live-client-api";
import { getOwnRankTiers } from "../api/own-rank-api";
import { fetchLolalyticsPage } from "../api/lolalytics-api";

const itemJsonCache = new Map<string, Promise<unknown>>();

// One download of item.json per version for both the defense tags and the live
// item profiles. A failed download resolves to undefined and is not cached.
function loadItemJson(version: string) {
    const cached = itemJsonCache.get(version);
    if (cached) return cached;
    const request = fetch(
        `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/item.json`,
    )
        .then(async (response) => {
            if (!response.ok) throw new Error(`item.json: ${response.status}`);
            return (await response.json()) as unknown;
        })
        .catch((): undefined => {
            // Not cached: the next build asks again.
            itemJsonCache.delete(version);
            return undefined;
        });
    itemJsonCache.set(version, request);
    return request;
}

async function loadDefenseTags(version: string): Promise<ItemDefenseTags> {
    const json = await loadItemJson(version);
    return json === undefined ? {} : mapItemDefenseTags(json);
}

async function loadLiveItemProfiles(
    version: string,
): Promise<LiveItemProfiles> {
    const json = await loadItemJson(version);
    return json === undefined ? {} : mapLiveItemProfiles(json);
}

const LIVE_POLL_MS = 10_000;

export function createBuildContext() {
    const { allyTeam, opponentTeam, ownAllyIndex, selection } = useDraft();
    const { dataset, dataset30Days } = useDataset();
    const { allyTeamComp, opponentTeamComp, draftAnalysisConfig } =
        useDraftAnalysis();
    const { currentDraftView } = useDraftView();

    const [buildPick, _setBuildPick] = createSignal<{
        team: Team;
        index: number;
    }>();

    const [manualBuildPick, setManualBuildPick] = createSignal(false);

    function setBuildPick(pick: { team: Team; index: number } | undefined) {
        const teamPicks = pick?.team === "ally" ? allyTeam : opponentTeam;
        const teamComp =
            pick?.team === "ally" ? allyTeamComp() : opponentTeamComp();
        gtag("event", "set_build_pick", {
            event_category: "build",
            team: pick?.team,
            index: pick?.index,
            champion_key: pick ? teamPicks[pick!.index].championKey : undefined,
            champion_name: pick
                ? dataset()!.championData[teamPicks[pick!.index].championKey!]
                      .name
                : undefined,
            role: pick
                ? [...teamComp!.entries()].find(
                      ([, key]) => key === teamPicks[pick!.index].championKey,
                  )?.[0]
                : undefined,
        });

        batch(() => {
            setManualBuildPick(pick !== undefined);
            _setBuildPick(pick);
        });
    }

    createEffect(() => {
        const current = buildPick();
        if (current) {
            const team = current.team === "ally" ? allyTeam : opponentTeam;
            if (!getPickedChampionKey(team[current.index])) {
                batch(() => {
                    setManualBuildPick(false);
                    _setBuildPick(undefined);
                });
            } else if (manualBuildPick()) {
                return;
            }
        }

        if (currentDraftView().type !== "builds") return;
        const selectedIndex =
            selection.type === "pick" && selection.team === "ally"
                ? selection.index
                : undefined;
        const index = defaultBuildPickIndex(
            allyTeam.map((pick) => getPickedChampionKey(pick) !== undefined),
            ownAllyIndex(),
            selectedIndex,
        );
        if (index >= 0 && buildPick()?.index !== index) {
            _setBuildPick({ team: "ally", index });
        }
    });

    const [selectedEntity, _setSelectedEntity] = createSignal<
        BuildEntity | undefined
    >();
    const [showSelectedEntity, setShowSelectedEntity] = createSignal(false);
    const setSelectedEntity = (entity: BuildEntity | undefined) => {
        if (!entity) {
            setShowSelectedEntity(false);
            return;
        }

        _setSelectedEntity(entity);
        setShowSelectedEntity(true);
    };

    const team = () => (buildPick()?.team === "ally" ? allyTeam : opponentTeam);
    const championKey = () =>
        buildPick()
            ? getPickedChampionKey(team()[buildPick()!.index])
            : undefined;
    const myTeamComp = () => {
        if (!buildPick()) return undefined;
        return buildPick()!.team === "ally"
            ? allyTeamComp()
            : opponentTeamComp();
    };
    const theirTeamComp = () => {
        if (!buildPick()) return undefined;
        return buildPick()!.team === "ally"
            ? opponentTeamComp()
            : allyTeamComp();
    };
    const championRole = () => {
        if (!buildPick() || !myTeamComp()) return undefined;
        return [...myTeamComp()!.entries()].find(
            ([, key]) => key === championKey(),
        )?.[0];
    };

    const { isDesktop } = useMedia();
    const statusSource = createMemo(() => {
        if (!isDesktop || currentDraftView().type !== "builds") return;
        const pick = buildPick();
        return { pick, champion: championKey() };
    });
    const [statusResult, setStatusResult] = createSignal<{
        source: NonNullable<ReturnType<typeof statusSource>>;
        status: Awaited<ReturnType<typeof getGameStatus>>;
    }>();
    createEffect(
        on(statusSource, (source) => {
            if (!source) return;
            let active = true;
            onCleanup(() => {
                active = false;
            });
            void getGameStatus()
                .catch(() => null)
                .then((status) => {
                    if (active) setStatusResult({ source, status });
                });
        }),
    );
    const currentStatus = () => {
        const result = statusResult();
        return result?.source === statusSource() ? result : undefined;
    };
    const statusReady = () => !isDesktop || currentStatus() !== undefined;
    const ownRanks = createQuery(() => ({
        queryKey: ["build-own-rank", currentStatus()?.status?.gameId],
        queryFn: async () => (await getOwnRankTiers()) ?? null,
        enabled: isDesktop && statusReady(),
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    }));
    const requestedTier = () => {
        const queueId = currentStatus()?.status?.queueId;
        const ranks = ownRanks.data;
        return (
            (queueId == null ? undefined : ranks?.[rankedQueueFor(queueId)]) ??
            ranks?.solo ??
            ranks?.flex ??
            DEFAULT_BUILD_TIER
        );
    };

    const tierReady = () =>
        statusReady() && (!isDesktop || !ownRanks.isLoading);
    const queryClient = useQueryClient();
    const query = createQuery(() => ({
        queryKey: [
            "build",
            championKey(),
            championRole(),
            theirTeamComp() ? Object.fromEntries(theirTeamComp()!) : undefined,
            dataset(),
            requestedTier(),
        ] as const,
        queryFn: async ({ queryKey: [, , , , , tier] }) => {
            if (championKey() === undefined || !theirTeamComp() || !dataset()) {
                return null;
            }

            const data = await fetchBuildData(
                queryClient,
                dataset()!,
                championKey()!,
                championRole()!,
                theirTeamComp()!,
                // Build data is read from the Lolalytics build page; leaving
                // this argument out selects the legacy ax.lolalytics.com path.
                fetchLolalyticsPage,
                tier,
            );
            return [...data, tier] as const;
        },
        refetchInterval: false,
        refetchOnMount: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        retry: 1,
        get enabled() {
            return (
                buildPick() != null &&
                currentDraftView().type === "builds" &&
                tierReady()
            );
        },
    }));
    createEffect(() => {
        if (query.isError) {
            console.error("Error while fetching build data", query.error);
        }
    });

    const partialBuildDataset = () => query.data?.[0];
    const fullBuildDataset = () => query.data?.[1];
    const buildTier = () => query.data?.[2];
    const buildTierFallback = () =>
        tierReady() &&
        !query.isFetching &&
        query.data != null &&
        query.data[2] !== query.data[3];

    (window as any).DRAFTGAP_DEBUG.fullBuildDataset = fullBuildDataset;

    (window as any).DRAFTGAP_DEBUG.partialBuildDataset = partialBuildDataset;

    const buildAnalysisResult = createMemo(() => {
        if (!query.data || !dataset() || !dataset30Days()) {
            return;
        }
        return analyzeBuild(
            dataset()!,
            dataset30Days()!,
            query.data[0],
            query.data[1],
            draftAnalysisConfig(),
        );
    });

    const recommendedBuild = createMemo(() =>
        recommendBuild(dataset(), partialBuildDataset(), buildAnalysisResult()),
    );

    // Keyed by the champion too, so a failed download is asked again when
    // another build opens; a version already loaded is served from the cache.
    const [defenseTags] = createResource(
        () => {
            const version = dataset()?.version;
            return version ? ([version, championKey()] as const) : undefined;
        },
        ([version]) => loadDefenseTags(version),
    );
    const situational = createMemo(() => {
        const data = dataset();
        const enemy = theirTeamComp();
        const damage =
            data && enemy
                ? getTeamDamageDistribution(
                      data,
                      new Map(
                          [...enemy].filter(
                              ([role, key]) =>
                                  data.championData[key]?.statsByRole[role]
                                      ?.damageProfile !== undefined,
                          ),
                      ),
                  )
                : undefined;
        const partial = partialBuildDataset();
        const recommendation = recommendedBuild();
        return {
            ...enemyDamageFocus(damage),
            ...situationalItems(
                partial?.items.statsByOrder,
                partial?.games ?? 0,
                defenseTags.state === "ready" ||
                    defenseTags.state === "refreshing"
                    ? (defenseTags.latest ?? {})
                    : {},
                {
                    exclude: recommendation?.available
                        ? recommendation.build.coreItems.map(
                              (slot) => slot.choice.value,
                          )
                        : [],
                    boots: Object.keys(partial?.items.boots ?? {}).map(Number),
                },
            ),
        };
    });

    const [liveProfiles, { refetch: refetchLiveProfiles }] = createResource(
        () => {
            const version = dataset()?.version;
            return version ? ([version, championKey()] as const) : undefined;
        },
        ([version]) => loadLiveItemProfiles(version),
    );

    // Live Client data, polled only on desktop while the Build view shows a
    // pick. One request at a time: the next poll starts 10 s after the last
    // one settles. Errors and "no game" clear the data.
    const liveSource = createMemo(
        () =>
            isDesktop &&
            currentDraftView().type === "builds" &&
            buildPick() !== undefined,
    );
    const [liveGame, setLiveGame] = createSignal<unknown>();
    createEffect(
        on(liveSource, (open) => {
            if (!open) {
                setLiveGame(undefined);
                return;
            }
            let active = true;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const poll = () => {
                getLiveGame()
                    .catch(() => null)
                    .then((game) => {
                        if (!active) return;
                        setLiveGame(game ?? undefined);
                        // A failed item.json download leaves no profiles;
                        // ask again while a game is running.
                        const profiles = liveProfiles.latest;
                        if (
                            game &&
                            liveProfiles.state === "ready" &&
                            profiles &&
                            Object.keys(profiles).length === 0
                        ) {
                            void refetchLiveProfiles();
                        }
                    })
                    .finally(() => {
                        if (active) timer = setTimeout(poll, LIVE_POLL_MS);
                    });
            };
            poll();
            onCleanup(() => {
                active = false;
                clearTimeout(timer);
                setLiveGame(undefined);
            });
        }),
    );
    // Up to three options with their reason, only for the player's own
    // champion: browsing an ally's build shows nothing live.
    const liveOptions = createMemo(() => {
        const data = dataset();
        const key = championKey();
        const partial = partialBuildDataset();
        const profiles =
            liveProfiles.state === "ready" ||
            liveProfiles.state === "refreshing"
                ? liveProfiles.latest
                : undefined;
        const game = parseLiveGame(liveGame());
        if (!data || key === undefined || !partial || !profiles || !game) {
            return [];
        }
        if (!sameLiveChampion(data.championData[key]?.id, game.self.championId))
            return [];
        return liveSituationalOptions(
            liveEnemySignals(game, profiles),
            partial.items.statsByOrder,
            partial.games,
            profiles,
            {
                owned: game.self.items,
                boots: Object.keys(partial.items.boots ?? {}).map(Number),
            },
        );
    });

    return {
        query,
        championKey,
        championRole,
        partialBuildDataset,
        fullBuildDataset,
        buildTier,
        buildTierFallback,
        buildAnalysisResult,
        recommendedBuild,
        situational,
        liveOptions,
        buildPick,
        setBuildPick,
        selectedEntity,
        showSelectedEntity,
        setSelectedEntity,
    };
}

const BuildContext = createContext<ReturnType<typeof createBuildContext>>();

export function BuildProvider(props: { children: JSXElement }) {
    const ctx = createBuildContext();

    return (
        <BuildContext.Provider value={ctx}>
            {props.children}
        </BuildContext.Provider>
    );
}

export const useBuild = () => {
    const useCtx = useContext(BuildContext);
    if (!useCtx) throw new Error("No BuildContext found");

    return useCtx;
};
