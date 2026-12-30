import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { drawCard, setValue, tradeAllSets } from "../src/engine/cards.ts";
import { resolveRoll } from "../src/engine/combat.ts";
import { applyAction, canAttackAgain, chooseComputerAction as chooseComputer, CONTINENTS, newGame, reinforcements, SeededRng, TERRITORIES, territoriesOf, type Action, type GameState, type Mode, type Rng } from "../src/engine/index.ts";
import { smooth } from "../src/ui/themes/shared/map/smooth-shapes.ts";
import { pixelExact } from "../src/ui/themes/classic/map/shapes.ts";
import { parchment } from "../src/ui/themes/parchment/map/names.ts";
import { largePixel } from "../src/ui/themes/shared/map/large-pixel-shapes.ts";
import { MAX_ENTRIES, numberTurns, record, type Entry, type RollEntry } from "../src/ui/log.ts";
import { describeCards, describeDice, describeEntry, pairDice, prompt } from "../src/ui/status.ts";
import { follow, WHOLE_MAP, type Point } from "../src/ui/zoom.ts";
import { board, checkInvariants, config, dice, play, scripted, threeComputers } from "./helpers.ts";

const rng = () => new SeededRng(42);
const sel = (territory: number | null, amount: 1 | 5 | 10 = 1) => ({ type: "select", territory, amount }) as const;
const attack = (from: number, to: number) => [{ type: "attackFrom", territory: from }, sel(to)] as const;
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const MODES: Mode[] = ["standard", "authentic"];

test("1: map matches the spec, is symmetric and has 82 links", () => {
  const spec = readFileSync(new URL("../WINRISK-SPEC.md", import.meta.url), "utf8");
  const rows = [...spec.matchAll(/^\| (\d+) \| ([^|]+) \| ([^|]+) \| ([\d, ]+) \|$/gm)];
  assert.equal(rows.length, 42);
  for (const [, id, name, continent, adjacent] of rows) {
    const t = TERRITORIES[Number(id)];
    assert.deepEqual([t.name, CONTINENTS[t.continent].name, t.adjacent.join(", ")], [name, continent, adjacent]);
  }
  TERRITORIES.forEach((t, i) => t.adjacent.forEach((j) => assert.ok(TERRITORIES[j].adjacent.includes(i))));
  assert.equal(TERRITORIES.reduce((n, t) => n + t.adjacent.length, 0) / 2, 82);
  assert.ok(!TERRITORIES[28].adjacent.includes(35));
  CONTINENTS.forEach((c, i) => assert.equal(TERRITORIES.filter((t) => t.continent === i).length, c.size));
});

test("19: the Traditional map matches the spec, is symmetric and has 83 links", () => {
  const spec = readFileSync(new URL("../WINRISK-SPEC.md", import.meta.url), "utf8");
  const rows = [...spec.matchAll(/^\| (\d+) \| ([^|]+) \| ([\d, ]+) \|$/gm)];
  const map = territoriesOf(board({}, {}, config({ map: "traditional" })));
  const expected = TERRITORIES.map((t, i) => {
    const row = rows.find(([, id]) => Number(id) === i);
    return row ? { ...t, name: row[2], adjacent: row[3].split(", ").map(Number) } : t;
  });
  assert.equal(rows.length, 8);
  assert.deepEqual(map, expected);
  map.forEach((t, i) => t.adjacent.forEach((j, k) => {
    assert.ok(map[j].adjacent.includes(i));
    assert.ok(k === 0 || t.adjacent[k - 1] < j, "neighbours are in ascending order");
  }));
  assert.equal(map.reduce((n, t) => n + t.adjacent.length, 0) / 2, 83);
});

