// The Monochrome and CGA themes' reward for winning: the map is a wireframe, or dotted in CGA, and a targeting cursor goes from one of the winner's
// last conquests to the next, locks on to each and fills it in. After the last one the whole map comes back.
import type { Piece } from "./board.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "./maps/types.ts";

/** Lies over the map, and lets everything through to it. The territories change on the map itself. */
export const targeting = document.createElement("canvas");
targeting.id = "targeting";
targeting.hidden = true;

/** The colours, how a territory looks before its turn, the width of a digit in the army counts, and how
 *  bright the cursor still is where it was some ticks ago, the oldest first. */
const LOOKS = {
  mono: { DARK: "#020a04", FAINT: "#1b6b35", DIM: "#25944a", BRIGHT: "#6dffa0", unlit: { fill: "#020a04", stroke: "#25944a" }, digit: 5, ghosts: [0.08, 0.15, 0.25, 0.4] },
  cga: { DARK: "#000", FAINT: "#fff", DIM: "#f5f", BRIGHT: "#fff", unlit: { fill: `url("#cga-none")`, stroke: "none" }, digit: 10, ghosts: [] },
};
type Look = Omit<(typeof LOOKS)["mono"], "ghosts"> & { ghosts: readonly number[] };
/** Such screens did not move smoothly. */
const TICKS_PER_SECOND = 20;
/** In seconds. The cursor stays for less time on each territory the more there are. */
const STAY = [0.4, 0.6] as const, ALL_STAYS = 6, LAST_STAY = 1.1, BLINK = 0.1;
const UNITS_PER_SECOND = 480, SHORTEST_TRIP = 0.15;
/** From the middle of the cursor to its brackets, while it moves and when it is locked on. */
const OPEN = 17, LOCKED = 10.5;

let frame = 0;
let changes: Animation[] = [];

export function stopTargeting(): void {
  cancelAnimationFrame(frame);
  for (const change of changes) change.cancel();
  changes = [];
  targeting.hidden = true;
}

/** The way to a stop. The world is round, so x can leave the map to go the shorter way, and goes on from there. */
interface Leg { from: [number, number]; to: [number, number]; start: number; arrival: number; end: number }

/** About 10 seconds, or a few more for long ways. `stops` are the territories on the way, and `pieces` all of them. */
export function startTargeting(map: Element, stops: readonly number[], pieces: readonly Piece[], theme: keyof typeof LOOKS): void {
  stopTargeting();
  const look = LOOKS[theme], { BRIGHT, unlit } = look;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden || !stops.length) return;

  /** Seconds, up to a whole tick, so that the cursor is there when a territory lights up. */
  const whole = (seconds: number) => Math.ceil(seconds * TICKS_PER_SECOND - 1e-6) / TICKS_PER_SECOND;
  const stay = whole(Math.min(STAY[1], Math.max(STAY[0], ALL_STAYS / stops.length)));
  let at: [number, number] = [MAP_WIDTH / 2, MAP_HEIGHT / 2], clock = 0.3;
  const legs = stops.map((stop, i): Leg => {
    const [x, y] = pieces[stop]!.label as [number, number], from = at, across = x - from[0];
    at = [from[0] + across - Math.round(across / MAP_WIDTH) * MAP_WIDTH, y];
    const start = clock, arrival = whole(start + Math.max(SHORTEST_TRIP, Math.hypot(at[0] - from[0], y - from[1]) / UNITS_PER_SECOND));
    clock = arrival + (i === stops.length - 1 ? LAST_STAY : stay);
    return { from, to: at, start, arrival, end: clock };
  });
  const filled = clock, over = filled + 5 * BLINK;

  const during = (element: Element, colours: { fill: string; stroke?: string }, from: number, to: number) => {
    const still = Object.fromEntries(Object.entries(colours).map(([name, value]) => [name, [value, value]]));
    changes.push(element.animate(still, { delay: from * 1000, duration: (to - from) * 1000 }));
  };
  const blink = (element: Element, from: number, times: number) => {
    for (let n = 0; n < times; n++) {
      during(element, { fill: BRIGHT }, from + 2 * n * BLINK, from + (2 * n + 1) * BLINK);
      if (n < times - 1) during(element, unlit, from + (2 * n + 1) * BLINK, from + (2 * n + 2) * BLINK);
    }
  };
  map.querySelectorAll(".territory").forEach((territory, t) => {
    const first = stops.indexOf(t);
    during(territory, unlit, 0, first < 0 ? filled : legs[first]!.arrival);
    stops.forEach((stop, i) => { if (stop === t) blink(territory, legs[i]!.arrival, i === stops.length - 1 ? 4 : 2); });
    blink(territory, filled, 3);
  });
  // The outlines of the last attack would give the end away.
  const marks = map.querySelector(".marks");
  if (marks) changes.push(marks.animate({ opacity: [0, 0] }, filled * 1000));

  const scale = targeting.parentElement!.clientWidth / MAP_WIDTH * Math.min(devicePixelRatio, 2);
  targeting.width = Math.round(MAP_WIDTH * scale);
  targeting.height = Math.round(MAP_HEIGHT * scale);
  targeting.hidden = false;
  const c = targeting.getContext("2d")!;
  c.scale(scale, scale);
  // Does nothing but tell the time, so that the cursor and the territories cannot drift apart.
  const clockwork = targeting.animate({ opacity: [1, 1] }, { duration: over * 1000, fill: "forwards" });
  changes.push(clockwork);
  let painted = -1;
  const run = () => {
    if (clockwork.playState === "finished") return stopTargeting();
    const tick = Math.floor(Number(clockwork.currentTime ?? 0) / 1000 * TICKS_PER_SECOND + 1e-6);
    if (tick !== painted) paint(c, legs, pieces, (painted = tick) / TICKS_PER_SECOND, filled, look);
    frame = requestAnimationFrame(run);
  };
  frame = requestAnimationFrame(run);
}

