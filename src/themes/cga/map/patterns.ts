import { el } from "../../shared/map/svg.ts";

const COLOURS: Record<string, string> = { k: "#000", c: "#5ff", m: "#f5f", w: "#fff" };
/** Four colours make others only as patterns, one letter per pixel: for unclaimed land, each player's territory when
 *  pointed at, and each player's while the map is dimmed. Dots are left out, as in the black lines over a paused game. */
const PATTERNS = {
  none: ["mc", "cm"],
  0: ["cck", "ckc", "kcc"], 1: ["mmk", "mkm", "kmm"], 2: ["wwk", "wkw", "kww"],
  "dim-0": ["ck", "kc"], "dim-1": ["mk", "km"], "dim-2": ["wk", "kw"],
  veil: ["k", "."],
};

let added = false;

/** Adds the patterns to the page, once. In a drawing of their own that is never hidden, because the maps in setup use them too. */
export function addPatterns(): void {
  if (added) return;
  added = true;
  const svg = el("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position: absolute" }, document.body);
  for (const [name, rows] of Object.entries(PATTERNS)) {
    el("pattern", { id: `cga-${name}`, width: rows[0].length * 2, height: rows.length * 2, patternUnits: "userSpaceOnUse", "shape-rendering": "crispEdges" }, svg).innerHTML =
      rows.flatMap((row, y) => [...row].map((c, x) => c in COLOURS ? `<path fill="${COLOURS[c]}" d="M${x * 2} ${y * 2}h2v2h-2z"/>` : "")).join("");
  }
}
