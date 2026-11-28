import { invoke } from "@tauri-apps/api/core";
import type {
    MessageKey,
    MessageParams,
} from "@draftgap/core/src/i18n/messages";
import { createSignal } from "solid-js";
import toast from "solid-toast";
import { createErrorToast } from "../utils/toast";

const [hoverPending, setHoverPending] = createSignal(false);
export { hoverPending };

// S43: this fixed command only hovers. Call from an explicit button click.
export async function hoverChampion(
    championKey: string,
    champion: string,
    kind: "pick" | "ban",
    t: (key: MessageKey, params?: MessageParams) => string,
) {
    if (hoverPending()) return;
    setHoverPending(true);
    try {
        await invoke("hover_champion", {
            championId: Number(championKey),
            kind,
        });
        toast.success(t("draft.hover.success", { champion }));
    } catch (error) {
        const code = typeof error === "string" ? error.split(":")[0] : "";
        const messages: Record<string, MessageKey> = {
            not_your_turn:
                kind === "pick" ? "draft.hover.notPick" : "draft.hover.notBan",
            champion_unavailable: "draft.hover.unavailable",
            client_not_running: "draft.hover.clientClosed",
            champ_select_unavailable: "draft.hover.noSession",
        };
        createErrorToast(
            t,
            t(
                Object.hasOwn(messages, code)
                    ? messages[code]
                    : "draft.hover.failed",
            ),
        );
    } finally {
        setHoverPending(false);
    }
}
