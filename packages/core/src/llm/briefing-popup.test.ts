import { expect, test } from "bun:test";
import { enqueueBriefingPopup } from "./briefing-popup";

const first = { me: "Garen", opponent: "Ahri", text: "**Wait for Charm.**" };
const second = { me: "Garen", opponent: "Darius", text: "Respect the pull." };
const eligible = { desktop: true, configured: true, setting: true };

test("queues a completed briefing, including with the default setting", () => {
    expect(enqueueBriefingPopup([], first, eligible)).toEqual([first]);
    expect(
        enqueueBriefingPopup([], first, { ...eligible, setting: undefined }),
    ).toEqual([first]);
});

test.each([
    { ...eligible, desktop: false },
    { ...eligible, configured: false },
    { ...eligible, setting: false },
])("leaves the queue untouched when popup eligibility is %j", (options) => {
    const queue = [first];
    expect(enqueueBriefingPopup(queue, second, options)).toBe(queue);
});

test("does not open on a blank completion", () => {
    const queue = [first];
    expect(enqueueBriefingPopup(queue, { ...second, text: " \n" }, eligible)).toBe(
        queue,
    );
});

test("keeps the current briefing visible when a new one completes", () => {
    const queue = [first];
    expect(enqueueBriefingPopup(queue, second, eligible)).toEqual([first, second]);
    expect(queue).toEqual([first]);
});
