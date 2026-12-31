import assert from "node:assert/strict";
import {
  applyAction, ARMY_LIMIT, chooseComputerAction, defaultConfig, humansRemain, isComputerTurn, newGame, SeededRng, territoriesOwned,
  type Action, type GameConfig, type GameState, type Level, type PlayerId, type Rng,
} from "../src/engine/index.ts";
import { record, type Entry } from "../src/ui/log.ts";
import { describeEntry } from "../src/ui/status.ts";

/** Returns the given values in order, e.g. die - 1 for each die. */
export function scripted(...values: number[]): Rng {
  return {
    int(n) {
      const v = values.shift();
      assert.ok(v !== undefined && v < n, "unexpected random call");
      return v;
    },
  };
}
/** Dice in rolling order: attacker first. */
export const dice = (...faces: number[]) => scripted(...faces.map((f) => f - 1));

export const config = (extra: Partial<GameConfig> = {}): GameConfig => ({ ...defaultConfig(), ...extra });
export const threeComputers = (extra: Partial<GameConfig> = {}): GameConfig =>
  config({ players: ["A", "B", "C"].map((name) => ({ name, kind: "computer" })) as GameConfig["players"], ...extra });

export const rng = () => new SeededRng(42);
export const sel = (territory: number | null, amount: 1 | 5 | 10 = 1) => ({ type: "select", territory, amount }) as const;
export const attack = (from: number, to: number) => [{ type: "attackFrom", territory: from }, sel(to)] as const;

/** Player 0's turn in CHOOSE_ACTION. `owned` lists other players' territories; the rest are player 0's with 1 army. */
export function board(
  owned: { 1?: number[]; 2?: number[] },
  armies: Record<number, number> = {},
  cfg: GameConfig = config(),
): GameState {
  const s = newGame(cfg, new SeededRng(1));
  s.territories = s.territories.map((_, i) => ({
    owner: (owned[1]?.includes(i) ? 1 : owned[2]?.includes(i) ? 2 : 0) as PlayerId,
    armies: armies[i] ?? 1,
  }));
  for (const p of s.players) p.pool = 0;
  s.phase = "CHOOSE_ACTION";
  s.currentPlayer = 0;
  return s;
}

export function play(s: GameState, rng: Rng, ...actions: Action[]): GameState {
  for (const a of actions) {
    const next = applyAction(s, a, rng);
    assert.notEqual(next, s, `rejected ${JSON.stringify(a)} in ${s.phase}`);
    s = next;
  }
  return s;
}

/** Like play, with the log it leaves. */
export function logged(s: GameState, rng: Rng, ...actions: Action[]): { s: GameState; log: readonly Entry[]; lines: string[] } {
  let log: readonly Entry[] = [];
  for (const a of actions) {
    const next = play(s, rng, a);
    log = record(log, s, a, next);
    s = next;
  }
  return { s, log, lines: log.map((e) => describeEntry(s, e)) };
}

export function checkInvariants(s: GameState): void {
  const claiming = s.phase === "CLAIM";
  for (const t of s.territories) {
    if (!claiming) assert.ok(t.owner !== null && t.armies >= 1, "unowned or empty territory");
    if (s.config.limitArmiesPerTerritory) assert.ok(t.armies <= ARMY_LIMIT, "over the limit");
  }
  for (const p of s.players) assert.ok(p.pool >= 0 && p.cards.every((c) => c >= 0), "negative pool or cards");
  if (!claiming) assert.ok(territoriesOwned(s, s.currentPlayer) > 0, "eliminated player has the turn");
}

/** Plays computers until the game ends, pauses `maxPauses` times or needs a human. */
export function runComputers(s: GameState, rng: Rng, { maxPauses = 1, deadline = Infinity } = {}): GameState {
  let pauses = 0;
  while (s.phase !== "GAME_OVER" && Date.now() < deadline) {
    if (s.paused) {
      assert.ok(!humansRemain(s));
      if (++pauses >= maxPauses) return s;
      s = play(s, rng, { type: "keepWatching" });
    }
    if (!isComputerTurn(s)) return s;
    s = play(s, rng, chooseComputerAction(s, rng));
    checkInvariants(s);
  }
  return s;
}

/** Three computers with these levels. */
export const levelled = (levels: Level[], extra: Partial<GameConfig> = {}): GameConfig =>
  threeComputers({ players: levels.map((level) => ({ name: level, kind: "computer", level })) as GameConfig["players"], ...extra });

/** Wins of the first level against two of the second, taking each seat in turn. */
export function wins(level: Level, others: Level, games: number, extra: Partial<GameConfig> = {}): number {
  let won = 0;
  for (let seed = 0; seed < games; seed++) {
    const levels = [others, others, others];
    levels[seed % 3] = level;
    const rng = new SeededRng(seed);
    const end = runComputers(newGame(levelled(levels, extra), rng), rng);
    assert.equal(end.phase, "GAME_OVER");
    if (end.winner === seed % 3) won++;
  }
  return won;
}
