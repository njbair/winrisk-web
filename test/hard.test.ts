// Hard thinks longer, so its games have a file of their own, which runs alongside the others.
import assert from "node:assert/strict";
import { test } from "node:test";
import { newGame, SeededRng, type GameConfig } from "../src/engine/index.ts";
import { runComputers, threeComputers } from "./helpers.ts";

const GAMES = 6;
const variants: Partial<GameConfig>[] = [{}, { limitArmiesPerTerritory: true }, { map: "traditional" }];

test("22: Hard beats Normal, and its games finish", () => {
  let won = 0;
  for (const extra of variants) {
    for (let seed = 0; seed < GAMES; seed++) {
      const config = threeComputers(extra);
      config.players[seed % 3].level = "hard";
      const rng = new SeededRng(seed);
      const end = runComputers(newGame(config, rng), rng);
      assert.equal(end.phase, "GAME_OVER");
      if (end.winner === seed % 3) won++;
    }
  }
  assert.ok(won > GAMES * variants.length / 2, `won ${won}`);
});
