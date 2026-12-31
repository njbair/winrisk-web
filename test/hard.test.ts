// Hard thinks longer, so its games have a file of their own, which runs alongside the others.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { GameConfig } from "../src/engine/index.ts";
import { wins } from "./helpers.ts";

const GAMES = 6;
const variants: Partial<GameConfig>[] = [{}, { limitArmiesPerTerritory: true }, { map: "traditional" }];

test("22: Hard beats Normal, and its games finish", () => {
  const won = variants.reduce((n, extra) => n + wins("hard", "normal", GAMES, extra), 0);
  assert.ok(won > GAMES * variants.length / 2, `won ${won}`);
});
