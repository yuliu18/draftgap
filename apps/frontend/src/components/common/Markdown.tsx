import { For, JSX, Match, Show, Switch, createMemo } from "solid-js";
import { Dynamic } from "solid-js/web";
import { Block, Inline, parseMarkdown } from "@draftgap/core/src/llm/markdown";
import { cn } from "../../utils/style";

// Every node becomes an element: model text never reaches the page as HTML.
function InlineNodes(props: { nodes: Inline[] }): JSX.Element {
    return (
        <For each={props.nodes}>
            {(node) => (
                <Switch>
                    <Match when={node.type === "text" && node}>
                        {(n) => n().text}
                    </Match>
                    <Match when={node.type === "code" && node}>
                        {(n) => (
                            <code class="rounded bg-pg-bg px-1 py-px font-mono text-[0.92em]">
                                {n().text}
                            </code>
                        )}
                    </Match>
                    <Match when={node.type === "strong" && node}>
                        {(n) => (
                            <strong class="font-semibold text-pg-tx">
                                <InlineNodes nodes={n().children} />
                            </strong>
                        )}
                    </Match>
                    <Match when={node.type === "em" && node}>
                        {(n) => (
                            <em>
                                <InlineNodes nodes={n().children} />
                            </em>
                        )}
                    </Match>
                    <Match when={node.type === "del" && node}>
                        {(n) => (
                            <del>
                                <InlineNodes nodes={n().children} />
                            </del>
                        )}
                    </Match>
                    {/* Links are shown, never followed: a click would navigate the app window. */}
                    <Match when={node.type === "link" && node}>
                        {(n) => (
                            <span
                                class="underline decoration-dotted"
                                title={n().url}
                            >
                                <InlineNodes nodes={n().children} />
                            </span>
                        )}
                    </Match>
                </Switch>
            )}
        </For>
    );
}

const HEADING_CLASS: Record<number, string> = {
    1: "text-[15px]",
    2: "text-sm",
    3: "text-[13px]",
};

function Blocks(props: { blocks: Block[] }): JSX.Element {
    return (
        <For each={props.blocks}>
            {(block) => (
                <Switch>
                    <Match when={block.type === "heading" && block}>
                        {(b) => (
                            <Dynamic
                                component={`h${Math.min(b().level + 2, 6)}`}
                                class={cn(
                                    "mt-1 font-semibold leading-snug text-pg-tx first:mt-0",
                                    HEADING_CLASS[b().level] ?? "text-xs",
                                )}
                            >
                                <InlineNodes nodes={b().children} />
                            </Dynamic>
                        )}
                    </Match>
                    <Match when={block.type === "paragraph" && block}>
                        {(b) => (
                            <p>
                                <For each={b().lines}>
                                    {(line, index) => (
                                        <>
                                            <Show when={index() > 0}>
                                                <br />
                                            </Show>
                                            <InlineNodes nodes={line} />
                                        </>
                                    )}
                                </For>
                            </p>
                        )}
                    </Match>
                    <Match when={block.type === "list" && block}>
                        {(b) => (
                            <Dynamic
                                component={b().ordered ? "ol" : "ul"}
                                start={b().ordered ? b().start : undefined}
                                class={cn(
                                    "flex flex-col gap-1 pl-5",
                                    b().ordered ? "list-decimal" : "list-disc",
                                )}
                            >
                                <For each={b().items}>
                                    {(item) => (
                                        <li class="pl-0.5 marker:text-pg-dim [&>*+*]:mt-1">
                                            <Blocks blocks={item} />
                                        </li>
                                    )}
                                </For>
                            </Dynamic>
                        )}
                    </Match>
                    <Match when={block.type === "code" && block}>
                        {(b) => (
                            <pre class="overflow-x-auto rounded border border-pg-ln bg-pg-bg p-2 font-mono text-[11px] leading-4">
                                <code>{b().text}</code>
                            </pre>
                        )}
                    </Match>
                    <Match when={block.type === "quote" && block}>
                        {(b) => (
                            <blockquote class="flex flex-col gap-2 border-l-2 border-pg-ln2 pl-3 text-pg-mu">
                                <Blocks blocks={b().children} />
                            </blockquote>
                        )}
                    </Match>
                    <Match when={block.type === "table" && block}>
                        {(b) => (
                            <div class="overflow-x-auto">
                                <table class="w-full border-collapse text-left">
                                    <thead>
                                        <tr>
                                            <For each={b().header}>
                                                {(cell) => (
                                                    <th class="border-b border-pg-ln2 px-2 py-1 font-semibold text-pg-mu">
                                                        <InlineNodes
                                                            nodes={cell}
                                                        />
                                                    </th>
                                                )}
                                            </For>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <For each={b().rows}>
                                            {(row) => (
                                                <tr>
                                                    <For each={row}>
                                                        {(cell) => (
                                                            <td class="border-b border-pg-ln px-2 py-1 align-top">
                                                                <InlineNodes
                                                                    nodes={cell}
                                                                />
                                                            </td>
                                                        )}
                                                    </For>
                                                </tr>
                                            )}
                                        </For>
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </Match>
                    <Match when={block.type === "rule"}>
                        <hr class="border-pg-ln" />
                    </Match>
                </Switch>
            )}
        </For>
    );
}

export function Markdown(props: { text: string; class?: string }) {
    const blocks = createMemo(() => parseMarkdown(props.text));
    return (
        <div class={cn("flex min-w-0 flex-col gap-2 break-words", props.class)}>
            <Blocks blocks={blocks()} />
        </div>
    );
}
