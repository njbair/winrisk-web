// The Parchment theme's reward for winning: a quill traces the winner's last conquests, marks the final one with a red
// X, and a wax seal in the winner's colour comes down on the map.
import type { Victory, VictoryScene } from "../../theme.ts";
import { addOverlay } from "../../shared/map/overlay.ts";
import { counter } from "../map/counter.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../shared/map/types.ts";
import { calm } from "../../shared/motion.ts";
import { paintSeal } from "./seal.ts";

/** The canvas of the drawing, and the seal, which stays as long as the won game does. Made for the first win. */
let made: { route: HTMLCanvasElement; seal: HTMLCanvasElement } | undefined;

function make(map: Element): NonNullable<typeof made> {
  if (made) return made;
  const seal = document.createElement("canvas");
  seal.id = "seal";
  seal.hidden = true;
  map.after(seal);
  return made = { route: addOverlay(map, "route"), seal };
}

type Point = readonly [x: number, y: number];

/** In seconds. The drawing takes longer the longer the way is, between these limits. */
const DRAWING = [1.2, 4.8] as const, UNITS_PER_SECOND = 260;
const CROSSING = 0.6, BEFORE_SEAL = 0.25, AFTER_SEAL = 3.2, FADING = 1;
/** Frames per second, as in the cinema. The theme's transitions in ui/page.css have as many. */
const FILM = 24;
const INK = "#2e1a0a", RED = "#a8140c";

let frame = 0;
let ending: ReturnType<typeof setTimeout> | undefined;
let running = false;

/** Ends the drawing at once. The seal that was still to come is there. */
function stop(): void {
  if (!running || !made) return;
  running = false;
  cancelAnimationFrame(frame);
  clearTimeout(ending);
  made.route.hidden = true;
  made.seal.hidden = false;
}

/** The colour of the seal as it is painted now. */
let painted = "";

function melt(seal: HTMLCanvasElement, color: string): void {
  if (color !== painted) paintSeal(seal, color);
  painted = color;
}

/** The seal without the drawing. */
function rest({ map, color }: VictoryScene): void {
  if (running) return;
  const { seal } = make(map);
  melt(seal, color);
  seal.hidden = false;
}

function clear(): void {
  if (made) made.seal.hidden = true;
}

function start(scene: VictoryScene): void {
  const { map, campaign: stops, pieces, color } = scene, { route, seal } = make(map);
  stop();
  if (calm() || stops.length < 2) return rest(scene);
  route.hidden = false;
  route.classList.remove("fading");
  const { width } = route.getBoundingClientRect();
  if (!width) {
    route.hidden = true;
    return rest(scene);
  }
  running = true;
  seal.hidden = true;
  melt(seal, color);
  const scale = (width / MAP_WIDTH) * Math.min(devicePixelRatio, 2);
  route.width = Math.round(MAP_WIDTH * scale);
  route.height = Math.round(MAP_HEIGHT * scale);
  const c = route.getContext("2d")!;

  const way = trace(stops.map((t) => pieces[t]!.label as unknown as Point));
  const total = way.at(-1)!.along;
  const drawing = Math.min(DRAWING[1], Math.max(DRAWING[0], total / UNITS_PER_SECOND));
  const [goalX, goalY] = pieces[stops.at(-1)!]!.label as unknown as Point;
  const dashes = pen(way);
  // Two brush strokes, a little uneven.
  const strokes = [[-13, -12, 14, 12], [13, -14, -12, 13]].map(([fromX, fromY, toX, toY]) =>
    brush([goalX + fromX!, goalY + fromY!], [goalX + toX!, goalY + toY!], 1.2));
  const black = inkOn(c, INK), red = inkOn(c, RED);

  const paint = (time: number) => {
    const part = Math.min(1, time / drawing);
    // Starts and ends gently.
    const along = total * (part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2);
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
    c.lineCap = c.lineJoin = "round";
    for (const dash of dashes) if (dash.sections[0]!.along < along) ink(c, dash, black, along);
    // The way goes behind the army counters, so that they can be read.
    c.globalCompositeOperation = "destination-out";
    c.fillStyle = "#000";
    c.beginPath();
    for (const { label, armies } of pieces) {
      const { x, y, width, height, rx } = counter(label, String(armies).length).box;
      c.roundRect(x - 1.5, y - 1.5, width + 3, height + 3, rx + 1.5);
    }
    c.fill();
    c.globalCompositeOperation = "source-over";
    const crossing = Math.min(1, Math.max(0, (time - drawing) / CROSSING));
    strokes.forEach((stroke, i) => { if (crossing * 2 > i) ink(c, stroke, red, crossing * 2 - i); });
    if (crossing === 1) return;
    const nib = crossing ? tipOf(strokes[crossing > 0.5 ? 1 : 0]!, crossing > 0.5 ? crossing * 2 - 1 : crossing * 2) : place(way, along);
    quill(c, nib, Math.min(1, time / 0.25), Math.sin(time * 26) * 0.05);
  };

  let last = performance.now(), time = 0, shown = -1;
  const run = (now: number) => {
    // After a pause, such as in another tab, it goes on where it was.
    time += Math.min((now - last) / 1000, 0.1);
    last = now;
    const picture = Math.floor(time * FILM);
    if (picture > shown) paint(picture / FILM);
    shown = picture;
    if (picture / FILM < drawing + CROSSING) frame = requestAnimationFrame(run);
    else ending = setTimeout(() => stamp(route, seal), BEFORE_SEAL * 1000);
  };
  frame = requestAnimationFrame(run);
}