test("19: attacks and names follow the chosen map", () => {
  const allowed = (map: "winrisk" | "traditional" | undefined, from: number, to: number) => {
    const s = play(board({ 1: [to] }, { [from]: 5 }, config({ map })), rng(), ...attack(from, to));
    return s.lastRoll !== null;
  };
  for (const [from, to, traditional] of [[28, 35, true], [29, 35, true], [28, 33, false]] as const) {
    assert.equal(allowed("traditional", from, to), traditional);
    assert.equal(allowed("traditional", to, from), traditional);
    assert.equal(allowed("winrisk", from, to), !traditional);
    assert.equal(allowed(undefined, from, to), !traditional); // a game saved before maps could be chosen
  }
  const choosing = (map: "winrisk" | "traditional") =>
    prompt(play(board({ 1: [35] }, { 28: 5 }, config({ map })), rng(), { type: "attackFrom", territory: 28 }));
  assert.match(choosing("traditional"), /^Attack from Ural\./);
  assert.match(choosing("winrisk"), /^Attack from Yamal-Nemets\./);
});

test("20: every theme draws both maps", () => {
  const map = territoriesOf(board({}, {}, config({ map: "traditional" })));
  const drawn = (art: typeof smooth) => Object.keys(art.traditional).map(Number);
  assert.deepEqual(drawn(pixelExact), [33, 35]);
  assert.deepEqual(drawn(largePixel), [33, 35]);
  assert.deepEqual(drawn(smooth), [27, 28, 29, 33, 35]);
  assert.deepEqual(drawn(parchment), [27, 28, 29, 30, 31, 32, 33, 35]);
  // Parchment is the Modern map with names.
  assert.deepEqual(parchment.territories.map((t) => t.path), smooth.territories.map((t) => t.path));
  assert.notEqual(pixelExact.borders!.winrisk, pixelExact.borders!.traditional);
  for (const art of [pixelExact, smooth, parchment, largePixel]) {
    assert.equal(art.territories.length, 42);
    for (const shape of [...art.territories, ...Object.values(art.traditional)]) assert.match(shape.path, /^M.*z$/);
  }
  const printed = (lines: string[]) => lines.join(" ").replace("- ", "-");
  parchment.territories.forEach((t, i) => {
    assert.equal(printed(t.name!.lines), TERRITORIES[i].name);
    assert.equal(printed((parchment.traditional[i] ?? t).name!.lines), map[i].name);
  });
});

test("2: setup leaves 14 territories and 35 armies each, and the starter is up", () => {
  for (let seed = 0; seed < 20; seed++) {
    const r = new SeededRng(seed);
    let s = newGame(config(), r);
    const starter = s.currentPlayer;
    while (s.phase === "CLAIM") s = play(s, r, sel(s.territories.findIndex((t) => t.owner === null)));
    let deployed = 0;
    while (s.phase === "DEPLOY") {
      // Asking for 10 must still place only 1.
      s = play(s, r, sel(s.territories.findIndex((t) => t.owner === s.currentPlayer), 10));
      deployed++;
    }
    assert.equal(deployed, 63);
    assert.equal(s.currentPlayer, starter);
    assert.equal(s.phase, "REINFORCE");
    for (const p of [0, 1, 2]) {
      const own = s.territories.filter((t) => t.owner === p);
      assert.deepEqual([own.length, own.reduce((n, t) => n + t.armies, 0)], [14, 35]);
    }
  }
});

test("3: reinforcements", () => {
  const owning = (mine: number[]) => reinforcements(board({ 1: range(0, 41).filter((t) => !mine.includes(t)) }), 0);
  assert.equal(owning([0, 1, 2, 3, 9, 10, 13, 14]), 3);
  assert.equal(owning([...range(0, 7), 9, 10, 13, 14, 20, 21]), 4);
  assert.equal(owning(range(26, 37)), 11);
});

test("4: set values", () => {
  const values = (lower: boolean) => range(1, 8).map((n) => setValue(n, lower));
  assert.deepEqual(values(false), [4, 6, 8, 10, 12, 15, 20, 25]);
  assert.deepEqual(values(true), [4, 6, 8, 10, 12, 14, 16, 18]);
});

