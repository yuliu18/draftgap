import { expect, test } from "bun:test";
import { rankedQueueFor, rankForGame } from "./game-queue";
import type { RankInfo } from "./scouting-snapshot";

test("chooses flex only for flex (including premades) and Clash", () => {
    const queues = [440, 700, 420, 400, 999, undefined].map(rankedQueueFor);
    expect(queues).toEqual(["flex", "flex", "solo", "solo", "solo", "solo"]);
});

test("defaults invalid and other queue IDs to the solo rank", () => {
    expect([0, -1, NaN, 450, 490].map(rankedQueueFor)).toEqual(
        Array(5).fill("solo"),
    );
});

test("prefers the game queue and labels ranked fallbacks", () => {
    const solo = {
        status: "ranked",
        tier: "GOLD",
        wins: 1,
        losses: 1,
    } as const;
    const flex = {
        status: "ranked",
        tier: "IRON",
        wins: 2,
        losses: 1,
    } as const;
    const missing: RankInfo[] = [{ status: "unranked" }, { status: "unknown" }];
    expect(rankForGame({ solo, flex }, "flex")).toEqual({
        rank: flex,
        queue: "flex",
    });
    expect(rankForGame({ solo, flex }, "solo")).toEqual({
        rank: solo,
        queue: "solo",
    });
    for (const rank of missing) {
        expect(rankForGame({ solo, flex: rank }, "flex")).toEqual({
            rank: solo,
            queue: "solo",
        });
        expect(rankForGame({ solo: rank, flex }, "solo")).toEqual({
            rank: flex,
            queue: "flex",
        });
        const noRankedFallback = rankForGame(
            { solo: missing[0], flex: rank },
            "flex",
        );
        expect(noRankedFallback).toEqual({
            rank,
            queue: "flex",
        });
    }
});
