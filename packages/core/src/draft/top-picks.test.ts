import { expect, test } from "bun:test";
import { topPicks } from "./top-picks";

test.each([
    {
        scenario: "ranks scored rows descending and takes only four",
        scores: [1, 5, 3, 4, 2],
        expected: [1, 3, 2, 4],
    },
    {
        scenario: "keeps table order when no rows are scored",
        scores: [undefined, undefined, undefined, undefined, undefined],
        expected: [0, 1, 2, 3],
    },
    {
        scenario: "places scored rows including zero before unscored rows",
        scores: [undefined, 0, undefined, 4, undefined],
        expected: [3, 1, 0, 2],
    },
    {
        scenario: "keeps table order for tied scores at the cutoff",
        scores: [3, 3, 5, 3, 3, 4],
        expected: [2, 5, 0, 1],
    },
    {
        scenario: "returns all rows when there are fewer than four",
        scores: [undefined, 2.5],
        expected: [1, 0],
    },
    { scenario: "returns no rows for empty input", scores: [], expected: [] },
])("$scenario", ({ scores, expected }) => {
    const rows = scores.map((score, id) => ({ id, score }));
    const order = rows.map(({ id }) => id);
    expect(topPicks(rows, (row) => row.score)).toEqual(
        expected.map((id) => rows[id]!),
    );
    expect(rows.map(({ id }) => id)).toEqual(order);
});
