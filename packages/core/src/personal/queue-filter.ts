import type { RankedQueue } from "../scouting/game-queue";
import type { PersonalMatch } from "./personal-stats";

export type PersonalQueueFilter = "all" | RankedQueue;

export function filterPersonalMatchesByQueue(
    matches: readonly PersonalMatch[],
    queue: PersonalQueueFilter,
) {
    if (queue === "all") return { matches, missingQueue: 0 };
    const queueId = queue === "solo" ? 420 : 440;
    let missingQueue = 0;
    const filtered = matches.filter((match) => {
        if (match.perf?.queueId === undefined) missingQueue++;
        return match.perf?.queueId === queueId;
    });
    return { matches: filtered, missingQueue };
}
