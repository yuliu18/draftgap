import { invoke, isTauri } from "@tauri-apps/api/core";

// Read-only (GET) snapshot of the running game from the official Live Client
// Data API: { activePlayerName, players }. Resolves to null when there is no
// game, it is still loading, or this is not the desktop app; the shape is
// checked by parseLiveGame. Other errors reject.
export async function getLiveGame(): Promise<unknown | null> {
    if (!isTauri()) return null;
    return (await invoke<unknown>("get_live_game")) ?? null;
}
