import { Show } from "solid-js";
import { Role } from "@draftgap/core/src/models/Role";
import { useDataset } from "../../../contexts/DatasetContext";
import { useI18n } from "../../../contexts/I18nContext";
import { useUser } from "../../../contexts/UserContext";
import { championName } from "../../../utils/i18n";
import { ChampionIcon } from "../../icons/ChampionIcon";

/** Champion icon, name and (optionally) role in one line. */
export function ProChampion(props: { championKey: string; role?: Role }) {
    const { dataset } = useDataset();
    const { config } = useUser();
    const { roleName } = useI18n();

    return (
        <span class="flex min-w-0 items-center gap-2">
            <ChampionIcon
                championKey={props.championKey}
                size={22}
                class="shrink-0 rounded-[4px]"
            />
            <span class="truncate">
                {championName(
                    dataset()!.championData[props.championKey],
                    config,
                )}
            </span>
            <Show when={props.role !== undefined}>
                <span class="text-xs text-pg-mu">{roleName(props.role!)}</span>
            </Show>
        </span>
    );
}
