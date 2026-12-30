import { drawTwice } from "../../shared/map/arrows.ts";
import { wayBetween } from "../../shared/map/round-world.ts";

/** An arrow from one army counter to another, as if drawn with a pen: a little bent, shaky and uneven. All of it is an
 *  outline to fill, and looks the same each time. Two, one on each side, if the shorter way is over the edge of the map. */
function penArrows(from: readonly number[], to: readonly number[]): { shaft: string; head: string } {
  const [x1, y1] = from, [, y2] = to, { long, ux, uy, shifts } = wayBetween(from, to);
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
  return {
    shaft: shifts.map((shift) => outline([...sides[0], ...sides[1].toReversed()], shift)).join(""),
    head: shifts.map((shift) => outline(tip, shift)).join(""),
  };
}

export function drawArrow(from: readonly number[], to: readonly number[]): SVGElement[] {
  return drawTwice(penArrows(from, to));
}
