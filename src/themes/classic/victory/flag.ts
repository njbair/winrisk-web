// The Classic 1992 theme's reward for winning, as small as in a Windows game of its time: a flag in the winner's colour is
// planted on the last conquest. It waves for a while in four pictures, and then stays there until the next game.
import type { Piece, Victory, VictoryScene } from "../../theme.ts";
import { counter } from "../map/counter.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../shared/map/types.ts";
import { calm } from "../../shared/motion.ts";

/** Pictures per second, how many there are, and how long they go around, in seconds. */
const SPEED = 5, PICTURES = 4, WAVING = 5;
/** The whole drawing and its cloth, in the original map's pixels. The pole is at the left. */
const WIDTH = 28, HEIGHT = 32, LONG = 23, HIGH = 14;

let timer: ReturnType<typeof setInterval> | undefined;
let flag: SVGGElement | null = null;

/** The flag stays, but no longer moves. */
function stop(): void {
  clearInterval(timer);
}

function clear(): void {
  flag?.remove();
  flag = null;
}

/** One picture as a path for each colour. */
function picture(n: number, color: string): string {
  const paths: Record<string, string> = {};
  const dot = (x: number, y: number, fill: string, high = 1) => paths[fill] = (paths[fill] ?? "") + `M${x} ${y}h1v${high}h-1z`;
  // A pole with a gold knob.
  for (const [x, y, high, fill] of [[0, 4, 28, "#000"], [1, 4, 27, "#c0c0c0"], [2, 4, 28, "#808080"], [3, 4, 28, "#000"], [1, 31, 1, "#000"], [2, 31, 1, "#000"],
    [0, 1, 3, "#000"], [1, 0, 1, "#000"], [2, 0, 1, "#000"], [1, 1, 3, "#ff0"], [2, 1, 3, "#808000"], [3, 1, 3, "#000"]] as const) dot(x, y, fill, high);
  const dark = `color-mix(in srgb, ${color} 65%, #000)`;
  for (let x = 0; x < LONG; x++) {
    const phase = 2 * Math.PI * (x / 15 - n / PICTURES);
    // The pole holds one end still. Where the cloth falls away, it is in the shade.
    const top = 5 + Math.round(2 * Math.min(1, x / 8) * Math.sin(phase)), shade = Math.cos(phase) > 0.35;
    if (x === LONG - 1) dot(4 + x, top, "#000", HIGH);
    else {
      dot(4 + x, top, "#000");
      dot(4 + x, top + HIGH - 1, "#000");
      // Quarters, so that it shows on land in the same colour.
      const half = HIGH / 2, first = x < (LONG - 1) / 2;
      const [colour, white] = shade ? [dark, "#c0c0c0"] : [color, "#fff"];
      dot(4 + x, top + 1, first ? colour : white, half - 1);
      dot(4 + x, top + half, first ? white : colour, half - 1);
    }
  }
  return `<g ${n ? `visibility="hidden"` : ""}>${Object.entries(paths).map(([fill, d]) => `<path style="fill: ${fill}" d="${d}"/>`).join("")}</g>`;
}

/** The top left corner of the flag, next to the army count at `t`, where it covers the fewest others. */
function placeFor(t: number, pieces: readonly Piece[]): [x: number, y: number] {
  const boxes = pieces.map(({ label, armies }) => {
    const { x, y, width, height } = counter(label, String(armies).length).box;
    return [x, y, x + width, y + height] as const;
  });
  const [left, top, right, bottom] = boxes[t]!;
  const covered = ([x, y]: readonly [number, number]) => x < 0 || y < 0 || x + WIDTH > MAP_WIDTH || y + HEIGHT > MAP_HEIGHT ? Infinity
    : boxes.filter((box) => x < box[2] && x + WIDTH > box[0] && y < box[3] && y + HEIGHT > box[1]).length;
  const places = ([[left + 4, top - HEIGHT], [right + 1, bottom - HEIGHT], [left - 5, bottom - HEIGHT], [left + 4, bottom + 1], [left - WIDTH - 1, bottom - HEIGHT], [right + 1, top]] as const)
    .map(([x, y]) => [Math.round(x), Math.round(y)] as const);
  return [...places.reduce((best, place) => covered(place) < covered(best) ? place : best)];
}

/** Does nothing if the flag is on this map already. */
function plant({ map, last, pieces, color }: VictoryScene, wave: boolean): void {
  if (flag && map.contains(flag)) return;
  stop();
  clear();
  flag = document.createElementNS("http://www.w3.org/2000/svg", "g");
  flag.setAttribute("class", "flag");
  flag.setAttribute("aria-hidden", "true");
  flag.setAttribute("transform", `translate(${placeFor(last, pieces).join(" ")})`);
  flag.innerHTML = Array.from({ length: PICTURES }, (_, n) => picture(n, color)).join("");
  map.querySelector(".map")!.append(flag);
  if (!wave || calm()) return;
  const pictures = [...flag.children];
  let shown = 0;
  timer = setInterval(() => {
    pictures[shown % PICTURES]!.setAttribute("visibility", "hidden");
    pictures[++shown % PICTURES]!.setAttribute("visibility", "visible");
    if (shown >= WAVING * SPEED) stop();
  }, 1000 / SPEED);
}

export const victory: Victory = {
  start: (scene) => plant(scene, true),
  stop,
  rest: (scene) => { if (scene.onBoard) plant(scene, false); },
  clear,
};
