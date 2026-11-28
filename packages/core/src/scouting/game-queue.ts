import type { RankInfo, ScoutedPlayer } from "./scouting-snapshot";

export type RankedQueue = "solo" | "flex";

export function rankedQueueFor(queueId: number | undefined): RankedQueue {
    return queueId === 440 || queueId === 700 ? "flex" : "solo";
}

export function gameQueueName(queueId: number | undefined) {
    switch (queueId) {
        case 420:
            return "Ranked Solo/Duo";
        case 440:
            return "Ranked Flex";
        case 700:
            return "Clash";
        default:
            return "Unranked or other";
    }
}

export function rankForGame(
    player: Pick<ScoutedPlayer, RankedQueue>,
    queue: RankedQueue,
): { rank: RankInfo; queue: RankedQueue } {
    const fallback = queue === "solo" ? "flex" : "solo";
    if (
        player[queue].status !== "ranked" &&
        player[fallback].status === "ranked"
    ) {
        return { rank: player[fallback], queue: fallback };
    }
    return { rank: player[queue], queue };
}
