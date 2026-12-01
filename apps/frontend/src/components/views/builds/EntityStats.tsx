import { For, JSX, Match, Switch, createSignal } from "solid-js";
import { useI18n } from "../../../contexts/I18nContext";

type Props<T> = {
    data: T[];
    getGames: (item: T) => number;
    getRating: (item: T) => number;
    children: (data: readonly [T, number, number]) => JSX.Element;
};

export const useEntityStats = <T,>(props: Props<T>) => {
    const [currentSort, setCurrentSort] = createSignal<
        | "rating-asc"
        | "rating-desc"
        | "pickrate-asc"
        | "pickrate-desc"
        | undefined
    >(undefined);

    const data = () => {
        switch (currentSort()) {
            case "rating-asc":
                return props.data.sort(
                    // eslint-disable-next-line solid/reactivity
                    (a, b) => props.getRating(a) - props.getRating(b),
                );
            case "rating-desc":
            default:
                return props.data.sort(
                    // eslint-disable-next-line solid/reactivity
                    (a, b) => props.getRating(b) - props.getRating(a),
                );
            case "pickrate-asc":
                return props.data.sort(
                    // eslint-disable-next-line solid/reactivity
                    (a, b) => props.getGames(a) - props.getGames(b),
                );
            case "pickrate-desc":
                return props.data.sort(
                    // eslint-disable-next-line solid/reactivity
                    (a, b) => props.getGames(b) - props.getGames(a),
                );
        }
    };

    const onSortClick = (sort: "rating" | "pickrate") => {
        if (currentSort() === `${sort}-asc`) {
            setCurrentSort(undefined);
            return;
        } else if (currentSort() === `${sort}-desc`) {
            setCurrentSort(`${sort}-asc`);
            return;
        }

        setCurrentSort(`${sort}-desc`);
    };

    return {
        currentSort,
        onSortClick,
        data,
    };
};

export const HorizontalEntityStats = <T,>(props: Props<T>) => {
    const { currentSort, onSortClick, data } = useEntityStats(props);
    const { t } = useI18n();

    return (
        <div class="flex h-full items-end gap-4">
            <div class="flex shrink-0 flex-col text-[11px] text-pg-dim">
                <button
                    onClick={() => onSortClick("rating")}
                    class="text-left hover:text-pg-tx"
                >
                    {t("build.winrate")}
                    <Switch fallback={<span class="opacity-0"> ◀</span>}>
                        <Match when={currentSort() === "rating-asc"}> ◀</Match>
                        <Match when={currentSort() === "rating-desc"}> ▶</Match>
                    </Switch>
                </button>
                <button
                    onClick={() => onSortClick("pickrate")}
                    class="text-left hover:text-pg-tx"
                >
                    {t("build.pickrate")}
                    <Switch fallback={<span class="opacity-0"> ◀</span>}>
                        <Match when={currentSort() === "pickrate-asc"}>
                            {" "}
                            ◀
                        </Match>
                        <Match when={currentSort() === "pickrate-desc"}>
                            {" "}
                            ▶
                        </Match>
                    </Switch>
                </button>
            </div>
            <div class="flex w-full gap-4 overflow-x-auto">
                <For
                    each={data().map(
                        (d) =>
                            [d, props.getGames(d), props.getRating(d)] as const,
                    )}
                >
                    {props.children}
                </For>
            </div>
        </div>
    );
};

export const VerticalEntityStats = <T,>(props: Props<T>) => {
    const { currentSort, onSortClick, data } = useEntityStats(props);
    const { t } = useI18n();

    return (
        <table class="border-collapse text-[13px] tabular-nums [&_tbody_tr]:cursor-pointer [&_tbody_tr]:border-t [&_tbody_tr]:border-pg-ln [&_tbody_tr:hover]:bg-pg-s2">
            <thead class="text-[11px] font-medium text-pg-dim">
                <tr>
                    <th />
                    <th class="pb-2 pr-3 text-left font-medium">
                        <button
                            onClick={() => onSortClick("rating")}
                            class="text-left hover:text-pg-tx"
                        >
                            <Switch
                                fallback={<span class="opacity-0"> ▲</span>}
                            >
                                <Match when={currentSort() === "rating-asc"}>
                                    {" "}
                                    ▲
                                </Match>
                                <Match when={currentSort() === "rating-desc"}>
                                    {" "}
                                    ▼
                                </Match>
                            </Switch>
                            {t("build.winrate")}
                        </button>
                    </th>
                    <th class="pb-2 text-left font-medium">
                        <button
                            onClick={() => onSortClick("pickrate")}
                            class="text-left hover:text-pg-tx"
                        >
                            <Switch
                                fallback={<span class="opacity-0"> ▲</span>}
                            >
                                <Match when={currentSort() === "pickrate-asc"}>
                                    {" "}
                                    ▲
                                </Match>
                                <Match when={currentSort() === "pickrate-desc"}>
                                    {" "}
                                    ▼
                                </Match>
                            </Switch>
                            {t("build.pickrate")}
                        </button>
                    </th>
                </tr>
            </thead>
            <tbody>
                <For
                    each={data().map(
                        (d) =>
                            [d, props.getGames(d), props.getRating(d)] as const,
                    )}
                >
                    {props.children}
                </For>
            </tbody>
        </table>
    );
};