test("5: trading order", () => {
  const trade = (cards: [number, number, number, number], r = scripted()) => {
    const s = board({});
    s.players[0].cards = cards;
    tradeAllSets(s, 0, r);
    return { cards: s.players[0].cards, sets: s.setsTraded, pool: s.players[0].pool };
  };
  assert.deepEqual(trade([3, 0, 0, 1]), { cards: [0, 0, 0, 1], sets: 1, pool: 4 });
  assert.deepEqual(trade([1, 1, 1, 1]), { cards: [0, 0, 0, 1], sets: 1, pool: 4 });
  assert.deepEqual(trade([2, 2, 0, 0]), { cards: [2, 2, 0, 0], sets: 0, pool: 0 });
  assert.deepEqual(trade([0, 1, 0, 1]), { cards: [0, 1, 0, 1], sets: 0, pool: 0 });
  // The random picks may use the second wild.
  assert.deepEqual(trade([2, 0, 0, 2], scripted(1, 0)), { cards: [1, 0, 0, 0], sets: 1, pool: 4 });
  assert.deepEqual(trade([4, 1, 1, 0]), { cards: [0, 0, 0, 0], sets: 2, pool: 10 });
});

test("Q5: the deck reshuffles instead of drawing a 44th card", () => {
  const s = board({});
  for (let i = 0; i < 43; i++) drawCard(s, 0, scripted());
  assert.equal(s.deckIndex, 43);
  drawCard(s, 0, rng());
  assert.equal(s.deckIndex, 1);
  assert.equal(s.deck.length, 44);
  assert.equal(s.players[0].cards.reduce((a, b) => a + b), 44);
});

test("6: several captures in a turn earn one card, at the end of the turn", () => {
  // Alaska attacks its neighbours; player 1 also holds Australia so survives.
  let s = board({ 1: [1, 3, 31, 40, 41] }, { 0: 20 });
  for (const target of [1, 3, 31]) s = play(s, dice(6, 6, 6, 1), ...attack(0, target), sel(null));
  assert.deepEqual(s.players[0].cards, [0, 0, 0, 0]);
  s = play(s, rng(), { type: "pass" });
  assert.equal(s.players[0].cards.reduce((a, b) => a + b), 1);
  assert.equal(s.capturedThisTurn, false);
  assert.equal(s.currentPlayer, 1);
});

test("7: armies moved in on capture", () => {
  const capture = (armies: number) => play(board({ 1: [1, 40] }, { 0: armies }), dice(...Array(Math.min(3, armies - 1)).fill(6), 1), ...attack(0, 1));
  const summary = (n: number) => { const s = capture(n); return [s.phase, s.territories[0].armies, s.territories[1].armies]; };
  assert.deepEqual(summary(5), ["ADVANCE", 2, 3]);
  assert.deepEqual(summary(4), ["CHOOSE_ACTION", 1, 3]);
  assert.deepEqual(summary(2), ["CHOOSE_ACTION", 1, 1]);
});

test("8 and 14: cards from an eliminated player (Q2)", () => {
  const eliminate = (mode: Mode, armies: number) => {
    const s = board({ 1: [1], 2: [40] }, { 0: armies }, config({ mode }));
    s.players[1].cards = [3, 0, 0, 1];
    return play(s, dice(6, 6, 6, 1), ...attack(0, 1));
  };
  let s = eliminate("standard", 4);
  assert.deepEqual([s.phase, s.players[0].pool, s.players[0].cards, s.players[1].cards], ["REINFORCE", 4, [0, 0, 0, 1], [0, 0, 0, 0]]);

  s = eliminate("authentic", 4);
  assert.deepEqual([s.phase, s.players[0].pool, s.players[1].cards], ["CHOOSE_ACTION", 0, [3, 0, 0, 1]]);
  assert.ok(s.capturedThisTurn);
  assert.equal(s.eliminationPending, null);

  for (const mode of MODES) {
    s = eliminate(mode, 5);
    assert.equal(s.phase, "ADVANCE");
    s = play(s, rng(), sel(null));
    assert.deepEqual([s.phase, s.players[0].pool, s.players[0].cards], ["REINFORCE", 4, [0, 0, 0, 1]]);
  }
});

