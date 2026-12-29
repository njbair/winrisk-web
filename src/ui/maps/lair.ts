// An island like a horned monster's head, in a ring of rocks and with a sunken ship: a nod to the
// overworld maps of the time. It is only for show, on the 16-bit map, and drawn for this project.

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

const PIECES: [x: number, y: number, rows: string[]][] = [
  [216, 164, HEAD.map((row) => row + [...row].reverse().join(""))],
  [194, 192, SHIP],
  [200, 176, ROCK], [202, 162, PEAK], [212, 154, CRAG], [226, 150, PEAK], [242, 152, ROCK],
  [254, 162, CRAG], [260, 176, PEAK], [256, 190, ROCK], [240, 198, CRAG], [226, 202, PEAK],
];

const COLOURS: Record<string, string> = {
  g: "#7d7391", s: "#9b91ab", k: "#2a2038", e: "#ff8a30", w: "#f0ead0", b: "#8a5430", m: "#5c3820", c: "#fff6dc",
};

/** A path for each colour, made of squares like the map's own shapes. */
export const LAIR: [colour: string, path: string][] = Object.entries(COLOURS).map(([letter, colour]) => [
  colour,
  PIECES.map(([left, top, rows]) => rows.map((row, y) => [...row].map((c, x) =>
    c === letter ? `M${left + x * 2} ${top + y * 2}h2v2h-2z` : "").join("")).join("")).join(""),
]);
