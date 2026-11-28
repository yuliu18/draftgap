import type { ChatTurn } from "./matchup-chat";

export type AutoBriefingDecision = {
    ready: boolean;
    configured: boolean;
    setting: boolean | undefined;
    kitsLoaded: boolean;
    busy: boolean;
    briefingState: "loading" | "done" | "failed" | undefined;
    historyEmpty: boolean;
    keyStable: boolean;
    draftComplete: boolean;
    inGame: boolean;
};

export function shouldAutoBrief(decision: AutoBriefingDecision) {
    return (
        decision.ready &&
        decision.configured &&
        decision.setting !== false &&
        decision.kitsLoaded &&
        !decision.busy &&
        decision.briefingState === undefined &&
        decision.historyEmpty &&
        (decision.keyStable || decision.draftComplete || decision.inGame)
    );
}

export function carryMatchupHistory(
    histories: ReadonlyMap<string, readonly ChatTurn[]>,
    oldKey: string,
    newKey: string,
) {
    const [phase, ...pair] = newKey.split(":");
    if (pair.length === 5) pair.shift(); // Optional game ID.
    const previous = histories.get(oldKey);
    if (
        phase !== "in-game" ||
        pair.length !== 4 ||
        oldKey !== `champ-select:${pair.join(":")}` ||
        !previous?.length ||
        histories.get(newKey)?.length
    ) {
        return histories;
    }
    const next = new Map(histories);
    next.delete(oldKey);
    next.set(newKey, previous);
    return next;
}
