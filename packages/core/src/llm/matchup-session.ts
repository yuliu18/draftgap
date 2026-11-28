import type { ChatTurn, MatchupPhase } from "./matchup-chat";

export function matchupChatPhase(
    activeGame: boolean,
    hasMine: boolean,
    hasOpponent: boolean,
): MatchupPhase {
    return activeGame && hasMine && hasOpponent ? "in-game" : "champ-select";
}

export function briefingStabilityDelay(inGame: boolean, ownSlotKnown: boolean) {
    return inGame || ownSlotKnown ? 800 : 2500;
}

export function forgetBriefingAttempt(
    attempts: ReadonlySet<string>,
    key: string,
) {
    if (!attempts.has(key)) return attempts;
    const next = new Set(attempts);
    next.delete(key);
    return next;
}

export function syncedDraftGameId(
    syncingChampSelect: boolean,
    ownAllyIndex: number | undefined,
    gameId: number | undefined,
) {
    // 0 marks a client draft whose champ select carried no game id.
    return syncingChampSelect && ownAllyIndex !== undefined
        ? (gameId ?? 0)
        : undefined;
}

export function isCurrentDraftGame(
    sourceGame: number | undefined,
    targetGame: number | undefined,
) {
    if (sourceGame === undefined || targetGame === undefined) return false;
    return sourceGame === 0 || sourceGame === targetGame;
}

export type ManualAllyChoice = { index: number; championKey: string };

export function validManualAlly(
    choice: ManualAllyChoice | undefined,
    picks: readonly { championKey?: string }[],
) {
    return choice && picks[choice.index]?.championKey === choice.championKey
        ? choice
        : undefined;
}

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
        (decision.keyStable || (!decision.inGame && decision.draftComplete))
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
