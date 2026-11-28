import { describe, expect, test } from "bun:test";
import { laneScore, laneScoreVerdict } from "./lane-score";

describe("laneScore", () => {
    test.each([
        { delta: 0, score: 2.5 },
        { delta: 2, score: 3.5 },
        { delta: -2, score: 1.5 },
        { delta: 5, score: 5 },
        { delta: -5, score: 0 },
        { delta: 8, score: 5 },
        { delta: -8, score: 0 },
        { delta: 1.2, score: 3.1 },
        { delta: 1.08, score: 3 },
        { delta: 1.12, score: 3.1 },
        { delta: 1.1, score: 3.1 },
        { delta: undefined, score: undefined },
    ])("converts $delta percentage points to $score", ({ delta, score }) => {
        expect(laneScore(delta)).toBe(score);
    });
});

describe("laneScoreVerdict", () => {
    test.each([
        { score: 5, verdict: "win" },
        { score: 3, verdict: "win" },
        { score: 2.9, verdict: "even" },
        { score: 2.5, verdict: "even" },
        { score: 2.1, verdict: "even" },
        { score: 2, verdict: "lose" },
        { score: 0, verdict: "lose" },
        { score: undefined, verdict: undefined },
    ])("a score of $score reads $verdict", ({ score, verdict }) => {
        expect(laneScoreVerdict(score)).toBe(verdict);
    });
});
