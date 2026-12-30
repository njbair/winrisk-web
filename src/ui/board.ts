// Draws the map and reports clicks. Knows nothing about the rules.
import { leaveGhost } from "../themes/monochrome/map/ghosts.ts";
import { CONTINENTS, TERRITORIES, territoriesOf, WORLD_MAPS, type GameState, type TerritoryId, type WorldMap } from "../engine/index.ts";
import { smooth } from "../themes/shared/map/smooth-shapes.ts";
import { pixelExact } from "../themes/classic/map/shapes.ts";
import { parchment } from "../themes/parchment/map/names.ts";
import { LAIR } from "../themes/sixteen-bit/map/lair.ts";
import { largePixel } from "../themes/shared/map/large-pixel-shapes.ts";
import { ICONS } from "../themes/luna/map/desktop-icons.ts";
import { MAP_HEIGHT, MAP_WIDTH, type MapArt } from "../themes/shared/map/types.ts";
import { VOYAGE } from "../themes/parchment/map/voyage.ts";
import { Zoom } from "./zoom.ts";

export type MapStyle = "original" | "luna" | "pixel" | "modern" | "dark" | "parchment" | "mono" | "cga";
/** Named after the original's mouse buttons. */
export type Press = "left" | "right" | "middle";

/** The dark, Luna and Monochrome themes are the modern map in other colours, and CGA is the 16-Bit one. */
export const MAPS: Record<MapStyle, MapArt> = {
  original: pixelExact, modern: smooth, dark: smooth, luna: smooth, mono: smooth, cga: largePixel, pixel: largePixel, parchment,
};

function artFor(style: MapStyle, world: WorldMap): Pick<MapArt, "territories" | "neutral" | "lines"> {
  const { territories, traditional, neutral, lines, borders } = MAPS[style];
  return {
    territories: world === "winrisk" ? territories : territories.map((t, i) => traditional[i] ?? t),
    neutral,
    lines: lines + (borders?.[world] ?? ""),
  };
}
type Art = ReturnType<typeof artFor>;

/** What each theme uses of the shared map styles, and its own name. */
const MAP_CLASSES: Record<MapStyle, string> = {
  original: "original", luna: "standard fading luna", mono: "standard old-screen bare-unclaimed mono", cga: "standard old-screen bare-unclaimed cga",
  pixel: "pixel", parchment: "parchment", modern: "standard fading bare-unclaimed modern", dark: "standard fading bare-unclaimed dark",
};

/** Themes that share the modern map's layers, labels and basic styles. CGA has them on the pixel map. */
const isModern = (style: MapStyle): boolean => MAPS[style] === smooth || style === "cga";
/** Those of them that also share its sea and its continents. */
type Atlas = "modern" | "dark" | "mono" | "cga";
const isAtlas = (style: MapStyle): style is Atlas => isModern(style) && style !== "luna";
/** Old screens, on which attacks have moving dashes and brackets instead of an arrow. */
const isScreen = (style: MapStyle): boolean => style === "mono" || style === "cga";

function el<K extends keyof SVGElementTagNameMap>(
  name: K, attributes: Record<string, string | number> = {}, parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  parent?.append(node);
  return node;
}

