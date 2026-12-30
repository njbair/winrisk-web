// The Modern themes' reward for winning: the world fades, and waves from the last conquest wash the winner's colour over it.
import { MAP_HEIGHT, MAP_WIDTH } from "./maps/types.ts";

/** Lies over the map, and lets everything through to it. The rings are here, and the territories change on the map itself. */
export const ripple = document.createElement("canvas");
ripple.id = "ripple";
ripple.hidden = true;

const UNITS_PER_SECOND = 230;
/** Seconds until each wave starts, and how strong it is. The world fades before the first. */
const WAVES = [[0.45, 1], [0.95, 0.5], [1.45, 0.28]] as const;
/** How far the waves go before they are gone. No place is further away, because the world is round. */
const REACH = Math.hypot(MAP_WIDTH / 2, MAP_HEIGHT);
/** Seconds that a territory takes to light up and to settle. Together less than the time between two waves. */
const RISE = 0.12, SETTLE = 0.36;

let frame = 0;
let changes: Animation[] = [];

export function stopRipple(): void {
  cancelAnimationFrame(frame);
  for (const change of changes) change.cancel();
  changes = [];
  ripple.hidden = true;
}

/** About 4 seconds. `places` are the middles of the territories on the whole map, and the waves start from the one at `origin`. */
export function startRipple(map: Element, places: readonly number[][], origin: number, color: string): void {
  stopRipple();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden) return;
  const [x, y] = places[origin]!;
  const faded = getComputedStyle(map.querySelector(".map")!).getPropertyValue("--faded");
  const pale = `color-mix(in srgb, ${color} 38%, ${faded})`;
  const counters = map.querySelectorAll(".labels g");
  /** Patterns cannot change gradually, so there the territories only flash and get less transparent. */
  const patterned = map.querySelector(".mono") !== null, bright = patterned ? "#a6ffc4" : "#fff";
  map.querySelectorAll(".territory").forEach((territory, i) => {
    const across = Math.abs(places[i]![0]! - x!), distance = Math.hypot(Math.min(across, MAP_WIDTH - across), places[i]![1]! - y!);
    const arrivals = WAVES.map(([start, strength]) => ({ at: start + distance / UNITS_PER_SECOND, strength }));
    const duration = arrivals.at(-1)!.at + SETTLE;
    const when = (seconds: number) => seconds / duration;
    const options = { duration: duration * 1000, easing: "linear" };
    if (patterned) {
      const first = arrivals[0]!.at;
      changes.push(territory.animate([
        { opacity: getComputedStyle(territory).opacity, offset: 0 },
        { opacity: 0.3, offset: when(0.25) },
        { opacity: 0.3, offset: when(first - RISE) },
        { opacity: 1, offset: when(first) },
        { opacity: 1, offset: 1 },
      ], options));
      for (const { at, strength } of arrivals) {
        const flash = `color-mix(in srgb, ${bright} ${100 * strength}%, ${color})`;
        changes.push(territory.animate({ fill: [flash, flash] }, { delay: (at - RISE / 2) * 1000, duration: 220 * strength }));
      }
    } else changes.push(
      territory.animate([
        { fill: getComputedStyle(territory).fill, offset: 0 }, // some are faded already, from the last attack
        { fill: pale, offset: when(0.25) },
        ...arrivals.flatMap(({ at, strength }, n) => [
          { fill: n ? color : pale, offset: when(at - RISE) },
          { fill: `color-mix(in srgb, ${bright} ${70 * strength}%, ${color})`, offset: when(at) },
          { fill: color, offset: when(at + SETTLE) },
        ]),
      ], options),
    );
    changes.push(
      counters[i]!.animate([
        { transform: "none", offset: 0 },
        ...arrivals.flatMap(({ at, strength }) => [
          { transform: "none", offset: when(at - RISE) },
          { transform: `scale(${1 + 0.45 * strength})`, offset: when(at) },
          { transform: "none", offset: when(at + SETTLE) },
        ]),
      ], options),
    );
  });

  const scale = ripple.parentElement!.clientWidth / MAP_WIDTH * Math.min(devicePixelRatio, 2);
  ripple.width = Math.round(MAP_WIDTH * scale);
  ripple.height = Math.round(MAP_HEIGHT * scale);
  ripple.hidden = false;
  const c = ripple.getContext("2d")!;
  c.scale(scale, scale);
  const start = performance.now();
  const paint = (now: number) => {
    c.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
    const seconds = (now - start) / 1000;
    for (const [begin, strength] of WAVES) {
      const radius = (seconds - begin) * UNITS_PER_SECOND;
      if (radius <= 0 || radius >= REACH) continue;
      const left = strength * (1 - radius / REACH);
      for (const over of [-MAP_WIDTH, 0, MAP_WIDTH]) {
        // A soft band in the winner's colour that trails a thin bright line.
        for (const [width, stroke, alpha] of [[22, color, 0.16], [12, color, 0.22], [5, color, 0.4], [1.8, bright, 0.95]] as const) {
          c.beginPath();
          c.arc(x! + over, y!, Math.max(0, radius - width / 2), 0, 2 * Math.PI);
          c.lineWidth = width;
          c.strokeStyle = stroke;
          c.globalAlpha = alpha * left;
          c.stroke();
        }
      }
    }
    if (seconds < WAVES.at(-1)![0] + REACH / UNITS_PER_SECOND) frame = requestAnimationFrame(paint);
    else ripple.hidden = true;
  };
  frame = requestAnimationFrame(paint);
}
