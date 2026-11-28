import { Role } from "../models/Role";

type Pick = { championKey?: string; role?: Role };
type Slot = { championKey: string; role: Role };

function roleFor(pick: Pick, allyComp: ReadonlyMap<Role, string>) {
    return (
        pick.role ??
        [...allyComp].find(([, key]) => key === pick.championKey)?.[0]
    );
}

export function selectAllyMatchupPick(
    allies: readonly Pick[],
    ownIndex: number | undefined,
    selectedIndex: number | undefined,
    allyComp: ReadonlyMap<Role, string>,
    lockedEnemyComp: ReadonlyMap<Role, string>,
) {
    const selected =
        selectedIndex === undefined ? undefined : allies[selectedIndex];
    if (ownIndex !== undefined) {
        const own = allies[ownIndex];
        return own?.championKey !== undefined ? own : selected;
    }
    if (
        selected?.championKey !== undefined &&
        roleFor(selected, allyComp) !== undefined
    ) {
        return selected;
    }

    const locked = allies.filter((pick) => pick.championKey !== undefined);
    return (
        locked.find((pick) => {
            const role = roleFor(pick, allyComp);
            return role !== undefined && lockedEnemyComp.has(role);
        }) ?? locked[0]
    );
}

export function resolveMatchupSlots(
    allies: readonly Pick[],
    ownIndex: number | undefined,
    selectedIndex: number | undefined,
    allyComp: ReadonlyMap<Role, string>,
    lockedEnemyComp: ReadonlyMap<Role, string>,
): { me?: Slot; opponent?: Slot } {
    const pick = selectAllyMatchupPick(
        allies,
        ownIndex,
        selectedIndex,
        allyComp,
        lockedEnemyComp,
    );
    if (pick?.championKey === undefined) {
        return { me: undefined, opponent: undefined };
    }

    const { championKey } = pick;
    const role = roleFor(pick, allyComp);
    if (role === undefined) return { me: undefined, opponent: undefined };

    const enemy = lockedEnemyComp.get(role);
    return {
        me: { championKey, role },
        opponent:
            enemy === undefined ? undefined : { championKey: enemy, role },
    };
}
