import { describe, expect, test } from "bun:test";
import {
    carryMatchupHistory,
    shouldAutoBrief,
    type AutoBriefingDecision,
} from "./matchup-session";
import type { ChatTurn } from "./matchup-chat";
import * as session from "./matchup-session";
import * as scouting from "../scouting/match-view";

test("backs off after a missing client, but not after a status or unexpected error", () => {
    expect(scouting.statusPollDelay(null)).toBe(10_000);
    const closed = { phase: "None", gameId: null };
    expect(scouting.statusPollDelay(closed)).toBe(3000);
    expect(scouting.statusPollDelay(undefined)).toBe(3000);
});

test.each([
    [false, true, true, "champ-select"],
    [true, false, false, "champ-select"],
    [true, true, false, "champ-select"],
    [true, false, true, "champ-select"],
    [true, true, true, "in-game"],
] as const)(
    "picks the chat phase (%s, %s, %s)",
    (active, mine, theirs, phase) => {
        expect(session.matchupChatPhase(active, mine, theirs)).toBe(phase);
    },
);

test.each([
    [false, false, 2500],
    [false, true, 800],
    [true, false, 800],
] as const)("chooses stability delay (%s, %s)", (inGame, ownSlotKnown, ms) => {
    expect(session.briefingStabilityDelay(inGame, ownSlotKnown)).toBe(ms);
});

test("carrying a conversation releases just the source's attempt", () => {
    const attempts = new Set([draft, game, "other"]);
    expect(session.forgetBriefingAttempt(attempts, draft)).toEqual(
        new Set([game, "other"]),
    );
    expect(attempts.has(draft)).toBe(true);
    expect(session.forgetBriefingAttempt(attempts, "absent")).toBe(attempts);
});

test("only a verified client draft for this game can carry", () => {
    expect(session.syncedDraftGameId(true, 0, 123)).toBe(123);
    expect(session.syncedDraftGameId(true, undefined, 123)).toBeUndefined();
    expect(session.syncedDraftGameId(false, 0, 123)).toBeUndefined();
    // The client does not always give champ select a game id: the draft is
    // still the client's own, marked with 0, and carries to the next game.
    expect(session.syncedDraftGameId(true, 0, undefined)).toBe(0);
    expect(session.isCurrentDraftGame(0, 123)).toBe(true);
    expect(session.isCurrentDraftGame(0, undefined)).toBe(false);
    expect(session.isCurrentDraftGame(123, 123)).toBe(true);
    expect(session.isCurrentDraftGame(122, 123)).toBe(false);
    expect(session.isCurrentDraftGame(undefined, 123)).toBe(false);
    expect(session.isCurrentDraftGame(undefined, undefined)).toBe(false);
});

test("the manual ally choice is specific to the selected slot and champion", () => {
    const choice = { index: 0, championKey: "86" };
    const original = { championKey: "86" };
    expect(session.validManualAlly(choice, [original])).toBe(choice);
    expect(session.validManualAlly(choice, [{}, original])).toBeUndefined();
    expect(
        session.validManualAlly(choice, [{ championKey: "87" }]),
    ).toBeUndefined();
    expect(session.validManualAlly(choice, [])).toBeUndefined();
});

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

    test.each([1, 123, Number.MAX_SAFE_INTEGER])(
        "accepts the same pair with game id %s",
        (id) => {
            const target = `in-game:${id}:86:0:122:0`;
            const histories = new Map([[draft, turns]]);
            expect(carryMatchupHistory(histories, draft, target)).toEqual(
                new Map([[target, turns]]),
            );
        },
    );

    test("does not move a no-id game conversation to an identified game", () => {
        const source = "in-game:86:0:122:0";
        const histories = new Map([[source, turns]]);
        expect(carryMatchupHistory(histories, source, game)).toBe(histories);
    });

    test("leaves a missing source alone", () => {
        const histories = new Map([[game, []]]);
        expect(carryMatchupHistory(histories, draft, game)).toBe(histories);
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
        "in-game",
        "in-game:",
        "in-game:1:2:86:0:122:0",
        "",
        "in-game:86:0:122",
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

    test.each<Partial<AutoBriefingDecision>>([
        { busy: true },
        { briefingState: "failed" },
        { setting: false },
        { configured: false },
        { kitsLoaded: false },
        { historyEmpty: false },
    ])("still blocks in game with %j", (state) => {
        expect(shouldAutoBrief({ ...ready, inGame: true, ...state })).toBe(
            false,
        );
    });

    test("skips stability only for a completed champ-select draft", () => {
        expect(
            shouldAutoBrief({
                ...ready,
                keyStable: false,
                draftComplete: true,
            }),
        ).toBe(true);
        expect(
            shouldAutoBrief({
                ...ready,
                keyStable: false,
                inGame: true,
                draftComplete: true,
            }),
        ).toBe(false);
        expect(shouldAutoBrief({ ...ready, inGame: true })).toBe(true);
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