test("9: with every territory full, reinforcements are lost", () => {
  const cfg = config({ limitArmiesPerTerritory: true });
  let s = play(board({ 1: [0, 1], 2: [40] }, { 0: 12, 1: 12 }, cfg), rng(), { type: "pass" });
  assert.deepEqual([s.currentPlayer, s.phase, s.players[1].pool], [1, "CHOOSE_ACTION", 0]);
  // One space left: a 1-army placement fills it and the other two armies are lost.
  s = play(board({ 1: [0, 1], 2: [40] }, { 0: 12, 1: 11 }, cfg), rng(), { type: "pass" });
  assert.equal(s.phase, "REINFORCE");
  assert.equal(applyAction(s, sel(0), rng()), s);
  s = play(s, rng(), sel(1));
  assert.deepEqual([s.phase, s.players[1].pool, s.territories[1].armies], ["CHOOSE_ACTION", 0, 12]);
});

test("reinforcing in fives and tens", () => {
  const start = (pool: number, limit = false) => {
    const s = board({ 1: [40] }, { 0: 5 }, config({ limitArmiesPerTerritory: limit }));
    s.phase = "REINFORCE";
    s.players[0].pool = pool;
    return s;
  };
  const after = (pool: number, n: 1 | 5 | 10, limit = false) => {
    const s = play(start(pool, limit), rng(), sel(0, n));
    return [s.territories[0].armies, s.players[0].pool, s.phase];
  };
  assert.deepEqual(after(12, 10), [15, 2, "REINFORCE"]);
  assert.deepEqual(after(9, 10), [6, 8, "REINFORCE"]);
  assert.deepEqual(after(5, 5), [10, 0, "CHOOSE_ACTION"]);
  assert.deepEqual(after(4, 5), [6, 3, "REINFORCE"]);
  assert.deepEqual(after(12, 10, true), [12, 5, "REINFORCE"]);
});

test("21: undo takes back reinforcement clicks", () => {
  const start = { ...board({ 1: [1] }, {}), phase: "REINFORCE" as const, placements: [] };
  start.players[0].pool = 12;
  const undo = { type: "undo" } as const;
  assert.equal(applyAction(start, undo, dice()), start);

  // Unwind every click, starting from after the last army.
  const states = [start as GameState];
  for (const click of [sel(0, 10), sel(2), sel(0)]) states.push(play(states.at(-1)!, dice(), click));
  assert.equal(states.at(-1)!.phase, "CHOOSE_ACTION");
  let s = states.at(-1)!;
  for (const earlier of states.slice(0, -1).reverse()) {
    s = play(s, dice(), undo);
    assert.deepEqual(s, earlier);
  }
  assert.equal(applyAction(s, undo, dice()), s);

  // Attacking, moving or passing makes the placements final, even if cancelled.
  const placed = states.at(-1)!;
  for (const type of ["attackFrom", "moveFrom"] as const) {
    const choosing = play(placed, dice(), { type, territory: 0 });
    assert.equal(applyAction(choosing, undo, dice()), choosing);
    const cancelled = play(choosing, dice(), sel(null));
    assert.equal(applyAction(cancelled, undo, dice()), cancelled);
  }
  const passed = play(placed, rng(), { type: "pass" });
  assert.equal(applyAction(passed, undo, rng()), passed);
});

test("21: undo gives back armies lost to the limit", () => {
  const s = { ...board({ 1: range(1, 41) }, { 0: 9 }, config({ limitArmiesPerTerritory: true })), phase: "REINFORCE" as const, placements: [] };
  s.players[0].pool = 7;
  const full = play(s, dice(), sel(0, 5));
  assert.deepEqual([full.territories[0].armies, full.players[0].pool, full.phase], [12, 0, "CHOOSE_ACTION"]);
  assert.deepEqual(play(full, dice(), { type: "undo" }), s);
});

