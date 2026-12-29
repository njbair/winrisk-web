// What happened in the game, as facts. status.ts puts them into words. See WINRISK-SPEC.md section 14.
import { setValue, type Action, type GameState, type PlayerId, type TerritoryId } from "../engine/index.ts";

export type Entry =
  /** Every player's turn counts, from 1 after setup, or from where the log began if that was later. */
  | { kind: "turn"; player: PlayerId; number: number }
  /** A traded card set. */
  | { kind: "trade"; armies: number }
  /** New armies placed, by territory. */
  | { kind: "place"; armies: Record<TerritoryId, number> }
  /** The start of an attack. Its rolls follow. */
  | { kind: "battle"; from: TerritoryId; to: TerritoryId }
  | RollEntry
  /** After a conquest, or at the end of a turn. */
  | { kind: "move"; from: TerritoryId; to: TerritoryId; armies: number };

export interface RollEntry {
  kind: "roll";
  to: TerritoryId;
  attacker: PlayerId;
  defender: PlayerId;
  /** The attacker's and the defender's, as rolled. Null in authentic mode, where they may not explain the
   *  losses (Q1), and after a repeated attack, where the last roll alone would not. */
  dice: [number[], number[]] | null;
  /** The attacker's and the defender's. */
  losses: [number, number];
  /** Rolled until resolved. */
  repeated: boolean;
  conquered: boolean;
  /** The defender lost their last territory. */
  eliminated: boolean;
}

/** Longer logs lose their oldest turns, so that saving stays quick. */
export const MAX_ENTRIES = 300;

const inTurn = (s: GameState) => s.phase !== "CLAIM" && s.phase !== "DEPLOY";

/** The log after an action that led from one state to the next. Setup is not recorded. */
export function record(log: readonly Entry[], before: GameState, action: Action, after: GameState): readonly Entry[] {
  if (!inTurn(after)) return log;
  const next = [...log];
  // A game saved before there was a log can go on in the middle of a turn.
  if (!next.length && inTurn(before)) next.push({ kind: "turn", player: before.currentPlayer, number: 1 });

  if (before.phase === "REINFORCE" && action.type === "select" || action.type === "undo") recordPlacement(next, before, after);
  if (after.lastRoll && after.lastRoll !== before.lastRoll) recordRoll(next, before, action, after);
  if (["ADVANCE", "MOVE_TARGET", "MOVE_MORE"].includes(before.phase) && action.type === "select" && action.territory !== null) {
    recordMove(next, before.from!, action.territory, after.territories[action.territory].armies - before.territories[action.territory].armies);
  }
  if (!inTurn(before)) next.push({ kind: "turn", player: after.currentPlayer, number: 1 });
  else if (after.currentPlayer !== before.currentPlayer) {
    next.push({ kind: "turn", player: after.currentPlayer, number: next.findLast((e) => e.kind === "turn")!.number + 1 });
  }
  for (let n = before.setsTraded + 1; n <= after.setsTraded; n++) {
    next.push({ kind: "trade", armies: setValue(n, after.config.lowerCardSetValues) });
  }
  return trim(next);
}

/** Numbers the turns of a log saved before they had numbers. */
export function numberTurns(log: readonly Entry[]): Entry[] {
  let number = 0;
  return log.map((e) => {
    if (e.kind !== "turn") return e;
    number = e.number ?? number + 1;
    return { ...e, number };
  });
}

/** The way a player took over the map: where their last conquests began, and then what they conquered, in order. */
export function campaign(log: readonly Entry[], player: PlayerId, most = 15): TerritoryId[] {
  const conquests: { from: TerritoryId; to: TerritoryId }[] = [];
  let from: TerritoryId | null = null;
  for (const e of log) {
    if (e.kind === "battle") from = e.from;
    if (e.kind === "roll" && e.conquered && e.attacker === player && from !== null) conquests.push({ from, to: e.to });
  }
  const last = conquests.slice(-most);
  return last.length ? [last[0]!.from, ...last.map(({ to }) => to)].filter((t, i, all) => t !== all[i - 1]) : [];
}

/** Clicks add up in one entry, and undone ones leave it again. */
function recordPlacement(log: Entry[], before: GameState, after: GameState): void {
  const last = log.at(-1);
  const armies = last?.kind === "place" ? { ...last.armies } : {};
  after.territories.forEach((t, i) => {
    const placed = (armies[i] ?? 0) + t.armies - before.territories[i].armies;
    if (placed) armies[i] = placed;
    else delete armies[i];
  });
  if (last?.kind === "place") log.pop();
  if (Object.keys(armies).length) log.push({ kind: "place", armies });
}

function recordRoll(log: Entry[], before: GameState, action: Action, after: GameState): void {
  const from = before.from!;
  const to = action.type === "select" ? action.territory! : before.to!;
  const battle = log.findLast((e) => e.kind !== "roll");
  if (battle?.kind !== "battle" || battle.from !== from || battle.to !== to) log.push({ kind: "battle", from, to });

  const { attacker, defender } = after.lastRoll!;
  const repeated = action.type === "attackUntilResolved";
  const loser = before.territories[to].owner!;
  const conquered = after.territories[to].owner !== loser;
  // Armies that moved into the conquered territory are not lost.
  const left = after.territories[from].armies + (conquered ? after.territories[to].armies : 0);
  log.push({
    kind: "roll", to, attacker: before.currentPlayer, defender: loser,
    dice: repeated || after.config.mode === "authentic" ? null : [attacker, defender],
    losses: [before.territories[from].armies - left, before.territories[to].armies - (conquered ? 0 : after.territories[to].armies)],
    repeated, conquered,
    eliminated: conquered && !after.territories.some((t) => t.owner === loser),
  });
}

function recordMove(log: Entry[], from: TerritoryId, to: TerritoryId, armies: number): void {
  if (armies <= 0) return;
  const last = log.at(-1);
  if (last?.kind === "move" && last.from === from && last.to === to) {
    log.pop();
    armies += last.armies;
  }
  log.push({ kind: "move", from, to, armies });
}

/** Drops whole turns, or the start of a very long one. The log always starts with a turn. */
function trim(log: Entry[]): Entry[] {
  const excess = log.length - MAX_ENTRIES;
  if (excess <= 0) return log;
  const turn = log.findIndex((e, i) => i >= excess && e.kind === "turn");
  return turn < 0 ? [log.findLast((e) => e.kind === "turn")!, ...log.slice(excess + 1)] : log.slice(turn);
}
