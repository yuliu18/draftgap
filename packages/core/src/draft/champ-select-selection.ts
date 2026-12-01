/**
 * Which ally pick slot a champ select update from the client selects, or
 * undefined to leave the selection alone.
 *
 * Before the player locks their champion, each draft change selects the next
 * ally pick. Once the player has locked, their own slot is selected once and
 * stays selected: allies picking later never move it, so the player's builds,
 * runes and recommendations stay on screen.
 */
export function champSelectPickSelection({
    ownIndex,
    ownLocked,
    ownSlotSelected,
    draftChanged,
    nextAllyPickIndex,
}: {
    /** The player's slot in the ally team, when the client gives it. */
    ownIndex: number | undefined;
    /** The player's pick action is completed. */
    ownLocked: boolean;
    /** The own slot was already selected after the lock in this champ select. */
    ownSlotSelected: boolean;
    draftChanged: boolean;
    /** Slot of the next ally pick, when the next pick is an ally's. */
    nextAllyPickIndex: number | undefined;
}) {
    if (ownLocked && ownIndex !== undefined) {
        return ownSlotSelected ? undefined : ownIndex;
    }
    if (!draftChanged) return undefined;
    return nextAllyPickIndex;
}