test("21: an elimination starts a new batch, and setup and computers have no undo", () => {
  const s = board({ 1: [1], 2: [41] }, { 0: 20 });
  s.players[1].cards = [3, 0, 0, 0];
  s.placements = [{ territory: 0, armies: 15, pool: 5 }];
  const won = play(s, dice(6, 6, 6, 1), ...attack(0, 1), sel(null));
  assert.deepEqual([won.phase, won.players[0].pool, won.placements], ["REINFORCE", 4, []]);
  assert.equal(applyAction(won, { type: "undo" }, dice()), won);

  let setup = newGame(config(), rng());
  setup = play(setup, rng(), sel(0));
  assert.equal(applyAction(setup, { type: "undo" }, rng()), setup);

  const computer = { ...board({ 1: [1] }, {}, threeComputers()), phase: "REINFORCE" as const };
  computer.players[0].pool = 3;
  const after = play(computer, dice(), sel(0));
  assert.equal(applyAction(after, { type: "undo" }, dice()), after);
});

test("10: moving ends the turn, an invalid target does not", () => {
  const s = board({ 1: [1, 40] }, { 0: 9 });
  const from = { type: "moveFrom", territory: 0 } as const;
  for (const bad of [1, 5, 0, null]) {
    const back = play(s, rng(), from, sel(bad));
    assert.deepEqual([back.phase, back.currentPlayer, back.territories[0].armies], ["CHOOSE_ACTION", 0, 9]);
  }
  let m = play(s, rng(), from, sel(3, 5));
  assert.deepEqual([m.phase, m.territories[0].armies, m.territories[3].armies], ["MOVE_MORE", 4, 6]);
  m = play(m, rng(), sel(3, 5)); // too few for 5, so 1 moves
  assert.deepEqual([m.territories[0].armies, m.territories[3].armies], [3, 7]);
  assert.equal(play(m, rng(), sel(6)).currentPlayer, 1);
  m = play(m, rng(), sel(3), sel(3));
  assert.deepEqual([m.currentPlayer, m.territories[0].armies], [1, 1]);
});

test("moving respects the army limit", () => {
  const move = (target: number, n: 5 | 10) => {
    const s = board({ 1: [40] }, { 0: 12, 3: target }, config({ limitArmiesPerTerritory: true }));
    return play(s, rng(), { type: "moveFrom", territory: 0 }, sel(3, n)).territories[3].armies;
  };
  assert.deepEqual([move(7, 5), move(8, 5), move(2, 10), move(3, 10), move(12, 5)], [12, 9, 12, 4, 12]);
});

test("11: exact odds for every roll", () => {
  const odds = (attackers: number, mode: Mode) => {
    const counts = [0, 0, 0];
    const dieCount = attackers + 2;
    for (let i = 0; i < 6 ** dieCount; i++) {
      const faces = range(0, dieCount - 1).map((k) => (Math.floor(i / 6 ** k) % 6) + 1);
      counts[resolveRoll(faces.slice(0, attackers), faces.slice(attackers), mode).attackerLosses]++;
    }
    return counts.map((c) => ((100 * c) / 6 ** dieCount).toFixed(2));
  };
  assert.deepEqual(odds(3, "standard"), ["37.17", "33.58", "29.26"]);
  assert.deepEqual(odds(3, "authentic"), ["22.06", "36.90", "41.05"]);
  assert.deepEqual(odds(2, "standard"), ["22.76", "32.41", "44.83"]);
  assert.deepEqual(odds(2, "authentic"), ["13.50", "33.56", "52.93"]);
});

test("13: defender dice order matters only in authentic mode (Q1)", () => {
  const lost = (d: number[], mode: Mode) => resolveRoll([6, 5], d, mode).defenderLosses;
  assert.deepEqual([lost([2, 3], "authentic"), lost([3, 2], "authentic")], [1, 2]);
  assert.deepEqual([lost([2, 3], "standard"), lost([3, 2], "standard")], [2, 2]);
  assert.equal(resolveRoll([4], [4], "standard").attackerLosses, 1);
});

