import { describe, expect, test } from "bun:test";
import { getLanePool } from "./lane-pool";
import { PersonalMatch } from "./personal-stats";
import { Role } from "../models/Role";

function games(
    championKey: string,
    role: Role,
    count: number,
    timestamp = 1,
): PersonalMatch[] {
    return Array.from({ length: count }, () => ({
        championKey,
        role,
        win: true,
        timestamp,
    }));
}

describe("getLanePool", () => {
    test("no matches gives an empty pool", () => {
        expect(getLanePool([], Role.Top)).toEqual([]);
    });

    test("drops champions with fewer than 3 games in the role", () => {
        const pool = getLanePool(
            [...games("a", Role.Top, 3), ...games("b", Role.Top, 2)],
            Role.Top,
        );
        expect(pool).toEqual([{ championKey: "a", games: 3, weight: 1 }]);
    });

    test("ignores games in other roles", () => {
        const pool = getLanePool(
            [...games("a", Role.Top, 3), ...games("b", Role.Middle, 10)],
            Role.Top,
        );
        expect(pool.map((p) => p.championKey)).toEqual(["a"]);
    });

    test("keeps the 3 most played, weighted by games share among them", () => {
        const pool = getLanePool(
            [
                ...games("a", Role.Top, 6),
                ...games("b", Role.Top, 3),
                ...games("c", Role.Top, 3),
                ...games("d", Role.Top, 4),
            ],
            Role.Top,
        );
        expect(pool.map((p) => p.championKey)).toEqual(["a", "d", "b"]);
        expect(pool.map((p) => p.weight)).toEqual([6 / 13, 4 / 13, 3 / 13]);
        expect(pool.reduce((s, p) => s + p.weight, 0)).toBeCloseTo(1);
    });

    test("ties go to the most recently played champion", () => {
        const pool = getLanePool(
            [...games("old", Role.Top, 4, 1), ...games("new", Role.Top, 4, 9)],
            Role.Top,
        );
        expect(pool.map((p) => p.championKey)).toEqual(["new", "old"]);
    });
});
