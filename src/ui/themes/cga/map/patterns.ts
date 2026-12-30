import { el } from "../../../map/svg.ts";
import { patternsOnce } from "../../shared/map/patterns.ts";
import { square } from "../../shared/map/pixels.ts";

const COLOURS: Record<string, string> = { k: "#000", c: "#5ff", m: "#f5f", w: "#fff" };
/** Four colours make others only as patterns, one letter per pixel: for unclaimed land, each player's territory when
 *  pointed at, and each player's while the map is dimmed. Dots are left out, as in the black lines over a paused game. */
const PATTERNS = {
  none: ["mc", "cm"],
  0: ["cck", "ckc", "kcc"], 1: ["mmk", "mkm", "kmm"], 2: ["wwk", "wkw", "kww"],
  "dim-0": ["ck", "kc"], "dim-1": ["mk", "km"], "dim-2": ["wk", "kw"],
  veil: ["k", "."],
};

export const addPatterns = patternsOnce((svg) => {
  for (const [name, rows] of Object.entries(PATTERNS)) {
    el("pattern", { id: `cga-${name}`, width: rows[0].length * 2, height: rows.length * 2, patternUnits: "userSpaceOnUse", "shape-rendering": "crispEdges" }, svg).innerHTML =
      rows.flatMap((row, y) => [...row].map((c, x) => c in COLOURS ? `<path fill="${COLOURS[c]}" d="${square(x, y)}"/>` : "")).join("");
  }
});
