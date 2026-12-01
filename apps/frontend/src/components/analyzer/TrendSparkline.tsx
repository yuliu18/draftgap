import { Show } from "solid-js";

type Props = {
    values: number[];
    /** Native tooltip, one line per block. */
    title: string;
};

const PAD = 8;

/**
 * Fixed-height line chart that fills its container. The line is drawn in a
 * stretched 0..100 box (non-scaling stroke); the last point is an HTML dot so
 * it stays round at any width.
 */
export function TrendSparkline(props: Props) {
    const y = (v: number) => {
        const min = Math.min(...props.values);
        const max = Math.max(...props.values);
        return max === min ? 50 : 100 - ((v - min) / (max - min)) * 100;
    };
    const x = (i: number) => (i / (props.values.length - 1)) * 100;
    const points = () =>
        props.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
    const last = () => props.values[props.values.length - 1];

    return (
        <div
            class="relative h-7 w-full min-w-0 text-pg-ac"
            style={{ padding: `${PAD / 2}px ${PAD}px` }}
        >
            <Show when={props.values.length > 0}>
                <div class="relative h-full w-full">
                    <Show when={props.values.length >= 2}>
                        <svg
                            class="absolute inset-0 h-full w-full overflow-visible"
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            role="img"
                        >
                            <title>{props.title}</title>
                            <polyline
                                points={points()}
                                fill="none"
                                stroke="currentColor"
                                stroke-width="1.5"
                                stroke-linejoin="round"
                                stroke-linecap="round"
                                vector-effect="non-scaling-stroke"
                            />
                        </svg>
                    </Show>
                    <span
                        class="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-pg-ac"
                        style={{
                            left: props.values.length >= 2 ? "100%" : "50%",
                            top: `${y(last())}%`,
                        }}
                        title={props.title}
                    />
                </div>
            </Show>
        </div>
    );
}
