// What old sea charts have in their empty waters: a compass rose with its lines, pirate ships and sea creatures.
// Drawn for this project, in ink, for the Parchment theme. Only for show.
import { MAP_HEIGHT, MAP_WIDTH } from "../../shared/map/types.ts";

type Point = [x: number, y: number];
const f = (n: number): string => String(Math.round(n * 100) / 100);
const at = ([x, y]: Point): string => `${f(x)} ${f(y)}`;
const path = (kind: string, d: string): string => `<path class="${kind}" d="${d}"/>`;
/** Places a drawing. Its lines come out equally thick at any size. */
const put = (x: number, y: number, size: number, drawing: string): string =>
  `<g transform="translate(${x} ${y}) scale(${size})" stroke-width="${f(0.7 / size)}">${drawing}</g>`;

// --- The compass ---

const ROSE: Point = [76, 338];
const polar = (turn: number, r: number): Point => [r * Math.sin(turn * 2 * Math.PI), -r * Math.cos(turn * 2 * Math.PI)];

/** A star of narrow points, each with one half in ink. */
function star(points: number, offset: number, length: number, waist: number, ink = "dark"): string {
  let light = "", dark = "";
  for (let i = 0; i < points; i++) {
    const turn = i / points + offset, tip = at(polar(turn, length)), side = 0.5 / points;
    light += `M0 0L${at(polar(turn - side, waist))}L${tip}z`;
    dark += `M0 0L${at(polar(turn + side, waist))}L${tip}z`;
  }
  return path("paper", light) + path(ink, dark);
}

function compass(): string {
  const circle = (r: number, kind = "line") => `<circle class="${kind}" r="${r}"/>`;
  let marks = "";
  for (let i = 0; i < 64; i++) marks += `M${at(polar(i / 64, 29))}L${at(polar(i / 64, i % 2 ? 30.5 : 32))}`;
  const letter = (text: string, [x, y]: Point) => `<text x="${f(x)}" y="${f(y + 2.6)}">${text}</text>`;
  return circle(32, "paper") + circle(29) + path("fine", marks) + circle(20, "fine") +
    star(16, 1 / 32, 20, 5, "red") + star(4, 1 / 8, 28, 7) + star(4, 0, 38, 7.5) +
    circle(4, "paper") + circle(1.6, "red") +
    // A lily for north.
    path("dark", "M0 -52C3 -48 3 -45 1 -41.5L4 -41.5L4 -40L-4 -40L-4 -41.5L-1 -41.5C-3 -45 -3 -48 0 -52z" +
      "M1.6 -42C2 -46 5 -49 7 -47C8.5 -45 6.5 -43 5 -44.5C5 -43 3 -42 1.6 -42zM-1.6 -42C-2 -46 -5 -49 -7 -47C-8.5 -45 -6.5 -43 -5 -44.5C-5 -43 -3 -42 -1.6 -42z") +
    letter("E", [43, 0]) + letter("S", [0, 43]) + letter("W", [-43.5, 0]);
}

/** The straight courses that such charts drew out of the compass, over all the sea. */
function courses(): string {
  let d = "";
  for (let i = 0; i < 32; i++) d += `M${at(polar(i / 32, 54))}L${at(polar(i / 32, 700))}`;
  return path("course", d);
}

// --- The ships ---

/** A line of small waves. */
const waves = (x: number, y: number, count: number): string => `M${x} ${y}` + "c3 -3.5 6 -3.5 8 0c-2 -1.5 -4 -1 -4 1".repeat(1) + "m4 -1c3 -3.5 6 -3.5 8 0c-2 -1.5 -4 -1 -4 1".repeat(count - 1);

