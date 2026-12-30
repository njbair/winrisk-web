// For maps in large pixels.
import { MAP_HEIGHT, MAP_WIDTH } from "../../../map/types.ts";

/** The path of one 2x2 pixel, counted in such pixels. */
export const square = (x: number, y: number): string => `M${x * 2} ${y * 2}h2v2h-2z`;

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