test("one roll per attack, then back to choosing", () => {
  let s = play(board({ 1: [1, 40] }, { 0: 5, 1: 5 }), dice(6, 6, 1, 1, 1), ...attack(0, 1));
  assert.deepEqual([s.phase, s.territories[0].armies, s.territories[1].armies], ["BATTLE_RESULT", 5, 3]);
  s = play(s, rng(), { type: "acknowledge" });
  assert.equal(s.phase, "CHOOSE_ACTION");
  assert.equal(play(s, rng(), ...attack(0, 3)).phase, "CHOOSE_ACTION"); // own territory
  assert.equal(play(s, rng(), ...attack(0, 40)).phase, "CHOOSE_ACTION"); // not adjacent
});

test("17: roll until resolved matches attacking by hand", () => {
  const outcomes = { captured: 0, failed: 0 };
  for (const mode of MODES) {
    for (const limitArmiesPerTerritory of [false, true]) {
      for (let seed = 1; seed <= 100; seed++) {
        const cfg = config({ mode, limitArmiesPerTerritory });
        const [a, b] = [new SeededRng(seed), new SeededRng(seed)];
        // Player 1's only territory, so capturing it also covers elimination and its cards.
        const first = play(board({ 1: [1], 2: [41] }, { 0: 2 + (seed % 11), 1: 5 }, cfg), a, ...attack(0, 1));
        first.players[1].cards = [3, 0, 0, 0];
        b.state = a.state;
        if (!canAttackAgain(first)) {
          assert.equal(applyAction(first, { type: "attackUntilResolved" }, a), first);
          continue;
        }
        let byHand = first;
        while (canAttackAgain(byHand)) byHand = play(byHand, a, { type: "acknowledge" }, ...attack(0, 1));
        const atOnce = play(first, b, { type: "attackUntilResolved" });
        assert.deepEqual(atOnce, byHand);
        assert.equal(a.state, b.state);
        checkInvariants(atOnce);
        const text = describeEntry(atOnce, record([], first, { type: "attackUntilResolved" }, atOnce).find((e) => e.kind === "roll")!);
        if (atOnce.territories[1].owner === 0) {
          outcomes.captured++;
          assert.match(text, /was conquered\. Player2 is out of the game\. You lost \d+, they lost [1-5]\.$/);
        } else {
          outcomes.failed++;
          assert.equal(atOnce.territories[0].armies, 1);
          assert.match(text, /^The attack ran out of armies\. You lost \d+, they lost [0-4]\.$/);
        }
      }
    }
  }
  assert.ok(outcomes.captured > 50 && outcomes.failed > 50, JSON.stringify(outcomes));
});

test("roll until resolved is refused without a battle to continue", () => {
  const s = board({ 1: [1] }, { 0: 5 });
  assert.equal(applyAction(s, { type: "attackUntilResolved" }, dice()), s);
  const choosing = play(s, dice(), { type: "attackFrom", territory: 0 });
  assert.equal(applyAction(choosing, { type: "attackUntilResolved" }, dice()), choosing);
});

test("18: card text shows only the current human's hand", () => {
  const s = board({ 1: [1], 2: [2] });
  assert.equal(describeCards(s, true), "Your cards: none · Next set: 4 armies");
  s.players[0].cards = [2, 0, 1, 1];
  s.players[1].cards = [0, 2, 0, 0];
  s.setsTraded = 5;
  assert.equal(describeCards(s, true), "Your cards: 2\u00a0infantry, 1\u00a0artillery, 1\u00a0wild · Next set: 15 armies");
  assert.equal(describeCards(s, false), "Next set: 15 armies");
  s.config.lowerCardSetValues = true;
  assert.equal(describeCards(s, false), "Next set: 14 armies");
});