const GALLEON = [
  // Rigging, behind everything.
  path("fine", "M56 2L38 62M56 2L74 64M56 2L85 13M85 12L99 57M85 12L72 60M85 12L118 45M31 20L13 54M31 20L42 60M31 20L56 34M99 57L118 45"),
  path("line", "M31 57V19M56 66V-8M85 61V9M95 61L119 44.5"),
  // The hull, with a high stern at the left.
  path("paper", "M11 50L34 53L36 63C50 67 66 68 79 65L81 58L99 57C98 70 91 82 85 89L25 89C17 80 13 66 11 50z"),
  path("shade", "M15.5 68C40 78 70 80 94.5 71C92 78 88 85 85 89L25 89C20 83 17 76 15.5 68z"),
  path("fine", "M12 56L34.5 59M14 63C40 72 70 74 97 65M15.5 68C40 78 70 80 94.5 71M18 75C42 84 68 85 91 78M81.5 61.5L98.5 61"),
  path("dark", "M16 57.5l3 .4v3l-3 -.5zM22 58.3l3 .4v3l-3 -.5zM28 59l3 .4v3l-3 -.5z" +
    "M30 71.5l4 1v3.4l-4 -1zM41 73.8l4 .6v3.4l-4 -.6zM52 75l4 .2v3.4l-4 -.2zM63 75l4 -.3v3.4l-4 .3zM74 73.8l4 -.8v3.4l-4 .8z"),
  path("line", "M11 50L10 45M8 45H12M8.5 45V41.5H11.5V45"),
  // Sails, full of wind from the left.
  path("paper", "M19 46L41 24C43 34 42 44 39 52C33 48 26 46 19 46z"),
  path("paper", "M41 38L70 38C76 45 76 54 71 61C61 56.5 51 56.5 41 61C46.5 54 46.5 45 41 38z"),
  path("paper", "M45 14L67 14C72 21 72 28 68 35C60 31.5 52 31.5 44 35C49 28 49 21 45 14z"),
  path("paper", "M76 38L95 38C99.5 44 99.5 50 96 55.5C89 52 83 52 76 55.5C80 50 80 44 76 38z"),
  path("paper", "M78 19L93 19C97 24 97 30 94 35C88 32 82 32 77 35C80.5 30 80.5 24 78 19z"),
  path("paper", "M100 33C104 39 110 43.5 116 45.5L101 54C103 47 102.5 40 100 33z"),
  path("shade", "M70 38C76 45 76 54 71 61L65 58.7C70 53 70 45 64 38zM67 14C72 21 72 28 68 35L63 33C66.5 28 66.5 21 62 14z" +
    "M95 38C99.5 44 99.5 50 96 55.5L91.5 53.7C95 49 95 44 90.5 38zM93 19C97 24 97 30 94 35L90 33.3C93 29 93 24 89 19zM41 24C43 34 42 44 39 52L36 50C38.5 43 39 35 38 27z"),
  path("fine", "M50 38C55 45 55 52 51 58M59 38C64 45 64 52 60 57.5M52 14C56.5 21 56.5 27 52.5 32.5M83 38C86.5 44 86.5 49 83.5 53M84 19C87 24 87 29 84 33M27 38C32 41 36 41 41.5 39"),
  path("line", "M39 37.5H72M43 13.5H69M74.5 37.5H97M76.5 18.5H95M17 48L43 22"),
  // Pennants, and the black flag.
  path("red", "M85 9C90 6 94 11 101 7L97 10.5L101 13C94 15 90 11 85 13zM31 19C35 16 38 20 44 17L41 20L44 22C38 24 35 20 31 22.5z"),
  path("dark", "M56 -8C62 -12 68 -4 76 -8V4C68 8 62 0 56 4z"),
  `<circle class="bone" cx="66" cy="-3.6" r="2.1"/>` + path("bones", "M62 -.5L70 2.5M62 2.5L70 -.5"),
  // The sea hides the keel.
  path("water", waves(6, 90, 11) + waves(14, 94, 8) + waves(90, 86, 2)),
].join("");

// --- The sea creatures ---

type Curve = [Point, Point, Point, Point];
const along = (c: Curve, t: number): Point => {
  const u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return [0, 1].map((i) => w.reduce((sum, weight, k) => sum + weight * c[k][i], 0)) as Point;
};
const curve = (c: Curve): string => `C${at(c[1])} ${at(c[2])} ${at(c[3])}`;

/** A stretch of a serpent between two curves, with spines on the outer one and bands across the belly. */
function coil(outer: Curve, inner: Curve, spines: number): string {
  let fins = "", bands = "", scales = "";
  for (let i = 0; i < spines; i++) {
    const a = along(outer, (i + 0.1) / spines), b = along(outer, (i + 0.95) / spines);
    const out: Point = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.9, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.9];
    fins += `M${at(a)}L${at(out)}L${at(b)}z`;
  }
  for (let i = 1; i < spines * 3; i++) {
    const t = i / (spines * 3), o = along(outer, t), n = along(inner, t);
    const mix = (k: number): Point => [n[0] + (o[0] - n[0]) * k, n[1] + (o[1] - n[1]) * k];
    bands += `M${at(n)}L${at(mix(0.38))}`;
    if (i % 2) scales += `M${at(mix(0.55))}L${at(mix(0.8))}`;
  }
  const back = [...inner].reverse() as Curve;
  return path("red", fins) + path("paper", `M${at(outer[0])}${curve(outer)}L${at(back[0])}${curve(back)}z`) + path("fine", bands + scales);
}