function stamp(route: HTMLCanvasElement, seal: HTMLCanvasElement): void {
  seal.hidden = false;
  // How many frames each takes.
  const drop = 7, shake = 5;
  const film = (frames: number) => ({ duration: frames * 1000 / FILM, easing: `steps(${frames})` });
  seal.animate([
    { transform: "scale(2.3)", opacity: 0, easing: "ease-in" }, { opacity: 1, offset: 0.7 }, { transform: "scale(0.93)", easing: "ease-out", offset: 0.85 },
    { transform: "none" },
  ], film(drop));
  // The table shakes, from when the seal hits it.
  seal.parentElement!.animate(
    [[0, 0], [-3, 4], [3, -2], [-2, 1], [1, -1], [0, 0]].map(([x, y]) => ({ transform: `translate(${x}px, ${y}px)` })),
    { ...film(shake), delay: (drop - 1) * 1000 / FILM },
  );
  ending = setTimeout(() => {
    route.classList.add("fading");
    ending = setTimeout(stop, FADING * 1000);
  }, AFTER_SEAL * 1000);
}

// --- The drawing ---

interface Step { x: number; y: number; along: number }

/** Bends from stop to stop. The world is round, so x can leave the map to go the shorter way, and goes on from there. */
function trace(stops: readonly Point[]): Step[] {
  let [x, y] = stops[0]!, along = 0;
  const way: Step[] = [{ x, y, along }];
  stops.slice(1).forEach(([nextX, nextY], i) => {
    const across = nextX - x, wide = across - Math.round(across / MAP_WIDTH) * MAP_WIDTH, high = nextY - y;
    const bend = i % 2 ? 0.16 : -0.16; // to one side and the other in turn
    const middle = [x + wide / 2 - high * bend, y + high / 2 + wide * bend] as const;
    const parts = Math.max(4, Math.ceil(Math.hypot(wide, high) / 5));
    for (let n = 1; n <= parts; n++) {
      const t = n / parts, before = way.at(-1)!;
      const at = [x, y].map((from, axis) => (1 - t) ** 2 * from + 2 * t * (1 - t) * middle[axis]! + t * t * (from + [wide, high][axis]!));
      along += Math.hypot(at[0]! - before.x, at[1]! - before.y);
      way.push({ x: at[0]!, y: at[1]!, along });
    }
    x += wide;
    y = nextY;
  });
  return way;
}

/** Where the way is after a length, on the map. */
function place(way: readonly Step[], length: number): Point {
  const next = way.findIndex((s) => s.along >= length);
  if (next < 1) return [way[0]!.x, way[0]!.y];
  const a = way[next - 1]!, b = way[next]!, part = (length - a.along) / (b.along - a.along || 1);
  const x = a.x + (b.x - a.x) * part;
  return [x - Math.floor(x / MAP_WIDTH) * MAP_WIDTH, a.y + (b.y - a.y) * part];
}