function whereAt(legs: readonly Leg[], time: number): { now: number; leg: Leg; part: number; x: number; y: number } {
  const now = legs.findLastIndex(({ start }) => start <= time), leg = legs[Math.max(0, now)]!;
  const part = Math.min(1, Math.max(0, (time - leg.start) / (leg.arrival - leg.start)));
  return { now, leg, part, x: leg.from[0] + (leg.to[0] - leg.from[0]) * part, y: leg.from[1] + (leg.to[1] - leg.from[1]) * part };
}

function paint(c: CanvasRenderingContext2D, legs: readonly Leg[], pieces: readonly Piece[], time: number, filled: number, look: Look): void {
  const { DARK, FAINT, DIM, BRIGHT, digit } = look;
  c.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  if (time >= filled) return;
  const { now, leg, part, x, y } = whereAt(legs, time);

  // The way so far, without the one from the middle of the map to the first stop.
  if (now > 0) {
    c.beginPath();
    for (let turn = -3; turn <= 3; turn++) {
      c.moveTo(legs[0]!.to[0] + turn * MAP_WIDTH, legs[0]!.to[1]);
      for (const { to } of legs.slice(1, now)) c.lineTo(to[0] + turn * MAP_WIDTH, to[1]);
      c.lineTo(x + turn * MAP_WIDTH, y);
    }
    c.lineWidth = 4.5;
    c.strokeStyle = DARK;
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = BRIGHT;
    c.setLineDash([5, 3]);
    c.stroke();
    c.setLineDash([]);
  }
  const middle = x - Math.floor(x / MAP_WIDTH) * MAP_WIDTH;
  // The cross hairs reach the edges of the map, and stop short of the brackets.
  const locked = part === 1, since = time - leg.arrival;
  // Out and in again while it is locked on.
  const size = !locked ? OPEN : Math.floor(since / BLINK + 1e-6) % 2 ? LOCKED + 3.5 : LOCKED;
  look.ghosts.forEach((strength, i) => {
    const then = whereAt(legs, time - (look.ghosts.length - i) / TICKS_PER_SECOND);
    if (then.x === x && then.y === y) return;
    const across = then.x - Math.floor(then.x / MAP_WIDTH) * MAP_WIDTH;
    c.globalAlpha = strength;
    c.fillStyle = DIM;
    c.fillRect(0, then.y - 0.4, MAP_WIDTH, 0.8);
    c.fillRect(across - 0.4, 0, 0.8, MAP_HEIGHT);
    for (const over of [-MAP_WIDTH, 0, MAP_WIDTH]) brackets(c, across + over, then.y, OPEN, 5, [[2.2, BRIGHT]]);
  });
  c.globalAlpha = 1;
  c.fillStyle = FAINT;
  c.fillRect(0, y - 0.4, middle - size, 0.8);
  c.fillRect(middle + size, y - 0.4, MAP_WIDTH - middle - size, 0.8);
  c.fillRect(middle - 0.4, 0, 0.8, y - size);
  c.fillRect(middle - 0.4, y + size, 0.8, MAP_HEIGHT - y - size);
  // All that goes behind the army counters, so that they can be read.
  c.globalCompositeOperation = "destination-out";
  c.beginPath();
  for (const { label: [left, top], armies } of pieces) {
    const room = Math.max(14, String(armies).length * digit + (digit > 5 ? 2 : 6)) + 2;
    if (digit > 5) c.rect(left! - room / 2, top! - 10, room, 20);
    else c.roundRect(left! - room / 2, top! - 8, room, 16, 8);
  }
  c.fill();
  c.globalCompositeOperation = "source-over";
  for (const over of [-MAP_WIDTH, 0, MAP_WIDTH]) {
    brackets(c, middle + over, y, size, 5, [[5, DARK], [2.2, BRIGHT]]);
    // A square that grows with each lock.
    const grown = Math.floor(since / 0.05 + 1e-6);
    if (locked && grown < 8) {
      const half = LOCKED + 4 + grown * 3;
      c.strokeStyle = grown < 4 ? BRIGHT : DIM;
      c.lineWidth = 1.2;
      c.strokeRect(middle + over - half, y - half, 2 * half, 2 * half);
    }
  }
}

function brackets(c: CanvasRenderingContext2D, x: number, y: number, half: number, arm: number, strokes: readonly (readonly [width: number, color: string])[]): void {
  c.beginPath();
  for (const [dx, dy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    c.moveTo(x + dx * (half - arm), y + dy * half);
    c.lineTo(x + dx * half, y + dy * half);
    c.lineTo(x + dx * half, y + dy * (half - arm));
  }
  c.lineCap = "square";
  for (const [width, color] of strokes) {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  c.lineCap = "butt";
}
