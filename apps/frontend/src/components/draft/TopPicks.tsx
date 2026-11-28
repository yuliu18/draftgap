import { For, JSX, Show } from "solid-js";
import { Suggestion } from "@draftgap/core/src/draft/suggestions";
import { useDataset } from "../../contexts/DatasetContext";
import { useI18n } from "../../contexts/I18nContext";
import { useUser } from "../../contexts/UserContext";
import { championName } from "../../utils/i18n";
import { ChampionIcon } from "../icons/ChampionIcon";
import { LaneScoreBadge } from "./LaneScoreBadge";

type Props = {
    picks: readonly { suggestion: Suggestion; score: number | undefined }[];
    winrate: (suggestion: Suggestion) => string;
    onPick: (suggestion: Suggestion, keyboard: boolean) => void;
    actions: (suggestion: Suggestion) => JSX.Element;
};

export function TopPicks(props: Props) {
    const { t, roleName } = useI18n();
    const { dataset } = useDataset();
    const { config } = useUser();

    return (
        <Show when={props.picks.length > 0}>
            <section
                aria-labelledby="top-picks-title"
                class="@container min-w-0 shrink-0 border-b border-pg-ln px-2 pt-1 pb-2"
            >
                <h3
                    id="top-picks-title"
                    class="mb-1 text-xs font-semibold text-pg-mu"
                >
                    {t("pro.topPicks.title")}
                </h3>
                <ul class="grid grid-cols-2 gap-1.5 @min-[480px]:grid-cols-4">
                    <For each={props.picks}>
                        {({ suggestion, score }) => {
                            const name = () =>
                                championName(
                                    dataset()!.championData[
                                        suggestion.championKey
                                    ],
                                    config,
                                );
                            const role = () => roleName(suggestion.role);
                            return (
                                <li class="relative grid min-h-24 min-w-0 grid-rows-[auto_1fr_auto] gap-0.5 rounded-md border border-pg-ln2 bg-pg-s2 px-1.5 py-1 text-pg-tx">
                                    <button
                                        type="button"
                                        aria-label={`${name()} · ${role()}`}
                                        class="absolute inset-0 cursor-pointer rounded-md hover:bg-pg-s3 focus-visible:outline-2 focus-visible:outline-pg-ac"
                                        onClick={(e) =>
                                            props.onPick(
                                                suggestion,
                                                e.detail === 0,
                                            )
                                        }
                                    />
                                    <div class="pointer-events-none relative flex min-w-0 items-center gap-1.5">
                                        <ChampionIcon
                                            aria-hidden="true"
                                            championKey={suggestion.championKey}
                                            size={24}
                                            class="shrink-0"
                                        />
                                        <div class="min-w-0 leading-none">
                                            <div class="truncate text-xs font-semibold">
                                                {name()}
                                            </div>
                                            <div class="mt-0.5 truncate text-[10px] text-pg-dim">
                                                {role()}
                                            </div>
                                        </div>
                                    </div>
                                    <div class="pointer-events-none relative flex min-w-0 items-center justify-between gap-1">
                                        <LaneScoreBadge
                                            score={score}
                                            fallback={
                                                <span class="text-[10px] leading-none text-pg-mu">
                                                    {t(
                                                        "pro.topPicks.noLaneOpponent",
                                                    )}
                                                </span>
                                            }
                                        />
                                        <span class="shrink-0 text-right text-xs leading-none font-semibold tabular-nums">
                                            <span class="block text-[10px] text-pg-dim">
                                                {t("pro.col.wr")}
                                            </span>
                                            {props.winrate(suggestion)}
                                        </span>
                                    </div>
                                    <div class="pointer-events-none relative flex items-center justify-end gap-1 [&_button]:pointer-events-auto">
                                        {props.actions(suggestion)}
                                    </div>
                                </li>
                            );
                        }}
                    </For>
                </ul>
            </section>
        </Show>
    );
}
