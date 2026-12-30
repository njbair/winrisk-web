// The CGA theme's reward for winning, made of three things that such computers did: the winner's colour is poured over the
// land pixel by pixel, like BASIC's PAINT, then the whole map goes through the card's other palettes, and at last the screen
// is cleared and the picture loads again, first all even lines and then all odd ones, the order of the card's memory.
import type { Victory, VictoryScene } from "../../theme.ts";
import { addOverlay } from "../../shared/map/overlay.ts";
import { pixelsOf } from "../../shared/map/pixels.ts";
import { counter } from "../map/counter.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../shared/map/types.ts";
import { canMove } from "../../shared/motion.ts";

const SIZE = 2, ROWS = MAP_HEIGHT / SIZE;
const TICKS_PER_SECOND = 20;
/** In seconds: until the paint starts, until it goes on from a territory to its neighbours, and until a territory is full. */
const START = 0.4, NEXT = 0.4, FILL = 0.8;
/** Seconds for each palette, slow enough not to flicker, and the one before them in the usual colours. */
const STAY = 0.6;
/** Seconds that the screen is empty, and that the even or odd lines take to load. */
const EMPTY = 0.3, PASS = 1.1;

/** What black, cyan, magenta and white turn into. The card had two palettes, bright or dark, a third by a trick, and any background. */
const PALETTES = [
  ["#000000", "#55ff55", "#ff5555", "#ffff55"],
  ["#0000aa", "#55ffff", "#ff55ff", "#ffffff"],
  ["#000000", "#00aa00", "#aa0000", "#aa5500"],
  ["#0000aa", "#55ff55", "#ff5555", "#ffff55"],
  ["#000000", "#55ffff", "#ff5555", "#ffffff"],
  ["#000000", "#00aaaa", "#aa00aa", "#aaaaaa"],
] as const;

/** Four colours fix all numbers of a colour matrix, so one filter changes the palette of the whole map at once. */
function matrixFor(palette: readonly string[]): string {
  const [black, cyan, magenta, white] = palette.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255));
  return black!.map((offset, i) => {
    // Cyan is white with a third of the red, and magenta is white with a third of the green.
    const red = 1.5 * (white![i]! - cyan![i]!), green = 1.5 * (white![i]! - magenta![i]!);
    return [red, green, white![i]! - offset - red - green, 0, offset].map((n) => n.toFixed(4)).join(" ");
  }).join(" ") + " 0 0 0 1 0";
}
/** The canvas over the map, which hides what is not there yet, and the filters. Made for the first win. */
let canvas: HTMLCanvasElement | undefined;

