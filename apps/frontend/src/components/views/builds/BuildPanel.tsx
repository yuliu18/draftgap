import { JSX } from "solid-js";
import { ProPanel, ProPanelHead } from "../../common/Pro";
import { useUser } from "../../../contexts/UserContext";
import { formatTrendValue } from "@draftgap/core/src/personal/trend-series";

/** Pro panel with a 12 px semibold heading and a padded body. */
export function BuildPanel(props: {
    title: JSX.Element;
    class?: string;
    children: JSX.Element;
}) {
    return (
        <ProPanel class={props.class}>
            <ProPanelHead title={props.title} />
            <div class="min-w-0 p-4">{props.children}</div>
        </ProPanel>
    );
}

/** Share of games (0..1) in the UI language: "12,3 %" (es) / "12.3%" (en). */
export function useShareFormat() {
    const { config } = useUser();
    return (share: number) =>
        formatTrendValue("winrate", share, config.language);
}
