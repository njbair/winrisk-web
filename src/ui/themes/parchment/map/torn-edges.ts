// The torn edges of the paper: strips in the page's colour that cover the edges of the map.
import { SeededRng } from "../../../../engine/index.ts";
import type { MapScene } from "../../theme.ts";
import { el } from "../../../map/svg.ts";
import { MAP_HEIGHT as H, MAP_WIDTH as W } from "../../../map/types.ts";

/** One torn side, `length` long: how far along each point is, and how deep. Always the same for a seed. */
export function tear(length: number, seed: number): [along: number, depth: number][] {
  const rng = new SeededRng(seed);
  const between = (low: number, high: number) => low + rng.int(101) / 100 * (high - low);
  const points: [number, number][] = [];
  for (let x = 3; x < length - 6; x += between(2, 8)) {
    points.push([x, between(0.4, 1.7)]);
    // Now and then a deeper nick.
    if (rng.int(7) === 0) {
      points.push([x += between(0.6, 1.6), between(2.4, 3.8)]);
      points.push([x += between(0.6, 2), between(0.5, 1.5)]);
    }
  }
  return points;
}

/** The outline of the paper. `depth` makes the tears deeper, and `sides` is false to tear only the top and bottom. */
function outline(depth: number, sides: boolean): string {
  const top = tear(W, 1).map(([x, d]) => [x, d * depth]);
  const bottom = tear(W, 3).map(([x, d]) => [W - x, H - d * depth]);
  const right = sides ? tear(H, 2).map(([y, d]) => [W - d * depth, y]) : [[W + 9, 0], [W + 9, H]];
  const left = sides ? tear(H, 4).map(([y, d]) => [d * depth, H - y]) : [[-9, H], [-9, 0]];
  return "M" + [...top, ...right, ...bottom, ...left].map(([x, y]) => `${x!.toFixed(1)} ${y!.toFixed(1)}`).join("L") + "z";
}

/** One for the sidebar layout, and one for narrow screens, where the map fills the width and is smaller. */
export function addTornEdges({ board }: MapScene): void {
  if (board.querySelector(".torn")) return;
  board.append(...[["all-sides", outline(1, true)], ["top-and-bottom", outline(1.6, false)]].map(([name, paper]) => {
    const svg = el("svg", { class: `torn ${name}`, viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", "aria-hidden": "true" });
    el("path", { class: "page", d: `M-20 -20H${W + 20}V${H + 20}H-20z${paper}` }, svg);
    el("path", { class: "edge-shade", d: paper }, svg);
    el("path", { class: "edge", d: paper }, svg);
    return svg;
  }));
}

export function removeTornEdges({ board }: MapScene): void {
  for (const edges of board.querySelectorAll(".torn")) edges.remove();
}
