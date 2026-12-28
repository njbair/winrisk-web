// Read-only questions about a game, shared by the rules, the AI and the UI.
import { CONTINENTS, TERRITORIES } from "./map.ts";
import type { GameState, PlayerId, TerritoryId } from "./types.ts";

export const ARMY_LIMIT = 12;
export const PLAYERS: readonly PlayerId[] = [0, 1, 2];

export function territoriesOwned(s: GameState, player: PlayerId): number {
  let n = 0;
  for (const t of s.territories) if (t.owner === player) n++;
  return n;
}

/** How many territories of the continent the player does not own. */
export function missing(s: GameState, player: PlayerId, continent: number): number {
  let n = CONTINENTS[continent].size;
  for (let t = 0; t < TERRITORIES.length; t++) {
    if (TERRITORIES[t].continent === continent && s.territories[t].owner === player) n--;
  }
  return n;
}

export function reinforcements(s: GameState, player: PlayerId): number {
  let armies = Math.max(3, Math.floor(territoriesOwned(s, player) / 3));
  CONTINENTS.forEach((c, i) => {
    if (missing(s, player, i) === 0) armies += c.bonus;
  });
  return armies;
}

export function isFull(s: GameState, t: TerritoryId): boolean {
  return s.config.limitArmiesPerTerritory && s.territories[t].armies >= ARMY_LIMIT;
}

/** True after a roll that left the attacker enough armies to repeat it. */
export function canAttackAgain(s: GameState): boolean {
  return s.phase === "BATTLE_RESULT" && s.territories[s.from!].armies > 1;
}

/** True while the last reinforcement can still be taken back. */
export function canUndo(s: GameState): boolean {
  return !s.paused && (s.phase === "REINFORCE" || s.phase === "CHOOSE_ACTION") && !!s.placements?.length;
}

/** False once every human has been eliminated, or if there never was one. */
export function humansRemain(s: GameState): boolean {
  return PLAYERS.some((p) =>
    s.config.players[p].kind === "human" &&
    (s.phase === "CLAIM" || territoriesOwned(s, p) > 0));
}

/** True when the UI should ask the AI for the next action. */
export function isComputerTurn(s: GameState): boolean {
  return s.phase !== "GAME_OVER" && !s.paused && s.config.players[s.currentPlayer].kind === "computer";
}