function prepare(map: Element): HTMLCanvasElement {
  document.body.insertAdjacentHTML("beforeend", `<svg width="0" height="0" aria-hidden="true" style="position: absolute">${PALETTES.map((palette, i) =>
    `<filter id="palette-${i}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feColorMatrix values="${matrixFor(palette)}"/></filter>`).join("")}</svg>`);
  const palettes = addOverlay(map, "palettes");
  palettes.width = MAP_WIDTH;
  palettes.height = MAP_HEIGHT;
  return palettes;
}

let frame = 0;
let changes: Animation[] = [];
let picture: SVGElement | null = null;

function stop(): void {
  cancelAnimationFrame(frame);
  for (const change of changes) change.cancel();
  changes = [];
  picture?.style.removeProperty("filter");
  picture = null;
  if (canvas) canvas.hidden = true;
}

/** A territory's pixels in the order in which they are painted, and when that starts. */
interface Pour { pixels: [x: number, y: number][]; start: number; done: number }

/** About 11 seconds. The paint starts in the last conquest and spreads to its neighbours. */
function start({ map, last: origin, pieces, adjacent, winner }: VictoryScene): void {
  stop();
  if (!canMove()) return;
  const palettes = canvas ??= prepare(map);

  const steps = pieces.map((_, t): number => t === origin ? 0 : -1);
  for (const queue = [origin]; queue.length;) {
    const from = queue.shift()!;
    steps.forEach((step, t) => {
      if (step >= 0 || !adjacent(from, t)) return;
      steps[t] = steps[from]! + 1;
      queue.push(t);
    });
  }
  const pours = pieces.map(({ path, label }, t): Pour => {
    const pixels = pixelsOf(path).flatMap((row, y) => row.flatMap((inside, x): [number, number][] => inside ? [[x, y]] : []));
    // Line by line, up and down in turn from the army count.
    const middle = Math.round(label[1]! / SIZE), far = ([, y]: [number, number]) => Math.abs(y - middle);
    pixels.sort((a, b) => far(a) - far(b) || a[1] - b[1] || a[0] - b[0]);
    return { pixels, start: START + steps[t]! * NEXT, done: 0 };
  });
  const painted = Math.max(...pours.map(({ start }) => start)) + FILL;
  const switching = painted + STAY, clearing = switching + PALETTES.length * STAY, loading = clearing + EMPTY, over = loading + 2 * PASS;

  picture = map.querySelector<SVGElement>(".map")!;
  // The arrow of the last attack would lie over the unpainted land.
  const marks = map.querySelector(".marks");
  if (marks) changes.push(marks.animate({ opacity: [0, 0] }, over * 1000));

  const c = palettes.getContext("2d")!;
  c.clearRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
  const dot = (x: number, y: number, fill: string) => {
    c.fillStyle = fill;
    c.fillRect(x * SIZE, y * SIZE, SIZE, SIZE);
  };
  // Holes for the army counts, so that they can be read. The box has an edge that is half outside.
  const holes = pieces.map(({ label, armies }) => {
    const { x, y, width, height } = counter(label, String(armies).length).box;
    return [x - 1, y - 1, width + 2, height + 2] as const;
  });
  const cutHoles = () => { for (const hole of holes) c.clearRect(...hole); };
  // The same checkerboard as unclaimed land.
  for (const { pixels } of pours) for (const [x, y] of pixels) dot(x, y, (x + y) % 2 ? "#5ff" : "#f5f");
  cutHoles();
  palettes.hidden = false;

  // The third player's colour is white already.
  const wet = winner === 2 ? "#000" : "#fff";
  let last: [number, number][] = [], palette = -1, lines = 0, dry = false, empty = false;
  /** Shows the map as it is at a time. Ticks can be left out, but not go back. */
  const paint = (time: number) => {
    if (!dry) {
      // What the paint just reached is bright for one tick.
      for (const [x, y] of last) c.clearRect(x * SIZE, y * SIZE, SIZE, SIZE);
      last = pours.flatMap((pour) => {
        const from = pour.done;
        pour.done = Math.round(pour.pixels.length * Math.min(1, Math.max(0, (time - pour.start) / FILL)));
        return pour.pixels.slice(from, pour.done);
      });
      for (const [x, y] of last) dot(x, y, wet);
      cutHoles();
      dry = time >= painted && !last.length;
    }
    if (time < switching) return;
    if (time < clearing) {
      const now = Math.floor((time - switching) / STAY + 1e-6);
      if (now !== palette) picture!.style.filter = `url("#palette-${palette = now}")`;
      return;
    }
    if (!empty) {
      empty = true;
      picture!.style.removeProperty("filter");
      c.fillStyle = "#000";
      c.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
    }
    const loaded = Math.min(ROWS, Math.floor((time - loading) / (2 * PASS) * ROWS));
    for (; lines < loaded; lines++) {
      const line = lines < ROWS / 2 ? 2 * lines : 2 * (lines - ROWS / 2) + 1;
      c.clearRect(0, line * SIZE, MAP_WIDTH, SIZE);
    }
  };

  // Does nothing but tell the time.
  const clockwork = palettes.animate({ opacity: [1, 1] }, { duration: over * 1000, fill: "forwards" });
  changes.push(clockwork);
  let shown = -1;
  const run = () => {
    if (clockwork.playState === "finished") return stop();
    const tick = Math.floor(Number(clockwork.currentTime ?? 0) / 1000 * TICKS_PER_SECOND + 1e-6);
    if (tick !== shown) paint((shown = tick) / TICKS_PER_SECOND);
    frame = requestAnimationFrame(run);
  };
  frame = requestAnimationFrame(run);
}

export const victory: Victory = { start, stop };