/** A stroke has two edges, which are rough and not quite parallel. `along` says when the pen is there. */
interface Section { along: number; left: Point; right: Point }
interface Stroke { sections: Section[]; opacity: number; drops: { along: number; x: number; y: number; size: number }[] }

const between = (low: number, high: number): number => low + Math.random() * (high - low);

/** Adds the two edges at a point, for a stroke in the direction (dx, dy). */
function section(along: number, x: number, y: number, dx: number, dy: number, half: number, rough: number): Section {
  const long = Math.hypot(dx, dy) || 1, nx = -dy / long, ny = dx / long;
  const [a, b] = [half + between(-rough, rough), half + between(-rough, rough)];
  return { along, left: [x + nx * a, y + ny * a], right: [x - nx * b, y - ny * b] };
}

/** The dashes of a pen, of uneven length and weight. */
function pen(way: readonly Step[]): Stroke[] {
  const total = way.at(-1)!.along, dashes: Stroke[] = [];
  const [slow, quick] = [between(0, 6), between(0, 6)];
  let loaded = 1; // how much ink the quill still has
  for (let start = 0; start < total; ) {
    const length = Math.min(between(5, 10), total - start), weight = between(1.05, 1.45);
    const sections: Section[] = [];
    for (let n = 0; n <= 7; n++) {
      const t = n / 7, along = start + length * t;
      const [x, y] = place(way, along), [aheadX, aheadY] = place(way, along + 0.5), [behindX, behindY] = place(way, along - 0.5);
      let dx = aheadX - behindX;
      if (Math.abs(dx) > MAP_WIDTH / 2) dx -= Math.sign(dx) * MAP_WIDTH; // over the edge of the map
      const dy = aheadY - behindY, long = Math.hypot(dx, dy) || 1;
      // The hand is not steady.
      const sway = 0.8 * Math.sin(along / 9 + slow) + 0.45 * Math.sin(along / 3.1 + quick);
      // It presses down first, and lifts off to a point.
      const half = weight * (0.75 + 0.75 * Math.exp(-((t - 0.12) ** 2) / 0.03) * loaded + 0.25 * Math.sin(Math.PI * t)) * (t > 0.8 ? 1 - (t - 0.8) * 3.4 : 1);
      sections.push(section(along, x - dy / long * sway, y + dx / long * sway, dx, dy, half, 0.22));
    }
    // A dash that crosses the edge of the map would be drawn right across it.
    const whole = sections.every((s, i) => !i || Math.abs(s.left[0] - sections[i - 1]!.left[0]) < MAP_WIDTH / 2);
    const drops = Math.random() < 0.16 * loaded ? Array.from({ length: Math.ceil(between(0, 3)) }, () => {
      const [x, y] = place(way, start);
      return { along: start, x: x + between(-6, 6), y: y + between(-6, 6), size: between(0.35, 1) };
    }) : [];
    if (whole) dashes.push({ sections, opacity: 0.76 + 0.24 * loaded, drops });
    start += length + between(2.8, 5.5);
    loaded -= 0.075;
    if (loaded < 0.1) loaded = 1; // dipped again
  }
  return dashes;
}

/** One stroke of a wide brush, that ends dry. */
function brush([fromX, fromY]: Point, [toX, toY]: Point, bend: number): Stroke {
  const dx = toX - fromX, dy = toY - fromY, long = Math.hypot(dx, dy);
  const sections = Array.from({ length: 27 }, (_, n) => {
    const t = n / 26, off = bend * Math.sin(Math.PI * t) + 0.35 * Math.sin(t * 11);
    const half = (1.7 + 1.9 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.12))) * (t > 0.85 ? 1 - (t - 0.85) * 4 : 1);
    return section(t, fromX + dx * t - dy / long * off, fromY + dy * t + dx / long * off, dx, dy, half, 0.3 + 0.5 * t);
  });
  const drops = Array.from({ length: 4 }, () => ({ along: 0.9, x: toX + between(-3, 3) + dx * 0.08, y: toY + between(-3, 3) + dy * 0.08, size: between(0.3, 0.8) }));
  return { sections, opacity: 1, drops };
}

