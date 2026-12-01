import { Role } from "../models/Role";
import { Dataset } from "../models/dataset/Dataset";
import { BanSuggestion, getBanSuggestions } from "./bans";
import { Suggestion } from "./suggestions";
import { getStats } from "./utils";

export type OwnLaneChampion = { championKey: string; weight: number };

export type LaneBanSuggestion = BanSuggestion & {
    /** Weighted lane matchup change for my champions, in percentage points. */
    laneDelta?: number;
    /** Per own champion, in percentage points; only those with matchup data. */
    laneDeltas?: { championKey: string; delta: number }[];
};

/**
 * Lane matchup win rate of `own` against `enemy` minus the base win rate of
 * `own` in the role, in percentage points. Both sides of the matchup are read
 * as the lane score does. Undefined without data.
 */
function laneMatchupDelta(
    dataset: Dataset,
    role: Role,
    own: string,
    enemy: string,
) {
    const base = getStats(dataset, own, role);
    if (base.games === 0) return undefined;

    const mine = getStats(dataset, own, role, "matchup", role, enemy);
    const theirs = getStats(dataset, enemy, role, "matchup", role, own);
    const games = (mine.games + theirs.games) / 2;
    if (games === 0) return undefined;

    const winrate = (mine.wins + (theirs.games - theirs.wins)) / 2 / games;
    return (winrate - base.wins / base.games) * 100;
}

/**
 * Enemy candidates of one lane ranked by how much they lower the win rate of
 * the player's own champions in that lane, times how likely they are picked.
 * Without own champions, the whole-team ranking restricted to the role.
 */
export function getLaneBanSuggestions(
    dataset: Dataset,
    enemySuggestions: Suggestion[],
    role: Role,
    ownChampions: OwnLaneChampion[],
    unavailable: Set<string>,
): LaneBanSuggestion[] {
    if (ownChampions.length === 0) {
        return getBanSuggestions(dataset, enemySuggestions, unavailable, role);
    }

    const candidates = enemySuggestions.filter(
        (s) => s.role === role && !unavailable.has(s.championKey),
    );
    const games = candidates.map(
        (s) => getStats(dataset, s.championKey, role).games,
    );
    const totalGames = games.reduce((sum, g) => sum + g, 0);
    if (totalGames === 0) return [];

    const suggestions = candidates.map((s, i): LaneBanSuggestion => {
        const probability = games[i]! / totalGames;
        const laneDeltas: { championKey: string; delta: number }[] = [];
        let weightSum = 0;
        let weighted = 0;
        for (const own of ownChampions) {
            const delta = laneMatchupDelta(
                dataset,
                role,
                own.championKey,
                s.championKey,
            );
            if (delta === undefined) continue;
            laneDeltas.push({ championKey: own.championKey, delta });
            weightSum += own.weight;
            weighted += own.weight * delta;
        }
        const laneDelta = weightSum > 0 ? weighted / weightSum : undefined;

        // Threats use fractions of win rate, like the whole-team ranking.
        const threat = (probability * Math.max(0, -(laneDelta ?? 0))) / 100;
        return {
            championKey: s.championKey,
            score: threat,
            threats: [
                {
                    role,
                    probability,
                    delta: (laneDelta ?? 0) / 100,
                    threat,
                },
            ],
            laneDelta,
            laneDeltas,
        };
    });

    return suggestions.sort(
        (a, b) =>
            b.score - a.score ||
            b.threats[0]!.probability - a.threats[0]!.probability,
    );
}
