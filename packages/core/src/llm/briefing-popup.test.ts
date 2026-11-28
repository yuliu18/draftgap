import { expect, test } from "bun:test";
import { nextBriefingPopup } from "./briefing-popup";

const first = { me: "Garen", opponent: "Ahri", text: "**Wait for Charm.**" };
const second = { me: "Garen", opponent: "Darius", text: "Respect the pull." };
const eligible = { desktop: true, configured: true };

test("shows a completed briefing", () => {
    expect(nextBriefingPopup(undefined, first, eligible)).toEqual(first);
});

test("a newer briefing replaces the one shown; an older one is never kept", () => {
    expect(nextBriefingPopup(first, second, eligible)).toEqual(second);
});

test("a manual briefing opens it whatever the automatic setting", () => {
    // The automatic setting only decides whether a briefing is requested.
    expect(nextBriefingPopup(undefined, first, eligible)).toEqual(first);
});

test.each([
    { desktop: false, configured: true },
    { desktop: true, configured: false },
])("keeps what is shown when eligibility is %j", (options) => {
    expect(nextBriefingPopup(first, second, options)).toBe(first);
    expect(nextBriefingPopup(undefined, second, options)).toBeUndefined();
});

test("does not open on a blank completion", () => {
    expect(nextBriefingPopup(first, { ...second, text: " \n" }, eligible)).toBe(
        first,
    );
    expect(
        nextBriefingPopup(undefined, { ...second, text: "" }, eligible),
    ).toBeUndefined();
});
