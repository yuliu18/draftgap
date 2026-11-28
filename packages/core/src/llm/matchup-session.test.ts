import { describe, expect, test } from "bun:test";
import {
    carryMatchupHistory,
    shouldAutoBrief,
    type AutoBriefingDecision,
} from "./matchup-session";
import type { ChatTurn } from "./matchup-chat";

const draft = "champ-select:86:0:122:0";
const game = "in-game:123:86:0:122:0";
const turns: readonly ChatTurn[] = [
    { role: "user", content: "Briefing instruction" },
    { role: "assistant", content: "Briefing" },
    { role: "user", content: "Follow-up" },
    { role: "assistant", content: "Answer" },
];

describe("champ-select conversation carry-over", () => {
    test("moves the whole conversation, including the briefing, without mutating the input", () => {
        const other = "in-game:122:86:0:122:0";
        const histories = new Map([
            [draft, turns],
            [game, []],
            [other, turns],
        ]);
        expect(carryMatchupHistory(histories, draft, game)).toEqual(
            new Map([
                [game, turns],
                [other, turns],
            ]),
        );
        expect(histories.get(draft)).toBe(turns);
        expect(histories.get(game)).toEqual([]);
    });

    test("also accepts a new key without a game ID", () => {
        const target = "in-game:86:0:122:0";
        expect(
            carryMatchupHistory(new Map([[draft, turns]]), draft, target),
        ).toEqual(new Map([[target, turns]]));
    });

    test("leaves a populated destination and an empty source alone", () => {
        const occupied = new Map([
            [draft, turns],
            [game, turns.slice(2)],
        ]);
        expect(carryMatchupHistory(occupied, draft, game)).toBe(occupied);
        const empty = new Map([[draft, []]]);
        expect(carryMatchupHistory(empty, draft, game)).toBe(empty);
    });

    test.each([
        "in-game:123:87:0:122:0",
        "in-game:123:86:0:123:0",
        "in-game:123:86:1:122:0",
        "in-game:123:86:0:122:1",
        "champ-select:86:0:122:0",
    ])("does not carry into %s", (target) => {
        const histories = new Map([[draft, turns]]);
        expect(carryMatchupHistory(histories, draft, target)).toBe(histories);
    });
});

const ready: AutoBriefingDecision = {
    ready: true,
    configured: true,
    setting: undefined,
    kitsLoaded: true,
    busy: false,
    briefingState: undefined,
    historyEmpty: true,
    keyStable: true,
    draftComplete: false,
    inGame: false,
};

describe("automatic briefing decision", () => {
    test("allows a stable open draft with an unset or enabled setting", () => {
        expect(shouldAutoBrief(ready)).toBe(true);
        expect(shouldAutoBrief({ ...ready, setting: true })).toBe(true);
    });

    test.each<Partial<AutoBriefingDecision>>([
        { ready: false },
        { configured: false },
        { setting: false },
        { kitsLoaded: false },
        { busy: true },
        { briefingState: "loading" },
        { briefingState: "done" },
        { briefingState: "failed" },
        { historyEmpty: false },
        { keyStable: false },
    ])("blocks with %j", (state) => {
        expect(shouldAutoBrief({ ...ready, ...state })).toBe(false);
    });

    test("skips stability only after draft completion or in game", () => {
        expect(
            shouldAutoBrief({
                ...ready,
                keyStable: false,
                draftComplete: true,
            }),
        ).toBe(true);
        expect(
            shouldAutoBrief({ ...ready, keyStable: false, inGame: true }),
        ).toBe(true);
        expect(
            shouldAutoBrief({
                ...ready,
                keyStable: false,
                inGame: true,
                historyEmpty: false,
            }),
        ).toBe(false);
    });
});