test("23: dice are shown in the pairs compared", () => {
  const roll = (mode: Mode, armies: Record<number, number>, ...faces: number[]) => {
    const s = board({ 1: [1, 2] }, armies, config({ mode }));
    const after = play(s, dice(...faces), ...attack(0, 1));
    const entry = logged(s, dice(...faces), ...attack(0, 1)).log.at(-1) as RollEntry;
    return { after, entry, rows: entry.dice && pairDice(entry.dice) };
  };
  const { after, entry, rows } = roll("standard", { 0: 9, 1: 5 }, 2, 6, 4, 4, 5);
  assert.deepEqual(rows!.map((r) => r.map((d) => `${d.value} ${d.result}`)), [
    ["6 won", "4 lost", "2 unused"],
    ["5 lost", "4 won"], // a tie
  ]);
  assert.equal(describeDice(after, entry), "Player1 rolled 6, 4, 2. Player2 rolled 5, 4.");
  assert.equal(roll("authentic", { 0: 9, 1: 5 }, 2, 6, 4, 4, 5).rows, null);

  // One attacking die, and a capture, after which the target has a new owner.
  assert.deepEqual(roll("standard", { 0: 2, 1: 5 }, 3, 2, 6).rows!.map((r) => r.map((d) => d.result)), [["lost"], ["won", "unused"]]);
  assert.equal(roll("standard", { 0: 9 }, 6, 6, 6, 1).entry.defender, 1);

  for (let i = 0; i < 6 ** 5; i++) {
    const faces = Array.from({ length: 5 }, (_, k) => 1 + Math.floor(i / 6 ** k) % 6);
    const { after, rows } = roll("standard", { 0: 9, 1: 5 }, ...faces);
    const lost = rows!.map((r) => r.filter((d) => d.result === "lost").length);
    assert.deepEqual(lost, [after.lastRoll!.attackerLosses, after.lastRoll!.defenderLosses]);
  }
});

/** Like play, with the log it leaves. */
function logged(s: GameState, rng: Rng, ...actions: Action[]): { s: GameState; log: readonly Entry[]; lines: string[] } {
  let log: readonly Entry[] = [];
  for (const a of actions) {
    const next = play(s, rng, a);
    log = record(log, s, a, next);
    s = next;
  }
  return { s, log, lines: log.map((e) => describeEntry(s, e)) };
}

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
    const action = chooseComputer(s, random);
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
      const action = chooseComputer(s, random);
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

test("26: pinching zooms around the fingers, and the map stays in its frame", () => {
  // In a frame 320 pixels wide, a pixel is 2 units of the whole map.
  const near: Point[] = [[140, 100], [180, 100]], far: Point[] = [[120, 100], [200, 100]];
  const zoomed = follow(WHOLE_MAP, near, far, 320);
  assert.deepEqual(zoomed, { x: 160, y: 100, width: 320 });
  assert.deepEqual(follow(zoomed, far, near, 320), WHOLE_MAP);
  // One finger drags the map along, up to its edges.
  assert.deepEqual(follow(zoomed, [[100, 100]], [[90, 120]], 320), { x: 170, y: 80, width: 320 });
  assert.deepEqual(follow(zoomed, [[0, 0]], [[-999, -999]], 320), { x: 320, y: 218, width: 320 });
  assert.deepEqual(follow(zoomed, [[0, 0]], [[999, 999]], 320), { x: 0, y: 0, width: 320 });
  assert.deepEqual(follow(WHOLE_MAP, [[0, 0]], [[50, 50]], 320), WHOLE_MAP);
  // At most 4 times, and never smaller than the frame.
  assert.equal(follow(WHOLE_MAP, near, [[0, 100], [320, 100]], 320).width, 160);
  assert.deepEqual(follow(WHOLE_MAP, far, near, 320), WHOLE_MAP);
});

