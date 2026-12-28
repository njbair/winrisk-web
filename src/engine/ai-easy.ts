// The Easy computer player. See WINRISK-SPEC.md section 9.3.
import { territoriesOf } from "./map.ts";
import { isFull } from "./queries.ts";
import { pick, type Rng } from "./rng.ts";
import type { Action, GameState, TerritoryId } from "./types.ts";

/** How often Easy looks for another attack instead of ending its turn. */
const KEEP_ATTACKING = 0.96;

export function chooseEasyAction(s: GameState, rng: Rng): Action {
  const select = (territory: TerritoryId | null): Action => ({ type: "select", territory });
  const own = (test: (t: TerritoryId) => boolean) =>
    s.territories.flatMap((x, t) => (x.owner === s.currentPlayer && test(t) ? [t] : []));
  const enemies = (t: TerritoryId) => territoriesOf(s)[t].adjacent.filter((x) => s.territories[x].owner !== s.currentPlayer);

  switch (s.phase) {
    case "CLAIM":
      return select(pick(s.territories.flatMap((x, t) => (x.owner === null ? [t] : [])), rng));
    case "DEPLOY":
    case "REINFORCE": {
      const open = own((t) => !isFull(s, t));
      const border = open.filter((t) => enemies(t).length > 0);
      return select(pick(border.length ? border : open, rng));
    }
    case "CHOOSE_ACTION": {
      // Any fight against an equal or smaller army looks good to Easy.
      const ready = own((t) => s.territories[t].armies >= 2 && targets(t).length > 0);
      if (ready.length && rng.int(100) < KEEP_ATTACKING * 100) return { type: "attackFrom", territory: pick(ready, rng) };
      const idle = own((t) => s.territories[t].armies >= 2 && enemies(t).length === 0 && friends(t).length > 0);
      return idle.length ? { type: "moveFrom", territory: pick(idle, rng) } : { type: "pass" };
    }
    case "ATTACK_TARGET":
      return select(pick(targets(s.from!), rng));
    case "BATTLE_RESULT":
      return { type: "acknowledge" };
    case "MOVE_TARGET": {
      // Towards the enemy if one is that close, otherwise anywhere.
      const near = friends(s.from!).filter((t) => enemies(t).length > 0);
      return select(pick(near.length ? near : friends(s.from!), rng));
    }
    case "MOVE_MORE":
      return select(s.to);
    case "ADVANCE": {
      // Everything if nothing is left to guard, otherwise half.
      const [from, to] = [s.territories[s.from!].armies, s.territories[s.to!].armies];
      return select(enemies(s.from!).length === 0 || from > to ? s.to : null);
    }
    case "GAME_OVER":
      throw new Error("The game is over");
  }

  function friends(t: TerritoryId): TerritoryId[] {
    return territoriesOf(s)[t].adjacent.filter((x) => s.territories[x].owner === s.currentPlayer && !isFull(s, x));
  }

  function targets(from: TerritoryId): TerritoryId[] {
    return enemies(from).filter((t) => s.territories[t].armies <= s.territories[from].armies);
  }
}
