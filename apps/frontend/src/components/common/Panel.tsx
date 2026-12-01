import { Component, ComponentProps, JSX, splitProps } from "solid-js";
import { cn } from "../../utils/style";

type Props = {
    children: JSX.Element;
};

export const Panel: Component<Props & ComponentProps<"div">> = (props) => {
    const [local, other] = splitProps(props, ["children", "class"]);
    return (
        <div
            {...other}
            class={cn(
                "rounded-lg border border-pg-ln bg-pg-s1 p-4 font-pro text-pg-tx",
                local.class,
            )}
        >
            {local.children}
        </div>
    );
};

export const PanelHeader: Component<Props> = (props) => {
    return (
        <h2 class="mb-3 font-pro text-xs font-semibold leading-none text-pg-mu">
            {props.children}
        </h2>
    );
};
