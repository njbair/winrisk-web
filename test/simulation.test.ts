import assert from "node:assert/strict";
import { test } from "node:test";
import { newGame, SeededRng, type GameState, type Mode } from "../src/engine/index.ts";
import { runComputers, threeComputers } from "./helpers.ts";

const GAMES = 60;

test("19: computers finish games on the Traditional map", () => {
  for (let seed = 0; seed < GAMES; seed++) {
    const rng = new SeededRng(seed);
    assert.equal(runComputers(newGame(threeComputers({ map: "traditional" }), rng), rng).phase, "GAME_OVER");
  }
});

// Acceptance test 12. Every step checks the invariants; games stop at the 400-turn pause.
for (const mode of ["standard", "authentic"] as Mode[]) {
  for (const limitArmiesPerTerritory of [false, true]) {
    for (const lowerCardSetValues of [false, true]) {
      // Stalled authentic games build huge stacks and run slowly, so play fewer of them.
      const games = mode === "authentic" && !limitArmiesPerTerritory ? 10 : GAMES;
      test(`12: ${mode}, limit ${limitArmiesPerTerritory}, lower sets ${lowerCardSetValues}`, (t) => {
        const run = (seed: number): GameState => {
          const rng = new SeededRng(seed);
          return runComputers(newGame(threeComputers({ mode, limitArmiesPerTerritory, lowerCardSetValues }), rng), rng);
        };
        let finished = 0;
        for (let seed = 0; seed < games; seed++) if (run(seed).phase === "GAME_OVER") finished++;
        t.diagnostic(`${finished} of ${games} finished within 400 turns`);
        assert.deepEqual(run(3), run(3));
        if (mode === "standard") assert.equal(finished, games);
      });
    }
  }
}
