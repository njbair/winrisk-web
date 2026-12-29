// For the development server only: a game that is one attack from being won, to try out how winning looks.
import { areAdjacent, newGame, TERRITORIES, type GameConfig, type GameState, type PlayerId, type Rng } from "../engine/index.ts";
import type { Entry } from "./log.ts";

declare global {
  /** Only the build defines this, in package.json. It then drops all that depends on its absence. */
  const PUBLISHED: true;
}

const BRAZIL = 11, ARGENTINA = 12;
/** The winning attack. */
export const LAST_ATTACK = { from: BRAZIL, to: ARGENTINA };

/** Who wins, from ?win, ?win=2 or ?win=3 in the address. Null if it does not say. */
export function rehearsedWinner(search: string): PlayerId | null {
  const value = new URLSearchParams(search).get("win");
  return value === null ? null : value === "2" ? 1 : value === "3" ? 2 : 0;
}

/** The winner holds all but Argentina, and is about to attack it from Brazil. */
export function nearlyWon(config: GameConfig, winner: PlayerId, rng: Rng): GameState {
  const s = structuredClone(newGame(config, rng));
  s.territories = s.territories.map((_, t) => ({ owner: winner, armies: t === BRAZIL ? 12 : 1 + t % 4 }));
  s.territories[ARGENTINA] = { owner: (winner + 1) % 3 as PlayerId, armies: 1 };
  for (const player of s.players) player.pool = 0;
  s.currentPlayer = winner;
  s.phase = "CHOOSE_ACTION";
  return s;
}

/** A made-up log in which the winner conquered their way from neighbour to neighbour, up to Brazil. */
export function conquests(s: GameState, winner: PlayerId, rng: Rng): Entry[] {
  let way = [BRAZIL];
  while (way.length < 14) {
    const next = TERRITORIES.map((_, t) => t).filter((t) => t !== ARGENTINA && !way.includes(t) && areAdjacent(s, way[0]!, t));
    // Starts over after a dead end.
    way = next.length ? [next[rng.int(next.length)]!, ...way] : [BRAZIL];
  }
  return [{ kind: "turn", player: winner, number: 1 }, ...way.slice(1).flatMap((to, i): Entry[] => [
    { kind: "battle", from: way[i]!, to },
    { kind: "roll", to, attacker: winner, defender: (winner + 1) % 3 as PlayerId, dice: null, losses: [0, 1], repeated: false, conquered: true, eliminated: false },
  ])];
}
