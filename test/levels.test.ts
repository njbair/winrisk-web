import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseComputerAction, newGame, SeededRng, type GameConfig, type Level } from "../src/engine/index.ts";
import { board, runComputers, threeComputers } from "./helpers.ts";

const at = (levels: Level[], extra: Partial<GameConfig> = {}): GameConfig =>
  threeComputers({ players: levels.map((level) => ({ name: level, kind: "computer", level })) as GameConfig["players"], ...extra });

/** Wins of the first level against two of the second, taking each seat in turn. */
function wins(level: Level, others: Level, games: number, extra: Partial<GameConfig> = {}): number {
  let won = 0;
  for (let seed = 0; seed < games; seed++) {
    const levels = [others, others, others];
    levels[seed % 3] = level;
    const rng = new SeededRng(seed);
    const end = runComputers(newGame(at(levels, extra), rng), rng);
    assert.equal(end.phase, "GAME_OVER");
    if (end.winner === seed % 3) won++;
  }
  return won;
}

// The seeds are fixed, so these results never vary between runs.
test("22: Easy loses to Normal", () => assert.ok(wins("easy", "normal", 90) < 20));
test("22: Easy-only games finish", () => void wins("easy", "easy", 30, { limitArmiesPerTerritory: true }));

test("22: authentic mode ignores the level", () => {
  const run = (level: Level) => {
    const rng = new SeededRng(4);
    const { config: _, ...end } = runComputers(newGame(at([level, level, level], { mode: "authentic", limitArmiesPerTerritory: true }), rng), rng);
    return end;
  };
  assert.deepEqual(run("hard"), run("normal"));
  assert.deepEqual(run("easy"), run("normal"));
});

test("22: Hard does not look at the types of other players' cards", () => {
  const s = board({ 1: [1, 2, 3, 4, 5], 2: [30, 31, 32, 41] }, { 0: 9, 6: 4 }, at(["hard", "normal", "normal"]));
  const choose = (cards: [number, number, number, number]) => {
    s.players[1].cards = cards;
    return chooseComputerAction(s, new SeededRng(1));
  };
  assert.deepEqual(choose([3, 0, 0, 0]), choose([0, 1, 1, 1]));
});
