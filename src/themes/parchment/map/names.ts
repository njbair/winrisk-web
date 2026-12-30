// The smooth shapes with territory names, which only this theme prints. The game draws the paper and ink.
import { smooth } from "../../shared/map/smooth-shapes.ts";
import type { MapArt, Shape } from "../../shared/map/types.ts";

/**
 * The middle of each name's first line, in territory order. | starts a new line.
 * Where space is short, the army counter moves too.
 */
const NAMES: [x: number, y: number, name: string, counter?: [x: number, y: number]][] = [
  [25.5, 70, "Alaska"], [85, 84, "Northwest Territory"], [217, 36, "Greenland"], [76, 112, "Alberta"],
  [124, 121, "Ontario"], [174, 119, "Quebec"], [100, 160, "Western US"], [138, 194, "Eastern US"],
  [84, 236, "Central|America"], [200, 248, "Venezuela"], [159, 320, "Peru"], [204, 293, "Brazil"],
  [214, 370, "Argentina"], [263, 67, "Iceland"], [306, 48, "Scandinavia"], [265, 124, "Great|Britain"],
  [262, 168, "Western|Europe"], [318.5, 127, "Northern|Europe", [318.5, 141.5]], [365.5, 162.5, "Southern|Europe"], [373.5, 93, "Ukraine"],
  [300, 246, "North Africa"], [338, 206, "Egypt", [338, 216]], [357.5, 249, "East Africa"], [338, 272, "Congo"],
  [342, 314, "South Africa"], [385, 344, "Madagascar"], [380, 190, "Middle East"], [418, 151, "Kazakhstan"],
  [431, 79, "Yamal-|Nemets"], [467, 50, "Taymyr"], [527, 56, "Yakut"], [591, 77, "Koryak", [588, 86.5]],
  [500, 113, "Buryat"], [498.5, 150, "Mongolia", [498.5, 159.5]], [566, 190, "Japan"], [473, 180, "China"],
  [434, 208, "India"], [477, 227, "Siam"], [480, 306, "Indonesia"], [552, 274, "New Guinea"],
  [516, 324, "Western|Australia", [514, 340]], [551.5, 330, "Eastern|Australia"],
];
const TRADITIONAL_NAMES: Record<number, string> = {
  27: "Afghanistan", 28: "Ural", 29: "Siberia", 30: "Yakutsk", 31: "Kamchatka", 32: "Irkutsk",
};

function named(shape: Shape, t: number, text = NAMES[t]![2]): Shape {
  const [x, y, , label = shape.label] = NAMES[t]!;
  return { ...shape, label, name: { at: [x, y], lines: text.split("|") } };
}

export const parchment: MapArt = {
  territories: smooth.territories.map((shape, t) => named(shape, t)),
  traditional: Object.fromEntries(smooth.territories.flatMap((shape, t) =>
    t in smooth.traditional || t in TRADITIONAL_NAMES
      ? [[t, named(smooth.traditional[t] ?? shape, t, TRADITIONAL_NAMES[t])]] : [])),
  neutral: smooth.neutral,
  // The route between Alaska and Koryak ends outside the frame, so that no dots show at its edges.
  lines: smooth.lines.replace("M0 ", "M-9 ").replace("L640 ", "L649 "),
};
