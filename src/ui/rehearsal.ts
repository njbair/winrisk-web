// For the development server only: a game that is one attack from being won, to try out how winning looks.
import { newGame, type GameConfig, type GameState, type PlayerId, type Rng } from "../engine/index.ts";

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
