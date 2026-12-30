// What shows an attack in most themes: a plain arrow, or dashes and brackets on old screens.
import { el } from "../../../ui/map/svg.ts";
import { MAP_WIDTH } from "../../../ui/map/types.ts";

/** Square brackets around the corners of an army count. */
function brackets(box: SVGRectElement): string {
  const [x, y, w, h] = ["x", "y", "width", "height"].map((name) => Number(box.getAttribute(name)));
  const [left, top, right, bottom] = [x - 3.5, y - 3.5, x + w + 3.5, y + h + 3.5], arm = 4;
  return [[left, top, 1, 1], [right, top, -1, 1], [right, bottom, -1, -1], [left, bottom, 1, -1]]
    .map(([cx, cy, dx, dy]) => `M${cx + dx * arm} ${cy}H${cx}V${cy + dy * arm}`).join("");
}

/** Arrows from one army counter to another. Two, one on each side, if the shorter way is over the edge of the map. Without heads, the shafts are longer. */
function arrows([x1, y1]: readonly number[], [x2, y2]: readonly number[], headless: boolean): { shaft: string; head: string } {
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

/** Draws paths twice, each with a class. First wider and in another colour, to stand out from the land. */
export function drawTwice(paths: Record<string, string>): SVGElement[] {
  return ["arrow under", "arrow"].map((kind) => {
    const g = el("g", { class: kind });
    for (const [name, d] of Object.entries(paths)) el("path", { d, class: name }, g);
    return g;
  });
}

export function drawArrow(from: readonly number[], to: readonly number[]): SVGElement[] {
  return drawTwice(arrows(from, to, false));
}

/** Their styles are in old-screens.css. */
export function drawDashes(from: readonly number[], to: readonly number[], target: SVGRectElement): SVGElement[] {
  return drawTwice({ ...arrows(from, to, true), lock: brackets(target) });
}
