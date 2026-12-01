/**
 * Situational item options during a game, from the enemy team's current items
 * as the official Live Client Data API reports them (the same items the
 * scoreboard shows). Read-only: it offers up to three options with the reason
 * for each and never decides or buys anything (Riot policy: highlight
 * decisions with several choices, never dictate them).
 */

import {
    DAMAGE_FOCUS_SHARE,
    SITUATIONAL_MIN_GAME_SHARE,
    type SituationalChoice,
} from "./situational-items";

export type LiveItemProfile = {
    name: string;
    armor: number;
    magicResist: number;
    physicalDamage: number;
    magicDamage: number;
    /** Life steal or omnivamp. */
    heals: boolean;
    armorPenetration: boolean;
    magicPenetration: boolean;
    /** Applies Grievous Wounds. */
    antiHeal: boolean;
};

export type LiveItemProfiles = Record<number, LiveItemProfile>;

export type LivePlayer = {
    /** Data Dragon champion id, e.g. "MonkeyKing". */
    championId: string;
    team: string;
    items: number[];
};

export type LiveGame = { self: LivePlayer; enemies: LivePlayer[] };

export type LiveSignal = {
    kind:
        "physicalDamage" | "magicDamage" | "healing" | "armor" | "magicResist";
    /** Damage or resistance from items; absent for healing. */
    amount?: number;
    /** Enemies behind the signal, largest contribution first. */
    championIds: string[];
};

export type LiveOption = { choice: SituationalChoice; signal: LiveSignal };

// Item damage of the whole enemy team before its type is a signal.
export const LIVE_DAMAGE_MIN = 100;
// Armor or magic resist from one enemy's items before penetration is offered.
export const LIVE_RESIST_MIN = 60;
export const LIVE_OPTIONS = 3;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const statOf = (stats: Record<string, unknown>, key: string) =>
    typeof stats[key] === "number" ? (stats[key] as number) : 0;

/** Data Dragon `item.json` (en_US) -> what each item gives. */
export function mapLiveItemProfiles(json: unknown): LiveItemProfiles {
    const result: LiveItemProfiles = {};
    const data = isRecord(json) && isRecord(json.data) ? json.data : {};
    for (const [key, entry] of Object.entries(data)) {
        if (!/^\d+$/.test(key) || !isRecord(entry)) continue;
        const tags = Array.isArray(entry.tags) ? entry.tags : [];
        const stats = isRecord(entry.stats) ? entry.stats : {};
        const description =
            typeof entry.description === "string" ? entry.description : "";
        result[Number(key)] = {
            name: typeof entry.name === "string" ? entry.name : key,
            armor: statOf(stats, "FlatArmorMod"),
            magicResist: statOf(stats, "FlatSpellBlockMod"),
            physicalDamage: statOf(stats, "FlatPhysicalDamageMod"),
            magicDamage: statOf(stats, "FlatMagicDamageMod"),
            heals: tags.includes("LifeSteal") || tags.includes("SpellVamp"),
            armorPenetration: tags.includes("ArmorPenetration"),
            magicPenetration: tags.includes("MagicPenetration"),
            antiHeal: description.includes("Grievous Wounds"),
        };
    }
    return result;
}

const RAW_CHAMPION_PREFIX = "game_character_displayname_";

function parsePlayer(
    entry: unknown,
): (LivePlayer & { names: string[] }) | undefined {
    if (!isRecord(entry)) return undefined;
    const raw = entry.rawChampionName;
    const team = entry.team;
    if (typeof raw !== "string" || typeof team !== "string") return undefined;
    const championId = raw.startsWith(RAW_CHAMPION_PREFIX)
        ? raw.slice(RAW_CHAMPION_PREFIX.length)
        : raw;
    if (!championId) return undefined;
    const items = (Array.isArray(entry.items) ? entry.items : [])
        .map((item) => (isRecord(item) ? item.itemID : undefined))
        .filter((id): id is number => typeof id === "number" && id > 0);
    const names = [
        entry.riotId,
        entry.summonerName,
        entry.riotIdGameName,
    ].filter((n): n is string => typeof n === "string" && n !== "");
    return { championId, team, items, names };
}

