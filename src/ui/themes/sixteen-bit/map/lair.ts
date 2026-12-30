// An island like a horned monster's head, in a ring of rocks and with a sunken ship: a nod to the
// overworld maps of the time. It is only for show, on the 16-bit map, and drawn for this project.
import { square } from "../../shared/map/pixels.ts";

/** One character per 2x2 pixel. The head is symmetrical, so this is its left half. */
const HEAD = [
  "w.......",
  "ww......",
  "ww...ggg",
  ".wwggggg",
  "..gggggg",
  ".gkkgggg",
  ".geekkgg",
  ".ggeekgg",
  ".ggsssss",
  "..gsskss",
  "..gkkkkk",
  "..gkwkkw",
  "...ggggg",
];
/** Its bow points up, and its stern is under water. */
const SHIP = [
  "....cm...",
  "b..ccm.m.",
  "bb.ccmcm.",
  ".bb..m.m.",
  ".bbbbbbm.",
  "..bbbbbbb",
  "...bbbbbb",
];
const PEAK = [".g.", "ggg", "ggg"], CRAG = [".gg.", "gggg"], ROCK = ["gg", "gg"];

/** Where each is, in the same pixels. */
const PIECES: [x: number, y: number, rows: string[]][] = [
  [108, 82, HEAD.map((row) => row + [...row].reverse().join(""))],
  [97, 96, SHIP],
  [100, 88, ROCK], [101, 81, PEAK], [106, 77, CRAG], [113, 75, PEAK], [121, 76, ROCK],
  [127, 81, CRAG], [130, 88, PEAK], [128, 95, ROCK], [120, 99, CRAG], [113, 101, PEAK],
];

const COLOURS: Record<string, string> = {
  g: "#7d7391", s: "#9b91ab", k: "#2a2038", e: "#ff8a30", w: "#f0ead0", b: "#8a5430", m: "#5c3820", c: "#fff6dc",
};

/** A path for each colour, made of squares like the map's own shapes. */
export const LAIR: [colour: string, path: string][] = Object.entries(COLOURS).map(([letter, colour]) => [
  colour,
  PIECES.map(([left, top, rows]) => rows.map((row, y) => [...row].map((c, x) =>
    c === letter ? square(left + x, top + y) : "").join("")).join("")).join(""),
]);
