// The wax seal of the Parchment theme's winner. The wax is a landscape of heights with a stamp pressed into it, lit
// from the upper left, because flat shapes with highlights look like a button.
import { SeededRng } from "../../../../engine/index.ts";

/** In units. The middle of the wax is a little up and left, which leaves room for its shadow. */
const SIZE = 100, X = 49, Y = 48.5;
/** Pixels in a unit. */
const FINE = 3.5;
const LIGHT = [-0.52, -0.6, 0.61] as const;

type Color = readonly [r: number, g: number, b: number];
const mix = (a: Color, b: Color, part: number): Color => [0, 1, 2].map((i) => a[i]! * (1 - part) + b[i]! * part) as unknown as Color;
const smooth = (from: number, to: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Draws the seal, always with the same shape. `color` is like #da2f22. */
export function paintSeal(canvas: HTMLCanvasElement, color: string): void {
  const bright = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as unknown as Color;
  canvas.width = canvas.height = SIZE * FINE;
  const c = canvas.getContext("2d")!;
  c.scale(FINE, FINE);
  const wax = document.createElement("canvas");
  wax.width = wax.height = canvas.width;
  light(wax, mix(bright, [58, 22, 14], 0.34));
  c.shadowColor = "rgb(35 18 6 / 0.6)";
  c.shadowBlur = 2.2 * FINE;
  c.shadowOffsetX = 0.9 * FINE;
  c.shadowOffsetY = 1.5 * FINE;
  c.drawImage(wax, 0, 0, SIZE, SIZE);
}

// --- Wax ---

/** The wax ran out unevenly, more to one side. */
const edge = (a: number): number =>
  40 + 2 * Math.sin(a - 0.9) + 1.7 * Math.sin(2 * a + 0.7) + 1.3 * Math.sin(3 * a + 2.1) + 0.9 * Math.sin(5 * a + 1) + 0.45 * Math.sin(9 * a);

/** What stands out on the stamp: a beaded border, laurels and a crown. */
function stamp(size: number): Float32Array {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.scale(FINE, FINE);
  c.translate(X, Y);
  c.rotate(-0.06); // nobody stamps quite straight
  c.fillStyle = c.strokeStyle = "#fff";
  c.lineJoin = c.lineCap = "round";
  for (let i = 0; i < 52; i++) {
    const a = i / 52 * 2 * Math.PI;
    c.beginPath();
    c.arc(28 * Math.cos(a), 28 * Math.sin(a), 0.95, 0, 7);
    c.fill();
  }
  c.lineWidth = 0.7;
  c.beginPath();
  c.arc(0, 0, 25.6, 0, 7);
  c.stroke();
  // Laurels, from the bottom up both sides.
  for (const side of [-1, 1]) {
    c.lineWidth = 0.8;
    c.beginPath();
    c.arc(0, 0, 20.5, Math.PI / 2, Math.PI / 2 - side * 1.75, side > 0);
    c.stroke();
    for (let i = 0; i < 9; i++) for (const out of [-1, 1]) {
      const a = Math.PI / 2 - side * (0.2 + i * 0.185), r = 20.5 + out * 1.9;
      c.beginPath();
      c.ellipse(r * Math.cos(a), r * Math.sin(a), 2.3, 0.85, a - side * (Math.PI / 2 - out * 0.55), 0, 7);
      c.fill();
    }
  }
  // The crown: a jewelled band, five leaves with pearls, and arches that meet under a cross.
  c.lineWidth = 0.8;
  c.stroke(new Path2D("M-12 9.500C-6 11.500 6 11.500 12 9.500M-12 5.500C-6 7.500 6 7.500 12 5.500M-12 9.500V5.500M12 9.500V5.500"));
  for (const [x, y] of [[-9, 8.4], [-4.6, 9.1], [0, 9.3], [4.6, 9.1], [9, 8.4]]) {
    c.beginPath();
    c.ellipse(x!, y!, 1.2, 0.8, 0, 0, 7);
    c.fill();
  }
  c.fill(new Path2D("M-12 5L-14-3L-9 1.500L-6.500-4.500L-3 2.500L0-5L3 2.500L6.500-4.500L9 1.500L14-3L12 5C6 7 -6 7 -12 5z"));
  c.lineWidth = 1;
  c.stroke(new Path2D("M-13.500-3.500C-12-11 -4-12.500 0-9M13.500-3.500C12-11 4-12.500 0-9M0-9V-5"));
  for (const [x, y] of [[-14, -4], [-6.5, -5.6], [6.5, -5.6], [14, -4], [0, -10]]) {
    c.beginPath();
    c.arc(x!, y!, 1.25, 0, 7);
    c.fill();
  }
  c.lineWidth = 1.2;
  c.stroke(new Path2D("M0-11V-16M-2.200-13.600H2.200"));
  const { data } = c.getImageData(0, 0, size, size);
  return Float32Array.from({ length: size * size }, (_, i) => data[i * 4 + 3]! / 255);
}

/** Averages over a square, along one axis and then the other. */
function blur(from: Float32Array, size: number, reach: number): Float32Array {
  let values = from;
  for (const [next, line] of [[1, size], [size, 1]] as const) {
    const out = new Float32Array(values.length);
    for (let l = 0; l < size; l++) {
      let sum = 0;
      for (let i = -reach; i < size; i++) {
        if (i + reach < size) sum += values[l * line + (i + reach) * next]!;
        if (i - reach - 1 >= 0) sum -= values[l * line + (i - reach - 1) * next]!;
        if (i >= 0) out[l * line + i * next] = sum / (2 * reach + 1);
      }
    }
    values = out;
  }
  return values;
}

/** Uneven values from -1 to 1, that change over about a unit. */
function unevenness(seed: number): (x: number, y: number) => number {
  const rng = new SeededRng(seed), lattice = Float32Array.from({ length: 4096 }, () => rng.int(2001) / 1000 - 1);
  const value = (x: number, y: number) => lattice[(x & 63) + (y & 63) * 64]!;
  return (x, y) => {
    const left = Math.floor(x), top = Math.floor(y), across = smooth(0, 1, x - left), down = smooth(0, 1, y - top);
    const upper = value(left, top) * (1 - across) + value(left + 1, top) * across;
    return upper * (1 - down) + (value(left, top + 1) * (1 - across) + value(left + 1, top + 1) * across) * down;
  };
}

function light(canvas: HTMLCanvasElement, color: Color): void {
  const size = canvas.width, relief = blur(blur(stamp(size), size, 1), size, 1), uneven = unevenness(7);
  const height = new Float32Array(size * size), inside = new Float32Array(size * size);
  for (let i = 0; i < height.length; i++) {
    const x = (i % size + 0.5) / FINE - X, y = (Math.floor(i / size) + 0.5) / FINE - Y;
    const r = Math.hypot(x, y), rim = edge(Math.atan2(y, x));
    inside[i] = smooth(0, 0.5, rim - r);
    // Rounded at the edge, pushed up around the stamp, and flat where that was.
    const round = Math.sqrt(Math.max(0, 1 - Math.max(0, 1 - (rim - r) / 6.5) ** 2)) * 4.2;
    const pressed = 1 - smooth(29.6, 32.4, r);
    height[i] = round + 0.7 * uneven(x / 6 + 20, y / 6 + 20) * (1 - 0.65 * pressed) + 0.16 * uneven(x / 1.3 + 9, y / 1.3 + 9)
      + 0.07 * uneven(x * 2.2 + 30, y * 2.2 + 30) - 2.6 * pressed + 1.5 * relief[i]! * pressed;
  }
  const around = blur(blur(height, size, 6), size, 6);
  const c = canvas.getContext("2d")!, picture = c.createImageData(size, size), { data } = picture;
  for (let i = 0; i < height.length; i++) {
    if (!inside[i]) continue;
    const at = (j: number) => height[j] ?? 0;
    const dx = (at(i + 1) - at(i - 1)) / 2 * FINE, dy = (at(i + size) - at(i - size)) / 2 * FINE, long = Math.hypot(dx, dy, 1);
    const lit = Math.max(0, (-dx * LIGHT[0] - dy * LIGHT[1] + LIGHT[2]) / long);
    // Half way between the light and the eye.
    const shine = Math.max(0, (-dx * LIGHT[0] - dy * LIGHT[1] + LIGHT[2] + 1) / long / Math.hypot(LIGHT[0], LIGHT[1], LIGHT[2] + 1));
    const hollow = Math.min(0, Math.max(-0.34, (at(i) - around[i]!) * 0.2));
    const x = i % size / FINE, y = i / size / FINE;
    const cloudy = 1 + 0.09 * uneven(x / 9, y / 9) + 0.05 * uneven(x * 3, y * 3);
    const shade = (0.26 + 1.12 * lit + hollow) * cloudy, gloss = 62 * shine ** 34;
    for (let k = 0; k < 3; k++) data[i * 4 + k] = color[k]! * shade + gloss * [1, 0.88, 0.76][k]!;
    data[i * 4 + 3] = 255 * inside[i]!;
  }
  c.putImageData(picture, 0, 0);
}