/**
 * `{ activePlayerName, players }` as returned by the desktop command (Live
 * Client `activeplayername` and `playerlist`) -> the player and the enemies.
 */
export function parseLiveGame(json: unknown): LiveGame | undefined {
    if (!isRecord(json) || !Array.isArray(json.players)) return undefined;
    const active = json.activePlayerName;
    if (typeof active !== "string" || !active) return undefined;
    const players = json.players
        .map(parsePlayer)
        .filter((p): p is NonNullable<typeof p> => p !== undefined);
    // An exact name wins, then the game name alone; either only when one
    // player has it (two players can share a game name with different tags).
    const only = (name: string) => {
        const matches = players.filter((p) => p.names.includes(name));
        return matches.length === 1 ? matches[0] : matches.length;
    };
    const exact = only(active);
    const byGameName = exact === 0 ? only(active.split("#")[0]) : exact;
    const self = typeof byGameName === "number" ? undefined : byGameName;
    if (!self) return undefined;
    const strip = ({ championId, team, items }: LivePlayer) => ({
        championId,
        team,
        items,
    });
    return {
        self: strip(self),
        enemies: players.filter((p) => p.team !== self.team).map(strip),
    };
}

/**
 * Whether a Data Dragon champion id is the Live Client champion. The game's
 * internal name can differ in letter case (e.g. "FiddleSticks").
 */
export function sameLiveChampion(
    dataDragonId: string | undefined,
    liveChampionId: string,
) {
    return (
        dataDragonId !== undefined &&
        dataDragonId.toLowerCase() === liveChampionId.toLowerCase()
    );
}

/** What the enemy team's items call for, in a fixed order. */
export function liveEnemySignals(
    game: LiveGame,
    profiles: LiveItemProfiles,
): LiveSignal[] {
    const totals = game.enemies.map((enemy) => {
        const sum = {
            championId: enemy.championId,
            armor: 0,
            magicResist: 0,
            physicalDamage: 0,
            magicDamage: 0,
            heals: false,
        };
        for (const id of enemy.items) {
            const item = profiles[id];
            if (!item) continue;
            sum.armor += item.armor;
            sum.magicResist += item.magicResist;
            sum.physicalDamage += item.physicalDamage;
            sum.magicDamage += item.magicDamage;
            sum.heals ||= item.heals;
        }
        return sum;
    });

    const contributors = (
        key: "physicalDamage" | "magicDamage" | "armor" | "magicResist",
        min: number,
    ) =>
        totals
            .filter((t) => t[key] >= min && t[key] > 0)
            .sort((a, b) => b[key] - a[key])
            .map((t) => t.championId);

    const signals: LiveSignal[] = [];
    const physical = totals.reduce((s, t) => s + t.physicalDamage, 0);
    const magic = totals.reduce((s, t) => s + t.magicDamage, 0);
    const damage = physical + magic;
    if (damage >= LIVE_DAMAGE_MIN) {
        if (physical / damage >= DAMAGE_FOCUS_SHARE) {
            signals.push({
                kind: "physicalDamage",
                amount: physical,
                championIds: contributors("physicalDamage", 0),
            });
        } else if (magic / damage >= DAMAGE_FOCUS_SHARE) {
            signals.push({
                kind: "magicDamage",
                amount: magic,
                championIds: contributors("magicDamage", 0),
            });
        }
    }

    const healers = totals.filter((t) => t.heals).map((t) => t.championId);
    if (healers.length) signals.push({ kind: "healing", championIds: healers });

    for (const kind of ["armor", "magicResist"] as const) {
        const ids = contributors(kind, LIVE_RESIST_MIN);
        if (!ids.length) continue;
        signals.push({
            kind,
            amount: Math.max(...totals.map((t) => t[kind])),
            championIds: ids,
        });
    }
    return signals;
}