function mapSvg(style: MapStyle, art: Art): SVGSVGElement {
  const svg = el("svg", { viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`, class: `map ${MAP_CLASSES[style]}` });
  el("rect", { width: MAP_WIDTH, height: MAP_HEIGHT, class: "sea" }, svg);
  if (style === "parchment") paintLand(svg, art);
  if (style === "luna") paintRibbons(svg, art);
  if (style === "pixel") paintWaves(svg, art);
  // Over the magenta coastlines but under the black outlines. Drawn four times, a pixel apart, to make them twice as thick.
  if (style === "cga") {
    landPicture(svg, art, "", `<use href="#land" stroke="#f5f" stroke-width="8" shape-rendering="crispEdges"/>`);
    const d = [[0, 0], [2, 0], [0, 2], [2, 2]].map(([right, down]) =>
      art.lines.replace(/M(\d+) (\d+)/g, (_, x, y) => `M${Number(x) + right} ${Number(y) + down}`)).join("");
    el("path", { d, class: "lines" }, svg);
  }
  if (isAtlas(style)) paintShallows(svg, style, art);
  el("path", { d: art.neutral, class: "neutral" }, svg);
  return svg;
}

/** Worn paper: fine dark grain, faint brown stains and pale scuffs. A separate picture, so that browsers draw it only once. */
const WEAR = "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">` + [
    // How fine, how detailed, then red, green and blue, and how strong and how common.
    [0.9, 2, 0.24, 0.13, 0.04, 0.7, -0.295],
    [0.018, 4, 0.36, 0.2, 0.06, 0.9, -0.44],
    [0.3, 3, 1, 0.96, 0.85, 1.25, -0.735],
  ].map(([fine, detail, r, g, b, strength, common], i) =>
    `<filter id="f${i}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${fine}" numOctaves="${detail}" seed="${i + 7}"/>` +
    `<feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${strength} 0 0 0 ${common}"/></filter>` +
    `<rect width="100%" height="100%" filter="url(#f${i})"/>`).join("") + "</svg>");

/** Numbers the pictures. Each needs its own IDs, because the setup window shows these maps too. */
let paintings = 0;

/** The sea around the coasts of the Modern themes, from deep to shallow, as colours and how far out they reach. */
const SHALLOWS = {
  modern: [["#d0e0e5", 14], ["#d7e5ea", 8.5], ["#dfebee", 4]],
  dark: [["#131e23", 15], ["#18262c", 9], ["#1f3038", 4.5]],
  mono: [],
  cga: [],
} as const;

/** An SVG as a picture, which browsers draw only once. "#land" is all land. */
function landPicture(svg: SVGSVGElement, art: Art, filter: string, content: string): void {
  const land = art.territories.map((t) => t.path).join("") + art.neutral;
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">` +
    `<defs><path id="land" d="${land}"/><filter id="f" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">${filter}</filter></defs>${content}</svg>`;
  el("image", { href: "data:image/svg+xml," + encodeURIComponent(picture), width: MAP_WIDTH, height: MAP_HEIGHT, class: "picture" }, svg);
}

/** A faint grid over the sea, as in an atlas. */
const GRID = Array.from({ length: 12 }, (_, i) => `M${(i + 0.5) * MAP_WIDTH / 12} 0V${MAP_HEIGHT}`).join("") +
  Array.from({ length: 8 }, (_, i) => `M0 ${MAP_HEIGHT / 2 + (i - 3.5) * MAP_WIDTH / 12}H${MAP_WIDTH}`).join("");

/** Where the sea has room for the names and bonuses of the continents, indexed like CONTINENTS. */
const CONTINENT_LABELS = [[43, 184], [113, 322], [244, 164], [278, 318], [590, 164], [604, 280]] as const;

function nameContinents(svg: SVGSVGElement, short: boolean): void {
  const g = el("g", { class: "continents", "aria-hidden": "true" }, svg);
  CONTINENTS.forEach(({ name, bonus }, i) => {
    const [x, y] = CONTINENT_LABELS[i]!;
    el("text", { x, y }, g).textContent = short ? name.replace(/^(N|S)\w+ /, "$1. ") : name;
    el("text", { x, y: y + 9.5, class: "bonus" }, g).textContent = `+${bonus}`;
  });
}

/** Shallow water, with a soft shadow and a white coastline in the light theme. */
function paintShallows(svg: SVGSVGElement, style: Atlas, art: Art): void {
  if (style === "mono") {
    // One colour has no shallows. The grid is dotted, and the coast glows, but not on the land.
    return landPicture(svg, art, `<feGaussianBlur stdDeviation="2.4"/>`,
      `<path d="${GRID}" fill="none" stroke="#2b9a50" stroke-width="0.8" stroke-dasharray="0.8 3.2"/>` +
      `<use href="#land" fill="none" stroke="#37c967" stroke-width="4" opacity="0.6" filter="url(#f)"/><use href="#land" fill="#020a04"/>`);
  }
  if (style === "cga") {
    // Black borders one pixel wide, which is two units, around and between the territories.
    return landPicture(svg, art, "", `<use href="#land" stroke="#000" stroke-width="4" shape-rendering="crispEdges"/>`);
  }
  landPicture(svg, art, `<feGaussianBlur stdDeviation="1.6"/>`,
    SHALLOWS[style].map(([colour, reach]) => `<use href="#land" fill="none" stroke="${colour}" stroke-width="${reach * 2}" stroke-linejoin="round"/>`).join("") +
    `<path d="${GRID}" fill="none" stroke-width="0.6" ${style === "modern" ? `stroke="#4d7380" opacity="0.2"` : `stroke="#93b0ba" opacity="0.13"`}/>` +
    (style === "modern"
      ? `<use href="#land" x="1" y="2.2" fill="#23424d" opacity="0.4" filter="url(#f)"/><use href="#land" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>`
      : ""));
}

/** How the players' territories differ in the Monochrome theme: solid, striped and dotted. In a drawing of their own that
 *  is never hidden, because the maps in setup use them too. */
const PATTERNS = el("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position: absolute" });
[
  [`<path fill="#37c967" d="M0 0h4v4h-4z"/>`, ""],
  [`<path fill="#06200e" d="M0 0h4v4h-4z"/><path fill="#37c967" d="M0 0h1.4v4h-1.4z"/>`, "rotate(45)"],
  [`<path fill="#03110a" d="M0 0h4v4h-4z"/><path fill="#37c967" d="M0 0h1.3v1.3h-1.3zM2 2h1.3v1.3h-1.3z"/>`, ""],
].forEach(([drawing, patternTransform], i) => {
  el("pattern", { id: `mono-${i}`, width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform }, PATTERNS).innerHTML = drawing;
});
/** Four colours make others only as patterns, one letter per pixel: for unclaimed land, each player's territory when
 *  pointed at, and each player's while the map is dimmed. Dots are left out, as in the black lines over a paused game. */
const CGA: Record<string, string> = { k: "#000", c: "#5ff", m: "#f5f", w: "#fff" };
Object.entries({
  none: ["mc", "cm"],
  0: ["cck", "ckc", "kcc"], 1: ["mmk", "mkm", "kmm"], 2: ["wwk", "wkw", "kww"],
  "dim-0": ["ck", "kc"], "dim-1": ["mk", "km"], "dim-2": ["wk", "kw"],
  veil: ["k", "."],
}).forEach(([name, rows]) => {
  el("pattern", { id: `cga-${name}`, width: rows[0].length * 2, height: rows.length * 2, patternUnits: "userSpaceOnUse", "shape-rendering": "crispEdges" }, PATTERNS).innerHTML =
    rows.flatMap((row, y) => [...row].map((c, x) => c in CGA ? `<path fill="${CGA[c]}" d="M${x * 2} ${y * 2}h2v2h-2z"/>` : "")).join("");
});
document.body.append(PATTERNS);

/** Lies over the territories and draws each continent's edge as a coastline, also where it meets another continent. */
function paintEdges(svg: SVGSVGElement, style: Atlas, art: Art): void {
  const land = (test: (continent: number) => boolean) => art.territories.map((t, i) => test(TERRITORIES[i].continent) ? t.path : "").join("");
  if (style === "modern") {
    // The coasts are there already. This adds the same shadow and white edge, but only on other continents.
    // Europe and Asia are one stretch of land, so they have just the edge between them.
    const joined = ["Europe", "Asia"], shaded = (c: number, x: number) =>
      x !== c && !(joined.includes(CONTINENTS[c].name) && joined.includes(CONTINENTS[x].name));
    return landPicture(svg, art, `<feGaussianBlur stdDeviation="1.2"/>`, CONTINENTS.map((_, c) =>
      `<clipPath id="not${c}"><path d="${land((x) => x !== c)}"/></clipPath>` +
      `<clipPath id="shaded${c}"><path d="${land((x) => shaded(c, x))}"/></clipPath><g clip-path="url(#shaded${c})">` +
      `<path d="${land((x) => x === c)}" transform="translate(1 2)" fill="#14262c" opacity="0.45" filter="url(#f)"/></g>`).join("") +
      CONTINENTS.map((_, c) => `<path d="${land((x) => x === c)}" fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" clip-path="url(#not${c})"/>`).join(""));
  }
  if (style === "cga") return; // All its borders are the same.
  // This covers the dark borders along the coast, but not those inside a continent: it is where the continent as a whole,
  // slightly blurred, is neither solid nor empty.
  const steep = (slope: number, start: number, name: string) =>
    `<feComponentTransfer in="soft" result="${name}"><feFuncA type="linear" slope="${slope}" intercept="${start}"/></feComponentTransfer>`;
  landPicture(svg, art, `<feGaussianBlur stdDeviation="0.55" result="soft"/>${steep(5, -4.1, "inside")}${steep(7, -0.7, "outside")}` +
    `<feFlood flood-color="${style === "mono" ? "#6dffa0" : "#93b0ba"}"/><feComposite in2="outside" operator="in"/><feComposite in2="inside" operator="out"/>`,
    [...CONTINENTS.map((_, c) => land((x) => x === c)), art.neutral]
      .map((d) => `<path d="${d}" stroke="#000" stroke-width="0.5" filter="url(#f)"/>`).join(""));
}

/** Luna's sea: soft, glowing ribbons that sweep across deep blue, under desktop icons. A separate picture, like the worn paper.
 *  Each ribbon lies between two curves, and its upper edge catches the light. */
const RIBBONS = "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">` +
  `<linearGradient id="sea" x2="0.35" y2="1"><stop stop-color="#0b2f86"/><stop offset="0.5" stop-color="#1b5cc0"/><stop offset="1" stop-color="#0a2c7c"/></linearGradient>` +
  `<linearGradient id="band" x2="0" y2="1"><stop stop-color="#7db8ff" stop-opacity="0.42"/><stop offset="1" stop-color="#4d8fee" stop-opacity="0"/></linearGradient>` +
  `<linearGradient id="edge"><stop stop-color="#a9d2ff" stop-opacity="0"/><stop offset="0.5" stop-color="#a9d2ff" stop-opacity="0.6"/><stop offset="1" stop-color="#a9d2ff" stop-opacity="0.1"/></linearGradient>` +
  `<filter id="glow" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>` +
  `<rect width="100%" height="100%" fill="url(#sea)"/>` + [
    // The upper edge from left to right, then the lower edge back.
    ["M-20 330C120 180 260 420 420 300S600 130 660 170", "L660 260C600 220 540 330 420 380S120 330 -20 420z"],
    ["M-20 250C140 360 250 170 400 230S580 330 660 230", "L660 300C580 400 520 290 400 290S140 420 -20 330z"],
    ["M-20 120C100 20 220 190 360 110S560 10 660 70", "L660 130C560 80 480 160 360 180S100 100 -20 190z"],
    ["M-20 400C160 300 300 460 460 390S600 330 660 350", "L660 450H-20z"],
  ].map(([upper, lower]) =>
    `<path d="${upper}${lower}" fill="url(#band)"/>` +
    `<path d="${upper}" fill="none" stroke="url(#edge)" stroke-width="5" filter="url(#glow)"/>` +
    `<path d="${upper}" fill="none" stroke="url(#edge)" stroke-width="0.8"/>`).join("") + ICONS + "</svg>");

/** The ribbons, and one soft shadow for all land, so that no part darkens the next. */
function paintRibbons(svg: SVGSVGElement, art: Art): void {
  el("image", { href: RIBBONS, width: MAP_WIDTH, height: MAP_HEIGHT, class: "ribbons" }, svg);
  landPicture(svg, art, `<feGaussianBlur stdDeviation="1"/>`,
    `<use href="#land" transform="translate(1.2 1.8)" fill="#04123c" stroke="#04123c" stroke-width="1.5" opacity="0.6" filter="url(#f)"/>`);
}

/** Luna's shine: each territory is lighter at the top, like a button. Lies over the owners' colours. */
function paintGloss(svg: SVGSVGElement, art: Art): void {
  const stops = [["0", "#fff", 0.5], ["0.45", "#fff", 0.08], ["0.55", "#000", 0], ["1", "#000", 0.16]]
    .map(([offset, colour, opacity]) => `<stop offset="${offset}" stop-color="${colour}" stop-opacity="${opacity}"/>`).join("");
  landPicture(svg, art, "", `<linearGradient id="gloss" x2="0" y2="1">${stops}</linearGradient>` +
    art.territories.map((t) => `<path d="${t.path}" fill="url(#gloss)"/>`).join(""));
}

/** The colours of the continents on Parchment, indexed like CONTINENTS. */
const SOAKS = ["#e2792c", "#d3ab14", "#7370c4", "#ad6c36", "#8fae1f", "#c243ae"];

/** Parchment land: pale inside, with each continent's colour soaking in from its coast, one soft shadow under all of it, and
 *  the sea routes. All one picture, because some browsers work out its filters anew for every change on the map. */
function paintLand(svg: SVGSVGElement, art: Art): void {
  el("image", { href: VOYAGE, width: MAP_WIDTH, height: MAP_HEIGHT, class: "voyage" }, svg);
  const soak = `<feGaussianBlur in="SourceAlpha" stdDeviation="6"/><feComponentTransfer result="edge"><feFuncA type="table" tableValues="1 1 0.9 0.4 0.12"/></feComponentTransfer>` +
    `<feComposite in="SourceGraphic" in2="edge" operator="in"/>`;
  landPicture(svg, art, soak,
    `<filter id="blur" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1"/></filter>` +
    `<marker id="dot" viewBox="-2 -2 4 4" markerWidth="4" markerHeight="4" markerUnits="userSpaceOnUse"><circle r="1.9" fill="#c8321f"/></marker>` +
    `<use href="#land" transform="translate(1.2 1.8)" fill="#2a1a0a" stroke="#2a1a0a" stroke-width="2" opacity="0.28" filter="url(#blur)"/>` +
    CONTINENTS.map((_, c) => {
      const d = art.territories.filter((_, t) => TERRITORIES[t].continent === c).map((t) => t.path).join("");
      return `<path d="${d}" stroke="#2a1a0a" stroke-width="2.6" stroke-linejoin="round"/><path d="${d}" fill="#f6edd3"/><path d="${d}" fill="${SOAKS[c]}" filter="url(#f)"/>`;
    }).join("") +
    `<path d="${art.lines}" fill="none" stroke="#37240f" stroke-width="0.7" marker-start="url(#dot)" marker-mid="url(#dot)" marker-end="url(#dot)"/>`);
  // Under the names and the army counters, which stay clear.
  el("image", { href: WEAR, width: MAP_WIDTH, height: MAP_HEIGHT, class: "wear" }, svg);
}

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
function paintWaves(svg: SVGSVGElement, art: Art): void {
  const n = ++paintings, defs = el("defs", {}, svg);
  // Three pictures of the waves, which the styles show in turn.
  WAVES.forEach((rows, i) => {
    tile(defs, `waves-${n}-${i}`, rows, { "#": "#3f74d8" });
    el("rect", { width: MAP_WIDTH, height: MAP_HEIGHT, class: `wave w${i}`, fill: `url(#waves-${n}-${i})` }, svg);
  });
  el("path", { d: allLand(art), class: "surf" }, svg);
  foamOf(allLand(art)).forEach((d, step) => el("path", { d, class: "foam", style: `--step: ${step}` }, svg));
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

/** Which 2x2 pixels a shape from the pixel map covers, by row. Drawing the edges from this
 *  is much faster than an SVG filter, which some browsers work out anew for every change on the map. */
export function pixelsOf(path: string): boolean[][] {
  const rows = Array.from({ length: MAP_HEIGHT / 2 }, () => new Array<boolean>(MAP_WIDTH / 2 + 1).fill(false));
  // Each vertical line of the outline switches between outside and inside for all that is to its right.
  let x = 0, y = 0, startY = 0;
  const down = (to: number) => {
    for (let row = Math.min(y, to); row < Math.max(y, to); row += 2) rows[row / 2][x / 2] = !rows[row / 2][x / 2];
    y = to;
  };
  for (const [, command, a, b] of path.matchAll(/([Mhvz])(-?\d+)?(?: (\d+))?/g)) {
    if (command === "M") [x, y, startY] = [Number(a), Number(b), Number(b)];
    else if (command === "h") x += Number(a);
    else if (command === "v") down(y + Number(a));
    else down(startY); // the last line is left out of the path
  }
  return rows.map((row) => {
    let inside = false;
    return row.map((switches) => inside = inside !== switches);
  });
}

/** A territory's shape without its lakes, which would show up as dots when outlined. */
function coast(style: MapStyle, path: string): string {
  // In the original map, outer edges start by going right and holes never do.
  return style !== "original" ? path : path.match(/M\d+ \d+h\d[^z]*z/g)!.join("");
}

/** A small, non-interactive picture of a map with sample owners. */
export function thumbnail(style: MapStyle): SVGSVGElement {
  const art = artFor(style, "winrisk");
  const svg = mapSvg(style, art);
  if (style !== "cga" && isModern(style) || style === "pixel") el("path", { d: art.lines, class: "lines" }, svg);
  art.territories.forEach((t, i) => el("path", { d: t.path, class: "territory", "data-owner": (i * 7) % 3 }, svg));
  if (isAtlas(style)) paintEdges(svg, style, art);
  if (style === "luna") paintGloss(svg, art);
  if (style === "pixel") paintBevel(svg, art);
  if (style === "original") el("path", { d: art.lines, class: "lines" }, svg);
  if (style === "parchment") {
    // Owners show on the counters here, drawn large enough to see at this size.
    art.territories.forEach((t, i) => el("circle", { cx: t.label[0], cy: t.label[1], r: 11, class: "counter", "data-owner": (i * 7) % 3 }, svg));
  }
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

export interface Marks {
  from: TerritoryId | null; to: TerritoryId | null; targets: TerritoryId[];
  /** Whether this is an attack and not a move, and whether the rest of the map is dimmed for it. Classic shows neither. */
  attack: boolean; dim: "on" | "off" | "keep";
}

/** Square brackets around the corners of an army count. */
function brackets(box: SVGRectElement): string {
  const [x, y, w, h] = ["x", "y", "width", "height"].map((name) => Number(box.getAttribute(name)));
  const [left, top, right, bottom] = [x - 3.5, y - 3.5, x + w + 3.5, y + h + 3.5], arm = 4;
  return [[left, top, 1, 1], [right, top, -1, 1], [right, bottom, -1, -1], [left, bottom, 1, -1]]
    .map(([cx, cy, dx, dy]) => `M${cx + dx * arm} ${cy}H${cx}V${cy + dy * arm}`).join("");
}

/** Arrows from one army counter to another. Two, one on each side, if the shorter way is over the edge of the map. Without heads, the shafts are longer. */
function arrows([x1, y1]: number[], [x2, y2]: number[], headless: boolean): { shaft: string; head: string } {
  const over = Math.abs(x2 - x1) > MAP_WIDTH / 2 ? Math.sign(x2 - x1) * MAP_WIDTH : 0;
  const wide = x2 - over - x1, high = y2 - y1, long = Math.hypot(wide, high), [ux, uy] = [wide / long, high / long];
  const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  let shaft = "", head = "";
  for (const shift of over ? [0, over] : [0]) {
    // From the edge of one counter to just before the other.
    const [ax, ay, bx, by] = [x1 + shift + ux * 7, y1 + uy * 7, x1 + shift + wide - ux * 8.5, y2 - uy * 8.5];
    const [cx, cy] = [bx - ux * 6, by - uy * 6];
    shaft += `M${at(ax, ay)}L${headless ? at(bx - ux * 3, by - uy * 3) : at(cx, cy)}`;
    head += `M${at(bx, by)}L${at(cx - uy * 4, cy + ux * 4)}L${at(cx + uy * 4, cy - ux * 4)}z`;
  }
  return { shaft, head };
}

/** The same as if drawn with a pen: a little bent, shaky and uneven. All of it is an outline to fill, and looks the same each time. */
function penArrows([x1, y1]: number[], [x2, y2]: number[]): { shaft: string; head: string } {
  const over = Math.abs(x2 - x1) > MAP_WIDTH / 2 ? Math.sign(x2 - x1) * MAP_WIDTH : 0;
  const wide = x2 - over - x1, high = y2 - y1, long = Math.hypot(wide, high), [ux, uy] = [wide / long, high / long];
  // From -1 to 1, always the same for a place and a number.
  const chance = (n: number) => (Math.abs(Math.sin(x1 * 12.9898 + y2 * 78.233 + n * 37.719) * 43758.5453) % 1) * 2 - 1;
  const bend = (chance(0) < 0 ? -1 : 1) * Math.min(7, long * 0.07), start = 9.5, end = long - 9.5;
  /** A place along the arrow and to its side. */
  const at = (along: number, aside: number) => {
    const off = bend * 4 * (along / long) * (1 - along / long) + aside;
    return [x1 + ux * along - uy * off, y1 + uy * along + ux * off];
  };
  const neck = end - 6, steps = Math.max(3, Math.ceil((neck - start) / 3.5));
  const sides = [1, -1].map((side) => Array.from({ length: steps + 1 }, (_, n) => {
    const t = n / steps, sway = 0.45 * Math.sin(n * 0.9 + chance(1) * 3);
    // The pen presses down first and gets lighter.
    return at(start + (neck - start) * t, sway + side * (1.5 - 0.6 * t + 0.28 * chance(10 * n + side + 3)));
  }));
  const tip = [[0, 0.3], [-4.2, 2], [-9.2, 4.9], [-6.6, 0.4], [-8.6, -4.6], [-4, -2.1]]
    .map(([back, aside], n) => at(end + back + 0.4 * chance(n + 500), aside + 0.4 * chance(n + 600)));
  const outline = (points: number[][], shift: number) => points.map(([x, y], n) => `${n ? "L" : "M"}${(x + shift).toFixed(1)} ${y.toFixed(1)}`).join("") + "z";
  const shifts = over ? [0, over] : [0];
  return {
    shaft: shifts.map((shift) => outline([...sides[0], ...sides[1].toReversed()], shift)).join(""),
    head: shifts.map((shift) => outline(tip, shift)).join(""),
  };
}

/** How many shades march along a pixel arrow, and how many of its pixels each is long. */
const MARCH = 4, STRIDE = 3;

/** The same in the 16-Bit map's pixels of 2x2: the arrow in stretches that take turns to light up, and the outline around it. */
function pixelArrow([x1, y1]: number[], [x2, y2]: number[]): { stretches: string[]; outline: string } {
  const size = 2, over = Math.abs(x2 - x1) > MAP_WIDTH / 2 ? Math.sign(x2 - x1) * MAP_WIDTH : 0;
  const wide = x2 - over - x1, high = y2 - y1, long = Math.hypot(wide, high), [ux, uy] = [wide / long, high / long];
  // From one army count to the other, or partly under them if there is little room between.
  const gap = Math.min(12, Math.max(0, (long - 20) / 2)), end = long - gap, head = 10, neck = end - head;
  const stretches = Array.from({ length: MARCH }, () => ""), inside = new Map<string, readonly [number, number]>();
  const square = (x: number, y: number) => `M${x * size} ${y * size}h${size}v${size}h-${size}z`;
  for (const shift of over ? [0, over] : [0]) {
    const ends = [x1 + shift, x1 + shift + wide].map((x) => x / size), sides = [y1, y2].map((y) => y / size), room = 6;
    for (let y = Math.floor(Math.min(...sides)) - room; y <= Math.max(...sides) + room; y++) {
      for (let x = Math.max(0, Math.floor(Math.min(...ends)) - room); x <= Math.min(MAP_WIDTH / size - 1, Math.max(...ends) + room); x++) {
        const dx = (x + 0.5) * size - x1 - shift, dy = (y + 0.5) * size - y1;
        const along = dx * ux + dy * uy, aside = Math.abs(dy * ux - dx * uy);
        if (along < gap || along > end || aside > (along < neck ? 2.6 : (end - along) * 0.9 + 0.6)) continue;
        inside.set(`${x} ${y}`, [x, y]);
        stretches[Math.floor((along - gap) / (STRIDE * size)) % MARCH] += square(x, y);
      }
    }
  }
  const around = new Map<string, string>();
  for (const [x, y] of inside.values()) {
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      const key = `${x + dx} ${y + dy}`;
      if (!inside.has(key)) around.set(key, square(x + dx, y + dy));
    }
  }
  return { stretches, outline: [...around.values()].join("") };
}

/** A territory as it lies on the map. */
export interface Piece { path: string; box: DOMRect; label: number[]; armies: number }

export class Board {
  hovered: TerritoryId | null = null;
  readonly zoom: Zoom;
  private world: WorldMap | null = null;
  private style: MapStyle = "original";
  private art!: Art;
  private shapes: SVGPathElement[] = [];
  private labels: { box: SVGRectElement; text: SVGTextElement }[] = [];
  private names: SVGGElement[] = [];
  private shades: SVGPathElement[] = [];
  private marks!: SVGGElement;
  /** What fades in the Monochrome theme: land and marks, and the army counts above them. */
  private ghosts!: { land: SVGGElement; counts: SVGGElement };
  private readonly host: HTMLElement;
  private readonly onPress: (territory: TerritoryId | null, press: Press) => void;
  private readonly onHover: () => void;

  constructor(
    host: HTMLElement,
    onPress: (territory: TerritoryId | null, press: Press) => void,
    onHover: () => void,
    onZoom: (zoomed: boolean) => void,
  ) {
    this.host = host;
    // First, so that it can hold back clicks that end a drag.
    this.zoom = new Zoom(host, onZoom);
    this.onPress = onPress;
    this.onHover = onHover;
    const at = (e: Event): TerritoryId | null => {
      const id = (e.target as Element).getAttribute("data-territory");
      return id === null ? null : Number(id);
    };
    const modified = (e: MouseEvent, plain: Press): Press =>
      e.ctrlKey || e.metaKey ? "middle" : e.shiftKey ? "right" : plain;
    host.addEventListener("click", (e) => onPress(at(e), modified(e, "left")));
    host.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      // On a Mac, Ctrl+click arrives here instead of as a click.
      onPress(at(e), modified(e, "right"));
    });
    host.addEventListener("mousedown", (e) => e.button === 1 && e.preventDefault());
    host.addEventListener("auxclick", (e) => e.button === 1 && onPress(at(e), "middle"));
    const hover = (id: TerritoryId | null) => {
      if (id === this.hovered) return;
      this.glowAfterHover();
      this.hovered = id;
      this.onHover();
    };
    host.addEventListener("pointerover", (e) => hover(at(e)));
    host.addEventListener("pointerleave", () => hover(null));
    host.addEventListener("focusin", (e) => hover(at(e)));
    host.addEventListener("focusout", () => hover(null));
    host.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      this.onPress(at(e), "left");
    });
  }

  setStyle(style: MapStyle, world: WorldMap): void {
    this.style = style;
    if (world !== this.world) this.zoom.reset();
    this.world = world;
    this.shades = [];
    const art = this.art = artFor(style, world);
    const svg = mapSvg(style, art);
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "World map");
    if (style !== "cga" && isModern(style) || style === "pixel") el("path", { d: art.lines, class: "lines" }, svg);
    this.shapes = art.territories.map((t, i) =>
      el("path", { d: t.path, class: "territory", "data-territory": i, tabindex: 0, role: "button", "aria-label": WORLD_MAPS[world][i].name }, svg));
    if (isAtlas(style)) {
      paintEdges(svg, style, art);
      nameContinents(svg, style === "cga");
    }
    if (style === "luna") paintGloss(svg, art);
    if (style === "pixel") {
      paintBevel(svg, art);
      // What darkens the land during an attack.
      const shades = el("g", { class: "shades" }, svg);
      this.shades = [...art.territories.map((t) => t.path), art.neutral].map((d) => el("path", { d }, shades));
    }
    if (style === "original") el("path", { d: art.lines, class: "lines" }, svg);
    const land = el("g", { class: "ghosts" }, svg);
    this.marks = el("g", { class: "marks" }, svg);
    const names = el("g", { class: "names", "aria-hidden": "true" }, svg);
    this.names = art.territories.map(({ name }) => {
      const g = el("g", {}, names);
      name?.lines.forEach((line, i) => el("text", { x: name.at[0], y: name.at[1] + i * 6.6 }, g).textContent = line);
      return g;
    });
    const labels = el("g", { class: "labels" }, svg);
    this.labels = art.territories.map(() => {
      const g = el("g", {}, labels);
      return { box: el("rect", {}, g), text: el("text", {}, g) };
    });
    this.ghosts = { land, counts: el("g", { class: "ghosts" }, svg) };
    // On the map itself, so that it lines up with the dots there however far the map is zoomed in.
    if (style === "cga") el("rect", { class: "veil", width: MAP_WIDTH, height: MAP_HEIGHT }, svg);
    this.host.replaceChildren(svg);
    this.zoom.apply();
  }

  /** `s` must be on the map last given to `setStyle`. */
  render(s: GameState, marks: Marks): void {
    if (this.style !== "mono") return this.draw(s, marks);
    const lands = this.shapes.map((_, t) => this.litBy(t)), counts = this.labels.map(({ text }) => text.cloneNode(true) as Element);
    const before = [...this.marks.children];
    this.draw(s, marks);
    // One shape for each owner, as up to 40 patterned ones are slow to draw.
    const gone = lands.map((owner, t) => owner === this.litBy(t) ? null : owner);
    leaveGhost(this.ghosts.land, ["0", "1", "2"].filter((owner) => gone.includes(owner)).map((owner) =>
      this.shadeOf(gone.flatMap((was, t) => was === owner ? [t] : []), `url("#mono-${owner}")`)), 0.75, 1.5);
    // The marks are new each time, but most of them look the same. The dark edges under the arrows never glowed.
    const now = new Set([...this.marks.children].map((mark) => mark.outerHTML));
    leaveGhost(this.ghosts.land, before.filter((mark) => !mark.classList.contains("under") && !now.has(mark.outerHTML)), 0.8, 1.3);
    leaveGhost(this.ghosts.counts, counts.filter((count, t) => count.textContent && count.textContent !== this.labels[t].text.textContent && lands[t] !== null), 0.6, 1);
  }

  /** Whose pattern a territory shows now, if any. */
  private litBy(t: TerritoryId): string | null {
    const shape = this.shapes[t], owner = shape.getAttribute("data-owner");
    const dark = shape.ownerSVGElement!.classList.contains("dimmed") && !shape.classList.contains("involved");
    return owner === "none" || dark ? null : owner;
  }

  private shadeOf(territories: TerritoryId[], fill: string): SVGPathElement {
    const shade = el("path", { d: territories.map((t) => this.art.territories[t].path).join(""), class: "shade" });
    shade.style.fill = fill;
    return shade;
  }

  private glowAfterHover(): void {
    if (this.style !== "mono" || this.hovered === null) return;
    const t = this.hovered, unclaimed = this.shapes[t].getAttribute("data-owner") === "none";
    // Dark land in an attack does not light up.
    if (unclaimed || this.litBy(t) !== null) leaveGhost(this.ghosts.land, [this.shadeOf([t], "#6dffa0")], unclaimed ? 0.25 : 0.45, 1);
  }

  private draw(s: GameState, marks: Marks): void {
    const territories = territoriesOf(s);
    this.host.querySelector("svg")!.setAttribute("data-turn", String(s.currentPlayer));
    s.territories.forEach((t, i) => {
      const owner = t.owner === null ? "Unclaimed" : s.config.players[t.owner].name;
      this.shapes[i].setAttribute("data-owner", String(t.owner ?? "none"));
      this.shapes[i].setAttribute("aria-label", `${territories[i].name}, ${owner}, ${t.armies} armies`);
      this.labels[i].box.setAttribute("data-owner", String(t.owner ?? "none"));
      this.placeLabel(i, t.armies);
    });
    this.marks.replaceChildren();
    const outline = (t: TerritoryId, kind: string) =>
      el("path", { d: coast(this.style, this.art.territories[t].path), class: kind }, this.marks);
    // Their place in the round, for themes in which they blink in turn.
    marks.targets.forEach((t, i) => outline(t, "target").style.setProperty("--turn", String(i / marks.targets.length)));
    if (marks.from !== null) outline(marks.from, "from");
    if (marks.to !== null) outline(marks.to, "to");
    if (this.style === "original") return;
    this.marks.classList.toggle("attack", marks.attack);
    if (marks.attack && marks.from !== null && marks.to !== null) {
      const [start, end] = [marks.from, marks.to].map((t) => this.art.territories[t].label);
      if (this.style === "pixel") this.march(start, end);
      else this.point(start, end, marks.to);
    }
    this.dim(marks);
  }

  private march(start: number[], end: number[]): void {
    const { stretches, outline } = pixelArrow(start, end), g = el("g", { class: "arrow" }, this.marks);
    el("path", { d: outline, class: "edge" }, g);
    stretches.forEach((d, i) => el("path", { d, class: "stretch", style: `--step: ${i}` }, g));
  }

  private point(start: number[], end: number[], to: TerritoryId): void {
    const { shaft, head } = this.style === "parchment" ? penArrows(start, end) : arrows(start, end, isScreen(this.style));
    // First wider and in another colour, to stand out from the land.
    for (const kind of ["arrow under", "arrow"]) {
      const g = el("g", { class: kind }, this.marks);
      el("path", { d: shaft, class: "shaft" }, g);
      el("path", { d: head, class: "head" }, g);
      if (isScreen(this.style)) el("path", { d: brackets(this.labels[to].box), class: "lock" }, g);
    }
  }

  /** Dims all but the territories in an attack. */
  private dim({ from, to, targets, dim }: Marks): void {
    if (dim === "keep") return;
    this.host.querySelector("svg")!.classList.toggle("dimmed", dim === "on");
    if (dim === "off") return;
    this.shapes.forEach((shape, t) => {
      const involved = t === from || t === to || targets.includes(t);
      shape.classList.toggle("involved", involved);
      this.labels[t].box.parentElement!.classList.toggle("involved", involved);
      this.names[t].classList.toggle("involved", involved);
      this.shades[t]?.classList.toggle("involved", involved);
    });
  }

  pieces(s: GameState): Piece[] {
    return this.art.territories.map(({ path, label }, i) => ({ path, label, box: this.shapes[i].getBBox(), armies: s.territories[i].armies }));
  }

  private placeLabel(t: TerritoryId, armies: number): void {
    const { box, text } = this.labels[t];
    const digits = String(armies);
    if (text.textContent === digits) return;
    text.textContent = digits;
    const [x, y] = this.art.territories[t].label;
    if (this.style === "original") {
      // The original put a white box with its bottom left corner here, two characters wide.
      const width = Math.max(2, digits.length) * 5.6 + 1;
      set(box, { x, y: y - 11, width, height: 11 });
      set(text, { x: x + width / 2, y: y - 2 });
    } else if (this.style === "cga") {
      const width = digits.length * 10 + 4;
      set(box, { x: x - width / 2, y: y - 9, width, height: 18 });
      set(text, { x: x + 1, y: y + 7 });
    } else if (this.style === "pixel") {
      // The number has an outline instead of a box.
      set(text, { x: x + 1, y: y + 7 });
    } else if (this.style === "parchment") {
      const width = Math.max(14, digits.length * 5 + 6);
      set(box, { x: x - width / 2, y: y - 7, width, height: 14, rx: 7 });
      set(text, { x, y: y + 3.1 });
    } else {
      const width = Math.max(12, digits.length * 5 + 6);
      set(box, { x: x - width / 2, y: y - 6, width, height: 12, rx: 6 });
      set(text, { x, y: y + 3 });
    }
  }
}

function set(node: Element, attributes: Record<string, number>): void {
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
}
