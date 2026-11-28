/** Convert a lane win-rate advantage in percentage points to a 0–5 score. */
export function laneScore(advantagePercentagePoints: number | undefined) {
    if (advantagePercentagePoints === undefined) return undefined;

    const score = Math.min(
        5,
        Math.max(0, 2.5 + 0.5 * advantagePercentagePoints),
    );
    return Math.round(score * 10) / 10;
}

export type LaneScoreVerdict = "win" | "even" | "lose";

/**
 * The word shown with a score: within one percentage point of even
 * (2.0 < score < 3.0) the lane is even.
 */
export function laneScoreVerdict(
    score: number | undefined,
): LaneScoreVerdict | undefined {
    if (score === undefined) return undefined;
    if (score >= 3) return "win";
    if (score <= 2) return "lose";
    return "even";
}
