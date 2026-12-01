import { VariantProps, cva } from "class-variance-authority";
import { JSX, splitProps } from "solid-js";
import { cn } from "../../utils/style";

export const buttonVariants = cva(
    "font-pro inline-flex items-center justify-center gap-1.5 font-medium rounded-md transition ease-in-out duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pg-ac disabled:pointer-events-none disabled:opacity-50",
    {
        variants: {
            variant: {
                primary: "bg-pg-ac text-pg-ac-ink hover:bg-pg-ac-hover",
                secondary:
                    "text-pg-tx border border-pg-ln2 bg-pg-s2 hover:bg-pg-s3",
                transparent: "text-pg-tx hover:bg-pg-s3",
                ghost: "text-pg-tx hover:bg-pg-s3",
            },
            size: {
                default: "px-3 py-1.5 text-[13px] leading-4",
            },
        },
        defaultVariants: {
            variant: "primary",
            size: "default",
        },
    },
);

type Props = JSX.HTMLAttributes<HTMLButtonElement> &
    VariantProps<typeof buttonVariants>;

export function Button(props: Props) {
    const [local, other] = splitProps(props, ["children", "variant", "size"]);

    return (
        <button {...other} class={cn(buttonVariants(local), props.class)}>
            {local.children}
        </button>
    );
}
