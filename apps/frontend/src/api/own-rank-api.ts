import { invoke, isTauri } from "@tauri-apps/api/core";
import { lolalyticsTier } from "@draftgap/core/src/builds/lolalytics-page";

type ClientRankTiers = { solo: string | null; flex: string | null };

export async function getOwnRankTiers() {
    if (!isTauri()) return undefined;
    try {
        const { solo, flex } = await invoke<ClientRankTiers>("get_own_rank");
        return {
            solo: solo === null ? undefined : lolalyticsTier(solo),
            flex: flex === null ? undefined : lolalyticsTier(flex),
        };
    } catch {
        return undefined;
    }
}
