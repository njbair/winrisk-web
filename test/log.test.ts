import assert from "node:assert/strict";
import { test } from "node:test";
import type { PlayerId } from "../src/engine/index.ts";
import { campaign, type Entry } from "../src/ui/log.ts";

const attack = (attacker: PlayerId, from: number, to: number, conquered = true): Entry[] => [
  { kind: "battle", from, to },
  { kind: "roll", to, attacker, defender: 2, dice: null, losses: [0, 1], repeated: false, conquered, eliminated: false },
];

test("the campaign has the player's own conquests, in order", () => {
  const log = [...attack(0, 1, 2), ...attack(1, 7, 8), ...attack(0, 2, 3, false), ...attack(0, 2, 4), ...attack(0, 4, 5)];
  assert.deepEqual(campaign(log, 0), [1, 2, 4, 5]);
  assert.deepEqual(campaign(log, 1), [7, 8]);
  assert.deepEqual(campaign(log, 2), []);
});

test("the campaign keeps only the last conquests", () => {
  const log = [...attack(0, 1, 2), ...attack(0, 2, 3), ...attack(0, 9, 10), ...attack(0, 10, 11)];
  assert.deepEqual(campaign(log, 0, 2), [9, 10, 11]);
});
