import { expect, test } from "bun:test";
import { Role } from "../models/Role";
import { filterPersonalMatchesByQueue } from "./queue-filter";

test("filters exact ranked queues and preserves unfiltered history", () => {
    const match = { championKey: "1", role: Role.Top, win: true, timestamp: 1 };
    const solo = { ...match, perf: { queueId: 420 } };
    const flex = { ...match, perf: { queueId: 440 } };
    const clash = { ...match, perf: { queueId: 700 } };
    const noId = { ...match, perf: { kills: 1 } };
    const all = Object.freeze([flex, match, clash, solo, noId]);
    expect(filterPersonalMatchesByQueue(all, "all")).toEqual({
        matches: all,
        missingQueue: 0,
    });
    expect(filterPersonalMatchesByQueue(all, "all").matches).toBe(all);
    expect(filterPersonalMatchesByQueue(all, "solo")).toEqual({
        matches: [solo],
        missingQueue: 2,
    });
    expect(filterPersonalMatchesByQueue(all, "flex")).toEqual({
        matches: [flex],
        missingQueue: 2,
    });
    expect(all).toEqual([flex, match, clash, solo, noId]);
});
