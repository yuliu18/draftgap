import { createMediaQuery } from "./createMediaQuery";
import { isTauri } from "@tauri-apps/api/core";

export function useMedia() {
    const isDesktop = isTauri();
    const isMac = isDesktop && /mac/i.test(navigator.userAgent);
    const isMobileLayout = createMediaQuery("(max-width: 1023px)");

    return {
        isDesktop,
        isMac,
        isMobileLayout,
    };
}