const SERPENT = [
  coil([[32, 52], [36, 36], [36, 26], [27, 18]].map(([x, y]) => [x + 12, y]) as Curve, [[31, 52], [34, 40], [33, 31], [25, 26]], 6),
  coil([[54, 52], [54, 16], [91, 16], [91, 52]], [[67, 52], [67, 33], [78, 33], [78, 52]], 9),
  coil([[97, 52], [97, 26], [123, 26], [123, 52]], [[107, 52], [107, 39], [113, 39], [113, 52]], 7),
  path("red", "M134 32C130 31 126 29 123 24C130 23 136 25 138 28C139 22 143 18 150 17C149 24 146 30 140 33z"),
  path("paper", "M127 52C129 43 132 38 134 32L140 33C138 40 136 46 136 52z"),
  // The head, looking left, with its mouth open.
  path("red", "M31 13L40 5L38 13L47 11L41 18L47 22L37 24z"),
  path("fine", "M10 21.5C4 21 1 24 -4 22M-4 22L-8 20M-4 22L-7 25"),
  path("paper", "M39 18C37 10 28 6 20 9C16 10 13 13 7 12.5C3 12.5 1 15 2 17.5C8 18.5 13 19 18 20C14 22 9 23 5 23.5C7 28 15 30 25 27C32 27 38 25 39 18z"),
  path("bone", "M5 18l1 3l1.5 -2.7zM10 18.7l1 2.8l1.5 -2.5zM8 23l1 -2.5l1.5 2.2z"),
  path("line", "M18 20C21 20.5 24 20 26 18M19.5 9.5L28.5 12.5"),
  `<circle class="dark" cx="24" cy="13.5" r="1.5"/><circle class="dark" cx="5.5" cy="14.8" r=".6"/>`,
  path("water", waves(20, 53, 4) + waves(52, 53, 5) + waves(94, 53, 6) + waves(34, 57, 4) + waves(76, 57, 4)),
].join("");

const WHALE = [
  path("line", "M62 13C62 4 58 -3 50 -3C46 -3 44 0 45 3M62 13C61 3 60 -4 61 -9M62 13C62 4 67 -3 75 -3C79 -3 81 0 80 3"),
  path("fine", "M41 5V8M49 1V4M76 1V4M84 5V8M56 -8V-5M67 -8V-5"),
  path("paper", "M86 41C90 22 71 9 50 13C36 16 31 27 23 25C18 24 17 19 18 14C24 12 28 8 30 2C23 1 17 4 14 10C9 6 3 5 -3 7C0 13 7 16 13 14C8 22 8 34 22 41z"),
  path("shade", "M13 14C8 22 8 34 22 41H86C87 37 87 34 86.5 31C74 40 58 38 46 34C34 31 22 35 17 27C13 22 14 18 13 14z"),
  path("fine", "M28 34V40M34 33V40M40 34V40M46 35V40M66 37V40.5M71 37V40.5M76 36V40.5M81 34.5V40.5M20 6C17 8 16 10 15.5 12M4 9C8 10 11 11 13 13"),
  path("line", "M87.5 34C82 28 74 28 66 35"),
  path("bone", "M68.5 33.2l1 -4.5l2.2 2.8zM73.5 30.7l1.5 3.6l1.5 -4zM78.5 29.8l1.3 3.8l1.7 -3.2zM83 31l2.5 -4l.8 6z"),
  path("paper", "M62 41C58 36 54 31 49 29C49 34 50 38 52 41z"),
  `<circle class="dark" cx="73" cy="22.5" r="1.4"/>` + path("line", "M69 18.5L78 21.5M70 25C72 26 75 26 77 24.5"),
  path("water", waves(8, 42, 10) + waves(20, 46, 6)),
].join("");

const STYLE = `
  svg { opacity: 0.8; stroke-linejoin: round; stroke-linecap: round; }
  path, circle { stroke: #3a2410; fill: none; }
  .paper { fill: #ecdcb2; }
  .shade { fill: #3a2410; fill-opacity: 0.28; stroke: none; }
  .dark { fill: #3a2410; }
  .red { fill: #a4482c; }
  .bone { fill: #f8efd6; }
  .bones { stroke: #f8efd6; }
  .fine { stroke-opacity: 0.6; }
  .course { stroke-opacity: 0.34; }
  text { fill: #3a2410; stroke: none; font: 700 8px "Palatino Linotype", Palatino, Georgia, serif; text-anchor: middle; }`;

/** Lies under the land. A separate picture, so that browsers draw its many lines only once. */
export const VOYAGE = "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}"><style>${STYLE}</style>` +
  put(ROSE[0], ROSE[1], 1, courses() + compass()) +
  put(240, 335, 0.66, GALLEON) +
  put(203, 138, 0.36, GALLEON) +
  put(396, 353, 0.62, SERPENT) +
  put(506, 393, 0.6, WHALE) +
  "</svg>");