/** Draws a stroke as far as the pen is. */
function ink(c: CanvasRenderingContext2D, { sections, opacity, drops }: Stroke, fill: CanvasPattern, along: number): void {
  const drawn = sections.filter((s) => s.along <= along);
  c.globalAlpha = opacity;
  c.fillStyle = fill;
  c.beginPath();
  for (const { left } of drawn) c.lineTo(...left);
  for (const { right } of drawn.toReversed()) c.lineTo(...right);
  c.closePath();
  for (const drop of drops) {
    if (drop.along > along) continue;
    c.moveTo(drop.x + drop.size, drop.y);
    c.ellipse(drop.x, drop.y, drop.size, drop.size * 0.8, 0, 0, 2 * Math.PI);
  }
  c.fill();
  c.globalAlpha = 1;
}

function tipOf({ sections }: Stroke, part: number): Point {
  const { left, right } = sections[Math.min(sections.length - 1, Math.floor(part * sections.length))]!;
  return [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2];
}

/** Ink that does not reach into every hollow of the paper. Its specks are half a unit of the map wide. */
function inkOn(c: CanvasRenderingContext2D, color: string): CanvasPattern {
  const size = 192, blot = document.createElement("canvas");
  blot.width = blot.height = size;
  const paper = blot.getContext("2d")!;
  paper.fillStyle = color;
  paper.fillRect(0, 0, size, size);
  const pixels = paper.getImageData(0, 0, size, size);
  for (let i = 3; i < pixels.data.length; i += 4) pixels.data[i] = 255 - (Math.random() < 0.22 ? between(40, 150) : between(0, 18));
  paper.putImageData(pixels, 0, 0);
  const pattern = c.createPattern(blot, "repeat")!;
  pattern.setTransform(new DOMMatrix([0.5, 0, 0, 0.5, 0, 0]));
  return pattern;
}

/** With notches where the barbs have split. */
const FEATHER = "M10-14C8.600-20 9.500-26 11.500-32L14-31.500L12.800-36C15-43 18-49 22-54L24.500-52.500L23.700-56.500C28-62 33-66.500 38-70C39.200-64 39-58 37.600-51.500L34.500-50.500L36.900-48.500C35.500-41 32-33 27.500-26L24-26.500L25.500-23L22.500-20.500C19-16.500 14-13.500 10-14z";
const SHAFT = "M0 0L3-6C10-24 22-48 38-70";
const BARBS = "M13.500-20L21.500-23M15-23.500L24-28M17-28L28-31.500M19.500-33L31-37M22-37.500L33-42M25-43L35.500-47M28-48L37-53M31-55L37.800-59M12.800-22L11-27M15-28L13-34M18.500-34L16-41M21-39L19.500-47M25-46L23.500-52M28-51L28-60M32-58L33.500-65";
const NIB = "M0 0L1.2-7L5.4-5.2z";

/** With its nib at a point. */
function quill(c: CanvasRenderingContext2D, [x, y]: Point, opacity: number, lean: number): void {
  const [feather, shaft, barbs, nib] = [FEATHER, SHAFT, BARBS, NIB].map((d) => new Path2D(d)) as [Path2D, Path2D, Path2D, Path2D];
  c.save();
  c.translate(x, y);
  c.rotate(lean);
  c.globalAlpha = opacity;
  c.save();
  c.translate(3, 3);
  c.fillStyle = "rgb(42 26 10 / 0.25)";
  c.fill(feather);
  c.restore();
  c.fillStyle = "#f4ead0";
  c.strokeStyle = INK;
  c.lineWidth = 0.7;
  c.fill(feather);
  c.stroke(feather);
  c.lineWidth = 0.4;
  c.stroke(barbs);
  c.lineWidth = 1.2;
  c.stroke(shaft);
  c.fillStyle = INK;
  c.fill(nib);
  c.restore();
}

export const victory: Victory = { start, stop, rest, clear };
