import { expect, test } from "bun:test";
import { buildMatchupBriefing } from "./matchup-briefing";
import {
    appendTurn,
    buildMatchupContext,
    completeChatExchange,
    toChatMessages,
    type MatchupChatInput,
} from "./matchup-chat";

const input: MatchupChatInput = {
    phase: "champ-select",
    me: { championName: "Garen", role: "Top" },
    opponent: { championName: "Darius", role: "Top" },
    responseLanguage: "Spanish",
};

test("briefing adds only a structured instruction to the existing system context", () => {
    const [system, instruction] = buildMatchupBriefing(input);
    expect(system).toEqual(buildMatchupContext(input));
    expect(instruction.role).toBe("user");
    for (const phrase of [
        "levels 1-3",
        "first back",
        "provided kit",
        "starting item",
        "first items",
        "defensive adjustment",
        "bullet points",
        "180 words",
    ]) {
        expect(instruction.content).toContain(phrase);
    }
});

test("optional statistics context shares only build names in the briefing instruction", () => {
    const [system, instruction] = buildMatchupBriefing(input, [
        "Escudo de Doran",
        "Conquistador",
    ]);
    expect(system).toEqual(buildMatchupContext(input));
    expect(instruction.content).toContain(
        "Build recommended by statistics: Escudo de Doran, Conquistador.",
    );
});

test("a failed question is not in request history when it is retried after a briefing", () => {
    const [system, instruction] = buildMatchupBriefing(input);
    const briefing = completeChatExchange([], instruction.content, "Briefing");
    const failed = completeChatExchange(briefing, "Question?", undefined);
    expect(failed).toBe(briefing);
    const retried = appendTurn(failed, "user", "Question?");
    expect(toChatMessages(system, retried)).toEqual([
        system,
        instruction,
        { role: "assistant", content: "Briefing" },
        { role: "user", content: "Question?" },
    ]);
    expect(toChatMessages(system, retried, 1)).toEqual([
        system,
        { role: "user", content: "Question?" },
    ]);
});
