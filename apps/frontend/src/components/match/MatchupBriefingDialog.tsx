import { Show } from "solid-js";
import { useI18n } from "../../contexts/I18nContext";
import { useMatchupChat } from "../../contexts/MatchupChatContext";
import { useMedia } from "../../hooks/useMedia";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from "../common/Dialog";
import { Markdown } from "../common/Markdown";

export function MatchupBriefingDialog() {
    const { isDesktop } = useMedia();
    const { t } = useI18n();
    const { briefingPopup, dismissBriefingPopup } = useMatchupChat();

    return (
        <Show when={isDesktop}>
            <Dialog
                open={!!briefingPopup()}
                onOpenChange={(open) => {
                    if (!open) dismissBriefingPopup();
                }}
            >
                <DialogContent class="w-[calc(100%-2rem)] max-w-3xl border-pg-ln bg-pg-bg font-pro text-pg-tx">
                    <Show when={briefingPopup()}>
                        {(briefing) => (
                            <>
                                <DialogTitle class="pr-8 font-header text-2xl normal-case">
                                    {t("matchupChat.heading", {
                                        me: briefing().me,
                                        opponent: briefing().opponent,
                                    })}
                                </DialogTitle>
                                <Markdown
                                    text={briefing().text}
                                    class="text-sm leading-relaxed text-pg-tx"
                                />
                                <DialogDescription class="text-xs text-pg-mu">
                                    {t("matchupChat.disclaimer")}
                                </DialogDescription>
                            </>
                        )}
                    </Show>
                </DialogContent>
            </Dialog>
        </Show>
    );
}
