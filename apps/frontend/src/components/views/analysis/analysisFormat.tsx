import { Show } from "solid-js";
import { Icon } from "solid-heroicons";
import { exclamationTriangle } from "solid-heroicons/solid-mini";
import {
    formatTrendNumber,
    formatTrendValue,
} from "@draftgap/core/src/personal/trend-series";
import { ratingToWinrate } from "@draftgap/core/src/rating/ratings";
import { useI18n } from "../../../contexts/I18nContext";
import { useUser } from "../../../contexts/UserContext";
import { cn } from "../../../utils/style";
import { tooltip } from "../../../directives/tooltip";
// eslint-disable-next-line
tooltip;

/** Points a value must be away from 50 % to be coloured. */
const COLOUR_THRESHOLD = 0.5;

/** Win rate in points (0..100) for a rating. */
export const ratingToPoints = (rating: number) => ratingToWinrate(rating) * 100;

/** Points above (positive) or below (negative) 50 % for a rating. */
export const ratingToDelta = (rating: number) => ratingToPoints(rating) - 50;

export const deltaClass = (delta: number) =>
    delta >= COLOUR_THRESHOLD
        ? "text-pg-pos"
        : delta <= -COLOUR_THRESHOLD
          ? "text-pg-neg"
          : undefined;

/** Number formatters bound to the UI language (decimal comma in Spanish). */
export function useAnalysisFormat() {
    const { config } = useUser();
    const language = () => config.language;

    return {
        /** "53,4 %" from a rating. */
        winrate: (rating: number) =>
            formatTrendValue("winrate", ratingToWinrate(rating), language()),
        /** "50,8" from a rating (the unit is explained in the panel note). */
        points: (rating: number) =>
            formatTrendNumber(ratingToPoints(rating), 1, language()),
        /** "+2,8" / "-0,6" from a delta in points. */
        delta: (delta: number) => {
            const text = formatTrendNumber(Math.abs(delta), 1, language());
            if (Number(text.replace(",", ".")) === 0) return text;
            return `${delta > 0 ? "+" : "-"}${text}`;
        },
        number: (value: number) => formatTrendNumber(value, 1, language()),
    };
}

/** Win rate of a rating, coloured by its distance from 50 %. */
export function WinrateText(props: {
    rating: number;
    games?: number;
    class?: string;
}) {
    const { t } = useI18n();
    const format = useAnalysisFormat();

    return (
        <span
            class={cn(
                "inline-flex items-center justify-end gap-1.5 tabular-nums",
                deltaClass(ratingToDelta(props.rating)),
                props.class,
            )}
        >
            <Show when={props.games !== undefined && props.games < 1000}>
                <span
                    // @ts-ignore
                    use:tooltip={{
                        content: t("rating.smallSample", {
                            games: Math.ceil(props.games!),
                        }),
                    }}
                >
                    <Icon
                        path={exclamationTriangle}
                        class="size-3.5 text-pg-warn"
                    />
                </span>
            </Show>
            {format.winrate(props.rating)}
        </span>
    );
}
