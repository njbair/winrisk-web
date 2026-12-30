// A sea with waves and surf, and land with bevelled edges. A pixel is two units.
import type { ThemeMap } from "../../theme.ts";
import { largePixel } from "../../shared/map/large-pixel-shapes.ts";
import { pixelsOf } from "../../shared/map/pixels.ts";
import { el } from "../../../map/svg.ts";
import { MAP_HEIGHT, MAP_WIDTH, type Art } from "../../../map/types.ts";
import { drawArrow } from "./arrow.ts";
import { LAIR } from "./lair.ts";

export const map: ThemeMap = {
  shapes: largePixel,
  classes: ["sixteen-bit"],
  lines: "under",
  paintUnder: paintWaves,
  paintOver(svg, art, preview) {
    paintBevel(svg, art);
    if (preview) return;
    // What darkens the land during an attack.
    const shades = el("g", { class: "shades" }, svg);
    return [...art.territories.map((t) => t.path), art.neutral].map((d) => el("path", { d }, shades));
  },
  // The number has an outline instead of a box.
  counter: ([x, y]) => ({ text: { x: x + 1, y: y + 7 } }),
  drawAttack: drawArrow,
};

/** Numbers the pictures. Each needs its own IDs, because the setup window shows these maps too. */
let paintings = 0;

/** A small repeating picture, one character per 2x2 pixel. Dots are left out. */
function tile(defs: SVGDefsElement, id: string, rows: string[], colours: Record<string, string>): void {
  const pattern = el("pattern", { id, width: rows[0].length * 2, height: rows.length * 2, patternUnits: "userSpaceOnUse" }, defs);
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (colours[c]) el("rect", { x: x * 2, y: y * 2, width: 2, height: 2, fill: colours[c] }, pattern);
  }));
}

const allLand = (art: Art): string => art.territories.map((t) => t.path).join("") + art.neutral + LAIR.map(([, path]) => path).join("");

const WAVES = [[
  "................",
  "..##............",
  ".#..##..........",
  "................",
  "................",
  "..........##....",
  ".........#..##..",
  "................",
], [
  "................",
  "................",
  "..####..........",
  "................",
  "................",
  "................",
  "..........####..",
  "................",
], [
  "................",
  "....##..........",
  "..##..#.........",
  "................",
  "................",
  "............##..",
  "..........##..#.",
  "................",
]];

/** The 16-bit sea, with waves, surf along the coasts and a dark outline that also fills the gaps between territories. */
function paintWaves(svg: SVGSVGElement, art: Art, preview: boolean): void {
  const n = ++paintings, defs = el("defs", {}, svg);
  // Three pictures of the waves, which the styles show in turn.
  WAVES.forEach((rows, i) => {
    tile(defs, `waves-${n}-${i}`, rows, { "#": "#3f74d8" });
    el("rect", { width: MAP_WIDTH, height: MAP_HEIGHT, class: `wave w${i}`, fill: `url(#waves-${n}-${i})` }, svg);
  });
  el("path", { d: allLand(art), class: "surf" }, svg);
  // The pictures in setup stay still, and foam only shows while it moves.
  if (!preview) foamOf(allLand(art)).forEach((d, step) => el("path", { d, class: "foam", style: `--step: ${step}` }, svg));
  el("path", { d: allLand(art), class: "outline" }, svg);
  for (const [fill, d] of LAIR) el("path", { d, fill, class: "lair" }, svg);
}

/** A wave on the shore, step by step: how much of the sea is foam at 2 and 3 pixels from land. The outline covers the first. */
const FOAM = [[0.1, 0.6], [0.9, 0.3], [1, 0], [0.5, 0]];

/** The foam for each step as a path. Stretches of coast are a step apart, so that the waves do not all break at once. */
function foamOf(land: string): string[] {
  const size = 2, paths = FOAM.map(() => ""), done = pixelsOf(land);
  for (let distance = 1; distance <= 3; distance++) {
    // Square corners as far as the outline and the still surf go, and rounder ones beyond.
    const near = done.map((row, y) => row.map((_, x) => !row[x] && [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) =>
      (distance <= 2 || !dx || !dy) && done[y + dy]?.[x + dx]))));
    near.forEach((row, y) => row.forEach((here, x) => {
      if (!here) return;
      done[y][x] = true;
      if (distance === 1) return;
      const late = Math.floor((x + 6 + 6 * Math.sin(y / 9)) / 22) + Math.floor((y + 6 + 6 * Math.sin(x / 11)) / 26);
      // The same number from 0 to 1 each time for a place, so that gaps in the foam stay put while it thins out.
      const chance = Math.abs(Math.sin((x >> 1) * 12.9898 + (y >> 1) * 78.233) * 43758.5453) % 1;
      FOAM.forEach((amounts, step) => {
        if (chance < amounts[distance - 2]) paths[(step + late) % FOAM.length] += `M${x * size} ${y * size}h${size}v${size}h-${size}z`;
      });
    }));
  }
  return paths;
}

/** Over the owners' colours: a checkerboard of darker pixels, a light upper left edge and a dark lower right one. */
function paintBevel(svg: SVGSVGElement, art: Art): void {
  const n = ++paintings, defs = el("defs", {}, svg), land = allLand(art);
  tile(defs, `dither-${n}`, ["#.", ".#"], { "#": "#000" });
  const g = el("g", { class: "bevel" }, svg);
  el("path", { d: land, class: "dither", fill: `url(#dither-${n})` }, g);
  const filled = pixelsOf(land), size = 2;
  for (const [name, toward] of [["light", -1], ["dark", 1]] as const) {
    let d = "";
    filled.forEach((row, y) => row.forEach((inside, x) => {
      if (inside && !filled[y + toward]?.[x + toward]) d += `M${x * size} ${y * size}h${size}v${size}h-${size}z`;
    }));
    el("path", { d, class: name }, g);
  }
}
