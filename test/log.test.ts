import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseComputerAction, newGame, SeededRng, TERRITORIES, type Action, type GameState, type PlayerId,
} from "../src/engine/index.ts";
import { campaign, MAX_ENTRIES, numberTurns, record, type Entry } from "../src/ui/log.ts";
import { describeEntry } from "../src/ui/status.ts";
import { attack, board, dice, logged, play, rng, threeComputers } from "./helpers.ts";

test("25: the log adds up clicks, takes back undone ones and names each battle once", () => {
  const s = board({ 1: [1], 2: [40] }, { 0: 9, 1: 3 });
  s.phase = "REINFORCE";
  s.players[0].pool = 7;
  const names = TERRITORIES.map((t) => t.name);
  const place = (territory: number, amount: 1 | 5 = 1): Action => ({ type: "select", territory, amount });
  const { lines } = logged(s, dice(6, 6, 1, 5, 5, 1, 1, 1, 6, 6, 6, 1, 1),
    place(0, 5), place(5), place(5), { type: "undo" }, place(6),
    ...attack(0, 1), { type: "acknowledge" }, ...attack(0, 1));
  assert.deepEqual(lines, [
    "Turn 1: Player1",
    `Placed 7 armies: ${names[0]} 5, ${names[5]} 1, ${names[6]} 1.`,
    `${names[0]} attacks ${names[1]}.`,
    "Defender loses 2 armies.",
    "Attacker loses 1 army.",
  ]);
  assert.deepEqual(logged(s, dice(), place(0), { type: "undo" }).lines, ["Turn 1: Player1"]);
});

test("25: the log has moves, trades and new turns", () => {
  const s = board({ 1: [1], 2: [40] }, { 0: 9 });
  s.players[2].cards = [3, 0, 0, 0];
  s.players[1].cards = [0, 0, 0, 0];
  const names = TERRITORIES.map((t) => t.name);
  const send = (territory: number | null, amount: 1 | 5 = 1): Action => ({ type: "select", territory, amount });
  const { lines } = logged(s, dice(6, 6, 6, 1, 1), ...attack(0, 1), send(1), send(1), send(null));
  assert.deepEqual(lines, [
    "Turn 1: Player1", `${names[0]} attacks ${names[1]}.`, `${names[1]} was conquered. Player2 is out of the game.`,
    `Moved 2 armies from ${names[0]} to ${names[1]}.`,
  ]);
  const next = logged(s, dice(6, 6, 6, 1, 1), ...attack(0, 1), send(null));
  const passed = play(next.s, rng(), { type: "pass" });
  assert.deepEqual(record(next.log, next.s, { type: "pass" }, passed).slice(next.log.length), [
    { kind: "turn", player: 2, number: 2 }, { kind: "trade", armies: 4 },
  ]);
});

test("25: turns are numbered from the end of setup, also after old ones are dropped", () => {
  const random = new SeededRng(4);
  let s = newGame(threeComputers({ mode: "authentic" }), random); // these games last longer
  let log: readonly Entry[] = [];
  let turns = 0;
  while (turns < 100) {
    const action = chooseComputerAction(s, random);
    const next = play(s, random, action);
    const nextLog = record(log, s, action, next);
    if (next.phase !== "CLAIM" && next.phase !== "DEPLOY" && (s.phase === "DEPLOY" || next.currentPlayer !== s.currentPlayer)) {
      const last = nextLog.findLast((e) => e.kind === "turn")!;
      assert.deepEqual(last, { kind: "turn", player: next.currentPlayer, number: ++turns });
      assert.equal(describeEntry(next, last), `Turn ${turns}: ${"ABC"[next.currentPlayer]}`);
    }
    [s, log] = [next, nextLog];
  }
  assert.ok((log[0] as { number: number }).number > 1, "nothing was dropped");

  // Logs saved without numbers get them, and later ones follow on.
  const old = [{ kind: "turn", player: 0 }, { kind: "trade", armies: 4 }, { kind: "turn", player: 1 }] as Entry[];
  assert.deepEqual(numberTurns(old).map((e) => e.kind === "turn" && e.number), [1, false, 2]);
  assert.deepEqual(numberTurns(log), log);

  // One turn longer than the whole log keeps its heading.
  const b = board({ 1: [1] }, { 0: 9, 1: 9 });
  const heading: Entry = { kind: "turn", player: 0, number: 7 };
  const full: Entry[] = [heading, ...Array.from({ length: MAX_ENTRIES - 1 }, (): Entry => ({ kind: "trade", armies: 4 }))];
  const [choose, target] = attack(0, 1);
  const chosen = play(b, rng(), choose);
  const long = record(full, chosen, target, play(chosen, dice(6, 6, 6, 1, 1), target));
  assert.deepEqual([long.length, long[0], long.at(-1)!.kind], [MAX_ENTRIES, heading, "roll"]);
});

test("25: whole games log every army lost and gained, in a limited log", () => {
  for (const [seed, mode] of [[1, "standard"], [2, "authentic"], [3, "standard"]] as const) {
    const random = new SeededRng(seed);
    let s = newGame(threeComputers({ mode }), random);
    let log: readonly Entry[] = [];
    let longest = 0;
    for (let i = 0; i < 4000 && s.phase !== "GAME_OVER" && !s.paused; i++) {
      const action = chooseComputerAction(s, random);
      const next = play(s, random, action);
      const total = (x: GameState) => x.territories.reduce((n, t) => n + t.armies, 0);
      const sum = (entries: readonly Entry[]) => entries.reduce((n, e) =>
        e.kind === "place" ? n + Object.values(e.armies).reduce((a, b) => a + b, 0) : e.kind === "roll" ? n - e.losses[0] - e.losses[1] : n, 0);
      const nextLog = record(log, s, action, next);
      if (s.phase !== "CLAIM" && s.phase !== "DEPLOY" && nextLog[0] === log[0]) {
        assert.equal(sum(nextLog) - sum(log), total(next) - total(s));
      }
      if (nextLog.length) assert.equal(nextLog[0].kind, "turn");
      for (const e of nextLog.slice(-3)) assert.doesNotMatch(describeEntry(next, e), /undefined|NaN/);
      longest = Math.max(longest, nextLog.length);
      assert.ok(nextLog.length <= MAX_ENTRIES);
      [s, log] = [next, nextLog];
    }
    assert.ok(longest > 200, String(longest));
    assert.deepEqual(JSON.parse(JSON.stringify(log)), log);
  }
});

const fight = (attacker: PlayerId, from: number, to: number, conquered = true): Entry[] => [
  { kind: "battle", from, to },
  { kind: "roll", to, attacker, defender: 2, dice: null, losses: [0, 1], repeated: false, conquered, eliminated: false },
];

test("the campaign has the player's own conquests, in order", () => {
  const log = [...fight(0, 1, 2), ...fight(1, 7, 8), ...fight(0, 2, 3, false), ...fight(0, 2, 4), ...fight(0, 4, 5)];
  assert.deepEqual(campaign(log, 0), [1, 2, 4, 5]);
  assert.deepEqual(campaign(log, 1), [7, 8]);
  assert.deepEqual(campaign(log, 2), []);
});

test("the campaign keeps only the last conquests", () => {
  const log = [...fight(0, 1, 2), ...fight(0, 2, 3), ...fight(0, 9, 10), ...fight(0, 10, 11)];
  assert.deepEqual(campaign(log, 0, 2), [9, 10, 11]);
});