test("24: the instructions list the right continent bonuses", () => {
  const page = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const listed = [...page.matchAll(/<th scope="row">([A-Z][A-Za-z ]+)<\/th><td>(\d)<\/td>/g)].map(([, name, bonus]) => `${name} ${bonus}`);
  assert.deepEqual(listed.sort(), CONTINENTS.map((c) => `${c.name} ${c.bonus}`).sort());
});

test("capturing the last territory wins", () => {
  const s = play(board({ 1: [1] }, { 0: 9 }), dice(6, 6, 6, 1), ...attack(0, 1));
  assert.deepEqual([s.phase, s.winner], ["GAME_OVER", 0]);
  assert.equal(applyAction(s, { type: "pass" }, rng()), s);
});

test("eliminated players are skipped", () => {
  assert.equal(play(board({ 2: [40] }), rng(), { type: "pass" }).currentPlayer, 2);
});

test("disallowed actions return the same state, and allowed ones never change the input", () => {
  const s = board({ 1: [1, 40] }, { 0: 9 });
  const before = JSON.stringify(s);
  for (const a of [sel(0), { type: "acknowledge" }, { type: "keepWatching" }, { type: "attackFrom", territory: 1 },
    { type: "attackFrom", territory: 3 }, { type: "moveFrom", territory: 99 }] as const) {
    assert.equal(applyAction(s, a, rng()), s);
  }
  play(s, rng(), ...attack(0, 1));
  play(s, rng(), { type: "pass" });
  assert.equal(JSON.stringify(s), before);
});

test("15: computer moves out of a safe territory (Q3)", () => {
  // Venezuela (9) and its neighbours are friendly, so it is safe. Brazil (11) faces North Africa (20).
  const mine = range(0, 12);
  const moved = (mode: Mode) => {
    const r = rng();
    let s = board({ 1: [20], 2: range(13, 41).filter((t) => t !== 20) }, { 9: 10, 20: 5 }, threeComputers({ mode }));
    assert.ok(TERRITORIES[9].adjacent.every((t) => mine.includes(t)));
    s = play(s, r, { type: "moveFrom", territory: 9 });
    while (s.currentPlayer === 0) s = play(s, r, chooseComputer(s, r));
    return s.territories[11].armies - 1;
  };
  assert.equal(moved("authentic"), 1);
  assert.equal(moved("standard"), 9);
});

test("16: unattended games pause after 400 turns and can continue or end", () => {
  const r = rng();
  let s = board({ 1: [1], 2: [40] }, {}, threeComputers());
  const finishTurn = () => {
    while (s.phase === "REINFORCE") s = play(s, r, sel(s.territories.findIndex((t) => t.owner === s.currentPlayer), 10));
    s = play(s, r, { type: "pass" });
  };
  for (let turn = 1; turn <= 400; turn++) {
    assert.equal(s.paused, false);
    finishTurn();
  }
  assert.equal(s.paused, true);
  assert.equal(applyAction(s, chooseComputer(s, r), r), s);

  const ended = play(s, r, { type: "endGame" });
  assert.deepEqual([ended.phase, ended.winner, ended.paused], ["GAME_OVER", null, false]);

  s = play(s, r, { type: "keepWatching" });
  for (let turn = 1; turn <= 400; turn++) {
    assert.equal(s.paused, false);
    finishTurn();
  }
  assert.equal(s.paused, true);
});

test("a game becomes unattended once its last human is eliminated", () => {
  const s = board({ 1: [1], 2: range(2, 41) }); // seat 0 is the human, holding only Alaska
  s.currentPlayer = 1;
  s.territories[1].armies = 9;
  const after = play(s, dice(6, 6, 6, 1), ...attack(1, 0), sel(null));
  assert.equal(play(after, rng(), { type: "pass" }).unattendedTurns, 1);
});

test("games with a human never count towards the pause", () => {
  const s = board({ 1: [1], 2: [40] });
  s.unattendedTurns = 399;
  assert.equal(play(s, rng(), { type: "pass" }).paused, false);
});
