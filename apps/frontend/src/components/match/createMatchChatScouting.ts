import { createMemo } from "solid-js";
import {
    inGameId,
    isInGamePhase,
    selectMatchup,
} from "@draftgap/core/src/scouting/match-view";
import type { ScoutedPlayer } from "@draftgap/core/src/scouting/scouting-snapshot";
import { displayNameByRole } from "@draftgap/core/src/models/Role";
import {
    MatchupChatInput,
    scoutedPlayersForChat,
} from "@draftgap/core/src/llm/matchup-chat";
import { useMedia } from "../../hooks/useMedia";
import { createMatchScouting } from "../../hooks/createMatchScouting";
import { useDataset } from "../../contexts/DatasetContext";
import { useUser } from "../../contexts/UserContext";
import { championName } from "../../utils/i18n";

export function createMatchChatScouting() {
    const { isDesktop } = useMedia();
    const { dataset } = useDataset();
    const { config } = useUser();
    const { status, current, failed } = createMatchScouting(
        () => isDesktop && !config.disableLeagueClientIntegration,
    );
    const activeGame = () => isInGamePhase(status()?.phase);
    const gameId = () => {
        const game = status();
        return game ? inGameId(game) : undefined;
    };
    const snapshot = () => {
        const value = current()?.snapshot;
        return value?.status === "available" ? value : undefined;
    };
    const lane = createMemo(() => selectMatchup(snapshot(), current()?.puuid));
    const championKeys = createMemo(
        () =>
            new Map(
                Object.keys(dataset()?.championData ?? {}).map((key) => [
                    Number(key),
                    key,
                ]),
            ),
    );
    const name = (key: string) =>
        championName(dataset()!.championData[key], config);
    function chatPick(player: ScoutedPlayer | undefined) {
        const key = championKeys().get(player?.championId ?? 0);
        return key && player?.role !== undefined
            ? { championKey: key, role: player.role }
            : undefined;
    }
    const myPick = () => chatPick(lane().me);
    const opponentPick = () => chatPick(lane().opponent);
    const chatRoster = createMemo(() => {
        const players = snapshot()?.players;
        const { me, opponent } = lane();
        if (!players || !me) return;
        const roster: NonNullable<MatchupChatInput["others"]> = {
            allies: [],
            enemies: [],
        };
        for (const player of players) {
            if (player === me || player === opponent) continue;
            const key = championKeys().get(player.championId ?? 0);
            if (!key) continue;
            const team =
                player.team === me.team ? roster.allies : roster.enemies;
            team.push({
                championName: name(key),
                role:
                    player.role === undefined
                        ? "unknown role"
                        : displayNameByRole[player.role],
            });
        }
        return roster;
    });
    const chatPlayers = createMemo<MatchupChatInput["players"]>(() => {
        const players = snapshot()?.players;
        const { me, opponent } = lane();
        if (!activeGame() || !players?.length || !me) return;
        const scoutedChampionName = (id?: number) => {
            const key = id === undefined ? undefined : championKeys().get(id);
            return key
                ? name(key)
                : id === undefined
                  ? "Unknown champion"
                  : `Champion ${id}`;
        };
        return scoutedPlayersForChat(
            players,
            me,
            opponent,
            scoutedChampionName,
            snapshot()?.queueId,
        );
    });
    return {
        status,
        current,
        failed,
        activeGame,
        gameId,
        snapshot,
        lane,
        championKeys,
        myPick,
        opponentPick,
        chatRoster,
        chatPlayers,
    };
}
