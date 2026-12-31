import assert from "node:assert/strict";
import { test } from "node:test";
import { chooseComputerAction, newGame, SeededRng, type Level } from "../src/engine/index.ts";
import { board, levelled, runComputers, wins } from "./helpers.ts";

// The seeds are fixed, so these results never vary between runs.
test("22: Easy loses to Normal", () => assert.ok(wins("easy", "normal", 90) < 20));
test("22: Easy-only games finish", () => void wins("easy", "easy", 30, { limitArmiesPerTerritory: true }));

test("22: authentic mode ignores the level", () => {
  const run = (level: Level) => {
    const rng = new SeededRng(4);
    const { config: _, ...end } = runComputers(newGame(levelled([level, level, level], { mode: "authentic", limitArmiesPerTerritory: true }), rng), rng);
    return end;
  };
  assert.deepEqual(run("hard"), run("normal"));
  assert.deepEqual(run("easy"), run("normal"));
});

test("22: Hard does not look at the types of other players' cards", () => {
  const s = board({ 1: [1, 2, 3, 4, 5], 2: [30, 31, 32, 41] }, { 0: 9, 6: 4 }, levelled(["hard", "normal", "normal"]));
  const choose = (cards: [number, number, number, number]) => {
    s.players[1].cards = cards;
    return chooseComputerAction(s, new SeededRng(1));
  };
  assert.deepEqual(choose([3, 0, 0, 0]), choose([0, 1, 1, 1]));
});
