import {
    buildMatchupContext,
    type ChatMessage,
    type MatchupChatInput,
} from "./matchup-chat";

export function buildMatchupBriefing(
    input: MatchupChatInput,
    names: readonly string[] = [],
): [ChatMessage, ChatMessage] {
    const lines = [
        "Write a short matchup briefing in three labelled parts, each with a few short bullet points (about 180 words total).",
        "1. Early lane: how to play levels 1-3 and the first back.",
        "2. Enemy abilities: which to respect and how; name abilities from the provided kit only.",
        "3. Build opinion: starting item, first items and a defensive adjustment against the known enemies. If only the lane opponent is known, make the adjustment conditional.",
    ];
    if (names.length)
        lines.push(`Build recommended by statistics: ${names.join(", ")}.`);
    return [
        buildMatchupContext(input),
        { role: "user", content: lines.join("\n") },
    ];
}
