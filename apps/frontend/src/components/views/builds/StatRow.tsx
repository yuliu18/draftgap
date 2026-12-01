import { For, JSX } from "solid-js";
import { cn } from "../../../utils/style";
import { tooltip } from "../../../directives/tooltip";
// eslint-disable-next-line
tooltip;

export type Stat = {
    label: string;
    value: JSX.Element;
    tip: JSX.Element;
    href?: string;
};

/** Compact Pro stat row: a muted label over a tabular value, 1px dividers. */
export function StatRow(props: { stats: Stat[]; class?: string }) {
    return (
        <div
            class={cn(
                "grid divide-x divide-pg-ln overflow-hidden rounded-lg border border-pg-ln bg-pg-s1",
                props.class,
            )}
            style={{
                "grid-template-columns": `repeat(${props.stats.length}, minmax(0, 1fr))`,
            }}
        >
            <For each={props.stats}>
                {(stat) => (
                    <a
                        href={stat.href}
                        class="flex min-w-0 flex-col gap-0.5 px-4 py-2 text-left"
                        // @ts-ignore
                        use:tooltip={{ content: stat.tip }}
                    >
                        <span class="truncate text-[11px] text-pg-mu">
                            {stat.label}
                        </span>
                        <span class="text-base font-semibold leading-5 tabular-nums text-pg-tx">
                            {stat.value}
                        </span>
                    </a>
                )}
            </For>
        </div>
    );
}
