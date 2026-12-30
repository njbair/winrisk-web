import { el } from "../../shared/map/svg.ts";
import { MAP_WIDTH } from "../../shared/map/types.ts";

/** How many shades march along a pixel arrow, and how many of its pixels each is long. */
const MARCH = 4, STRIDE = 3;

/** An arrow in the map's pixels of 2x2, from one army count to another. Two, one on each side, if the shorter way is over
 *  the edge of the map. The arrow is in stretches that take turns to light up, and the outline around it. */
function pixelArrow([x1, y1]: readonly number[], [x2, y2]: readonly number[]): { stretches: string[]; outline: string } {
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

export function drawArrow(from: readonly number[], to: readonly number[]): SVGElement[] {
  const { stretches, outline } = pixelArrow(from, to), g = el("g", { class: "arrow" });
  el("path", { d: outline, class: "edge" }, g);
  stretches.forEach((d, i) => el("path", { d, class: "stretch", style: `--step: ${i}` }, g));
  return [g];
}
