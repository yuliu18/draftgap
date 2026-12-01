import { For, JSX, mergeProps, splitProps } from "solid-js";
import { cn } from "../../utils/style";

export type ButtonGroupOption<T> = {
    label: JSX.Element;
    value: T;
};

interface Props<T> {
    options: readonly ButtonGroupOption<T>[];
    selected: T;
    onChange: (value: T) => void;
    size?: "sm" | "md";
}

export function ButtonGroup<T>(
    _props: Props<T> & Omit<JSX.HTMLAttributes<HTMLDivElement>, "onChange">,
) {
    const mergedProps = mergeProps({ size: "md" }, _props);
    const [props, externalProps] = splitProps(mergedProps, [
        "options",
        "selected",
        "onChange",
        "size",
    ]);
    return (
        <div
            {...externalProps}
            class={cn(
                "isolate inline-flex rounded-md border border-pg-ln2 bg-pg-s1 p-0.5 gap-0.5",
                externalProps.class,
            )}
        >
            <For each={props.options}>
                {(option) => (
                    <button
                        type="button"
                        class={cn(
                            "font-pro text-xs leading-4 relative inline-flex items-center rounded px-3 font-medium text-pg-mu hover:text-pg-tx hover:bg-pg-s3 focus-visible:outline-2 focus-visible:outline-pg-ac focus:z-10 py-1.5 transition-colors ease-in-out duration-150",
                            {
                                "bg-pg-s3 text-pg-tx":
                                    props.selected === option.value,
                                "py-1": props.size === "sm",
                            },
                        )}
                        onClick={() => props.onChange(option.value)}
                    >
                        {option.label}
                    </button>
                )}
            </For>
        </div>
    );
}
