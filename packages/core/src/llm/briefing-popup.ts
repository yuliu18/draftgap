export type BriefingPopup = { me: string; opponent: string; text: string };

type PopupOptions = {
    desktop: boolean;
    configured: boolean;
    setting: boolean | undefined;
};

export function enqueueBriefingPopup(
    queue: readonly BriefingPopup[],
    briefing: BriefingPopup,
    { desktop, configured, setting }: PopupOptions,
): readonly BriefingPopup[] {
    if (!desktop || !configured || setting === false || !briefing.text.trim())
        return queue;
    return [...queue, briefing];
}
