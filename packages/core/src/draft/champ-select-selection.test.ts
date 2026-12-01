import { describe, expect, test } from "bun:test";
import { champSelectPickSelection } from "./champ-select-selection";

describe("champSelectPickSelection", () => {
    test("before the player locks, a draft change selects the next ally pick", () => {
        expect(
            champSelectPickSelection({
                ownIndex: 3,
                ownLocked: false,
                ownSlotSelected: false,
                draftChanged: true,
                nextAllyPickIndex: 1,
            }),
        ).toBe(1);
    });

    test("without a draft change nothing is selected", () => {
        expect(
            champSelectPickSelection({
                ownIndex: 3,
                ownLocked: false,
                ownSlotSelected: false,
                draftChanged: false,
                nextAllyPickIndex: 1,
            }),
        ).toBeUndefined();
    });

    test("when the player locks, the own slot is selected once", () => {
        expect(
            champSelectPickSelection({
                ownIndex: 0,
                ownLocked: true,
                ownSlotSelected: false,
                draftChanged: true,
                nextAllyPickIndex: 1,
            }),
        ).toBe(0);
    });

    test("after the own slot was selected, later ally picks never move the selection", () => {
        expect(
            champSelectPickSelection({
                ownIndex: 0,
                ownLocked: true,
                ownSlotSelected: true,
                draftChanged: true,
                nextAllyPickIndex: 2,
            }),
        ).toBeUndefined();
    });

    test("with no known own slot, ally picks keep selecting the next pick", () => {
        expect(
            champSelectPickSelection({
                ownIndex: undefined,
                ownLocked: false,
                ownSlotSelected: false,
                draftChanged: true,
                nextAllyPickIndex: 4,
            }),
        ).toBe(4);
    });

    test("no next ally pick and no own lock selects nothing", () => {
        expect(
            champSelectPickSelection({
                ownIndex: 2,
                ownLocked: false,
                ownSlotSelected: false,
                draftChanged: true,
                nextAllyPickIndex: undefined,
            }),
        ).toBeUndefined();
    });
});
