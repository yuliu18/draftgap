import { Role } from "../models/Role";
import { PersonalMatch } from "./personal-stats";

export const LANE_POOL_SIZE = 3;
export const LANE_POOL_MIN_GAMES = 3;

export type LanePoolChampion = {
    championKey: string;
    games: number;
    /** Share of the games among the champions kept in the pool. */
    weight: number;
};

/**
 * The up to 3 champions the player has played most in a role, each with at
 * least 3 games there. Ties go to the champion played most recently.
 */
export function getLanePool(
    matches: PersonalMatch[],
    role: Role,
): LanePoolChampion[] {
    const byChampion = new Map<string, { games: number; last: number }>();
    for (const match of matches) {
        if (match.role !== role) continue;
        const entry = byChampion.get(match.championKey) ?? {
            games: 0,
            last: match.timestamp,
        };
        entry.games++;
        entry.last = Math.max(entry.last, match.timestamp);
        byChampion.set(match.championKey, entry);
    }

    const kept = [...byChampion]
        .filter(([, e]) => e.games >= LANE_POOL_MIN_GAMES)
        .sort(
            ([keyA, a], [keyB, b]) =>
                b.games - a.games ||
                b.last - a.last ||
                keyA.localeCompare(keyB),
        )
        .slice(0, LANE_POOL_SIZE);
    const total = kept.reduce((sum, [, e]) => sum + e.games, 0);

    return kept.map(([championKey, e]) => ({
        championKey,
        games: e.games,
        weight: e.games / total,
    }));
}
