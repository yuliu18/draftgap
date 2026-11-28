/** Take up to four picks from the displayed rows, preserving table order for ties. */
export function topPicks<T>(
    rows: readonly T[],
    scoreFor: (row: T) => number | undefined,
) {
    return rows
        .map((row) => ({ row, score: scoreFor(row) ?? -Infinity }))
        .sort((a, b) => b.score - a.score || 0)
        .slice(0, 4)
        .map(({ row }) => row);
}
