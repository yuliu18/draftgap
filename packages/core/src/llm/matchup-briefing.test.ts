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

test("briefing shares the English build names and the system instruction", () => {
    const names = ["Doran's Shield", "Conqueror"];
    const [originalSystem, originalUser] = buildMatchupBriefing(input, names);
    const [system, user] = buildMatchupBriefing(
        { ...input, gameNamesLanguage: "en" },
        names,
    );
    expect(system.content).toEqual(
        originalSystem.content.replace(
            "- Answer in Spanish.\n",
            "- Answer in Spanish.\n- Write item and rune names in English, exactly as given.\n",
        ),
    );
    expect(user).toEqual(originalUser);
    expect(user.content).toContain(
        "Build recommended by statistics: Doran's Shield, Conqueror.",
    );
});

test("champ-select briefing omits scouted players and empty build names", () => {
    const withPlayers: MatchupChatInput = {
        ...input,
        players: {
            queueId: 420,
            roster: [
                {
                    me: true,
                    team: "ally",
                    championName: "Garen",
                    rankQueue: "solo",
                    rank: { status: "unranked" },
                },
            ],
        },
    };
    const [system, instruction] = buildMatchupBriefing(withPlayers, []);
    expect(system).toEqual(buildMatchupContext(withPlayers));
    expect(system.content).not.toMatch(/scout/i);
    expect(instruction.content).not.toContain("Build recommended");
});

test("history bound holds after a briefing and many exchanges", () => {
    const [system, instruction] = buildMatchupBriefing(input);
    let history = completeChatExchange([], instruction.content, "Brief");
    for (let i = 0; i < 20; i++) {
        history = completeChatExchange(history, `q${i}`, `a${i}`);
    }
    const messages = toChatMessages(
        system,
        appendTurn(history, "user", "last"),
        12,
        6000,
    );
    expect(messages.length).toBeLessThanOrEqual(13);
    expect(messages[1].role).toBe("user");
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
