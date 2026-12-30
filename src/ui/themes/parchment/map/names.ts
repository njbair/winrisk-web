// The smooth shapes with territory names, which only this theme prints. The game draws the paper and ink.
import { WORLD_MAPS } from "../../../../engine/index.ts";
import { smooth } from "../../shared/map/smooth-shapes.ts";
import type { MapArt, Shape } from "../../../map/types.ts";

/**
 * Where each name goes, in territory order: the middle of its first line, and 2 if it breaks after its first word.
 * Where space is short, the army counter moves too.
 */
const PLACES: [x: number, y: number, lines?: 1 | 2, counter?: [x: number, y: number]][] = [
  // North America
  [25.5, 70], [85, 84], [217, 36], [76, 112], [124, 121], [174, 119], [100, 160],
  [138, 194], [84, 236, 2],
  // South America
  [200, 248], [159, 320], [204, 293], [214, 370],
  // Europe
  [263, 67], [306, 48], [265, 124, 2], [262, 168, 2], [318.5, 127, 2, [318.5, 141.5]], [365.5, 162.5, 2], [373.5, 93],
  // Africa
  [300, 246], [338, 206, 1, [338, 216]], [357.5, 249], [338, 272], [342, 314], [385, 344],
  // Asia
  [380, 190], [418, 151], [431, 79, 2], [467, 50], [527, 56], [591, 77, 1, [588, 86.5]], [500, 113],
  [498.5, 150, 1, [498.5, 159.5]], [566, 190], [473, 180], [434, 208], [477, 227],
  // Australia
  [480, 306], [552, 274], [516, 324, 2, [514, 340]], [551.5, 330, 2],
];

function named(shape: Shape, t: number, name: string): Shape {
  const [x, y, lines, label = shape.label] = PLACES[t]!;
  return { ...shape, label, name: { at: [x, y], lines: lines === 2 ? name.match(/[^ -]+-?/g)! : [name] } };
}

const { winrisk, traditional } = WORLD_MAPS;

export const parchment: MapArt = {
  territories: smooth.territories.map((shape, t) => named(shape, t, winrisk[t]!.name)),
  traditional: Object.fromEntries(smooth.territories.flatMap((shape, t) =>
    t in smooth.traditional || traditional[t]!.name !== winrisk[t]!.name
      ? [[t, named(smooth.traditional[t] ?? shape, t, traditional[t]!.name)]] : [])),
  neutral: smooth.neutral,
  // The route between Alaska and Koryak ends outside the frame, so that no dots show at its edges.
  lines: smooth.lines.replace("M0 ", "M-9 ").replace("L640 ", "L649 "),
};