const answers: Record<LiveSignal["kind"], (item: LiveItemProfile) => boolean> =
    {
        physicalDamage: (item) => item.armor > 0,
        magicDamage: (item) => item.magicResist > 0,
        healing: (item) => item.antiHeal,
        armor: (item) => item.armorPenetration,
        magicResist: (item) => item.magicPenetration,
    };

/**
 * Up to three options from the champion's own item rows (every buying order,
 * at least 1% of its games), taking the most built answer of each signal in
 * turn. Items the player already has and boots are never offered.
 */
export function liveSituationalOptions(
    signals: readonly LiveSignal[],
    statsByOrder: Record<string, { wins: number; games: number }>[] | undefined,
    championGames: number,
    profiles: LiveItemProfiles,
    skip: { owned: readonly number[]; boots: readonly number[] },
): LiveOption[] {
    if (!(championGames > 0) || !signals.length) return [];

    const skipped = new Set([...skip.owned, ...skip.boots]);
    const pooled = new Map<number, { wins: number; games: number }>();
    for (const order of statsByOrder ?? []) {
        for (const [key, stats] of Object.entries(order)) {
            const id = parseInt(key);
            if (Number.isNaN(id) || skipped.has(id) || !profiles[id]) continue;
            if (!(stats.games > 0)) continue;
            const sum = pooled.get(id) ?? { wins: 0, games: 0 };
            sum.wins += stats.wins;
            sum.games += stats.games;
            pooled.set(id, sum);
        }
    }
    const choices: SituationalChoice[] = [...pooled.entries()]
        .filter(
            ([, stats]) =>
                stats.games / championGames >= SITUATIONAL_MIN_GAME_SHARE,
        )
        .sort(([a, x], [b, y]) => y.games - x.games || a - b)
        .map(([value, stats]) => ({
            value,
            wins: stats.wins,
            games: stats.games,
            rawWinrate: stats.wins / stats.games,
        }));

    const queues = signals.map((signal) => ({
        signal,
        candidates: choices.filter((c) =>
            answers[signal.kind](profiles[c.value]),
        ),
    }));
    const taken = new Set<number>();
    const options: LiveOption[] = [];
    let progressed = true;
    while (options.length < LIVE_OPTIONS && progressed) {
        progressed = false;
        for (const queue of queues) {
            if (options.length >= LIVE_OPTIONS) break;
            const next = queue.candidates.find((c) => !taken.has(c.value));
            if (!next) continue;
            taken.add(next.value);
            options.push({ choice: next, signal: queue.signal });
            progressed = true;
        }
    }
    return options;
}

/**
 * The live options for the build champion, and whether the item profiles must
 * be downloaded again (a game is running but no profile is loaded).
 */
export function liveOptionsFor({
    liveJson,
    dataDragonChampionId,
    statsByOrder,
    championGames,
    profiles,
    boots,
}: {
    liveJson: unknown;
    dataDragonChampionId: string | undefined;
    statsByOrder: Record<string, { wins: number; games: number }>[] | undefined;
    championGames: number;
    profiles: LiveItemProfiles;
    boots: readonly number[];
}): { options: LiveOption[]; reloadProfiles: boolean } {
    const game = parseLiveGame(liveJson);
    if (!game) return { options: [], reloadProfiles: false };
    const reloadProfiles = Object.keys(profiles).length === 0;
    if (!sameLiveChampion(dataDragonChampionId, game.self.championId)) {
        return { options: [], reloadProfiles };
    }
    return {
        options: liveSituationalOptions(
            liveEnemySignals(game, profiles),
            statsByOrder,
            championGames,
            profiles,
            { owned: game.self.items, boots },
        ),
        reloadProfiles,
    };
}
