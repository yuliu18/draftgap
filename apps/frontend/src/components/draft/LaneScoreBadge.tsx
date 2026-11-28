import { JSX, Show } from "solid-js";
import { laneScoreVerdict } from "@draftgap/core/src/draft/lane-score";
import { useI18n } from "../../contexts/I18nContext";
import { formatNumber } from "../../utils/format";

type Props = {
    score: number | undefined;
    fallback?: JSX.Element;
};

export function LaneScoreBadge(props: Props) {
    const { t, localeTag } = useI18n();
    return (
        <Show
            when={laneScoreVerdict(props.score)}
            fallback={props.fallback ?? <span class="text-pg-dim">—</span>}
        >
            {(v) => (
                <span
                    class="inline-flex w-[46px] flex-col items-center gap-0.5 rounded-md border py-1 leading-none"
                    classList={{
                        "border-pg-pos/40 bg-pg-pos/10 text-pg-pos":
                            v() === "win",
                        "border-pg-ln2 bg-pg-s2 text-pg-mu": v() === "even",
                        "border-pg-neg/40 bg-pg-neg/10 text-pg-neg":
                            v() === "lose",
                    }}
                >
                    <span class="text-[14px] font-bold tabular-nums">
                        {formatNumber(props.score!, 1, localeTag())}
                    </span>
                    <span class="text-[9px] font-semibold uppercase tracking-wide">
                        {t(`pro.laneScore.${v()}`)}
                    </span>
                </span>
            )}
        </Show>
    );
}
