export type BriefingPopup = { me: string; opponent: string; text: string };

type PopupOptions = {
    desktop: boolean;
    configured: boolean;
};

/**
 * The briefing to show after one completes: only the latest is kept, so
 * advice for a superseded matchup never shows. Whether briefings are
 * requested automatically is decided upstream; a manual one opens it too.
 */
export function nextBriefingPopup(
    current: BriefingPopup | undefined,
    briefing: BriefingPopup,
    { desktop, configured }: PopupOptions,
): BriefingPopup | undefined {
    if (!desktop || !configured || !briefing.text.trim()) return current;
    return briefing;
}
