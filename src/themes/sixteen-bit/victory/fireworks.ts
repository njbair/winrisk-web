// The 16-Bit 1994 theme's reward for winning: fireworks over the darkened map, in the map's own big pixels.
import { MAP_HEIGHT, MAP_WIDTH } from "../../shared/map/types.ts";
import { animated } from "../../../ui/retro.ts";

/** One of its pixels is one of the pixel map's. */
const WIDTH = MAP_WIDTH / 2, HEIGHT = MAP_HEIGHT / 2;
/** It moves in steps, but only every third one is drawn. Ten pictures a second look like the games of the time, and are
 *  about as fast as the map breaks up on pausing. */
const STEPS_PER_SECOND = 30, STEPS_PER_PICTURE = 3;

/** Lies over the map, and lets everything through to it. */
export const fireworks = document.createElement("canvas");
fireworks.id = "fireworks";
fireworks.className = "overlay";
fireworks.hidden = true;
fireworks.width = WIDTH;
fireworks.height = HEIGHT;

/** The night gets darker in these steps, and lighter again at the end. */
const NIGHT = [0.25, 0.45, 0.65], STEPS_PER_SHADE = STEPS_PER_PICTURE;
/** What a spark goes through as it burns out: white, bright, middle and dark. */
const COLORS = {
  red: ["#fff", "#ff9c84", "#f04830", "#8c2018"],
  green: ["#fff", "#a4f08c", "#38b84c", "#186030"],
  blue: ["#fff", "#a0c8ff", "#4c80f8", "#243c98"],
  gold: ["#fff", "#fff08c", "#f8b830", "#985814"],
  pink: ["#fff", "#ffb8f0", "#e85cc8", "#84287c"],
  cyan: ["#fff", "#b0fcf4", "#38c8d0", "#186878"],
};
type Color = keyof typeof COLORS;
const COLOR_NAMES = Object.keys(COLORS) as Color[];
/** In the order of the players. */
const PLAYERS: Color[] = ["red", "green", "blue"];

interface Rocket { from: readonly [number, number]; to: readonly [number, number]; age: number; color: Color; shape: Shape }
interface Spark { x: number; y: number; dx: number; dy: number; age: number; life: number; gravity: number; color: Color; tail: [number, number][] }

const CLIMB = 24;
const between = (low: number, high: number): number => low + Math.random() * (high - low);
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

/** Each gives the sparks' directions, with 1 for the rim. */
const SHAPES = {
  ring: () => circle(36, 1),
  rings: () => [...circle(36, 1), ...circle(18, 0.5)],
  ball: () => Array.from({ length: 70 }, () => at(Math.random(), Math.sqrt(Math.random()))),
  willow: () => Array.from({ length: 34 }, (_, i) => at(i / 34, between(0.6, 1))),
  star: () => Array.from({ length: 50 }, (_, i) => {
    // Along the ten sides between its points and its notches.
    const side = Math.floor(i / 5), part = i % 5 / 5;
    const [a, b] = [side, side + 1].map((n) => at(n / 10 - 0.25, n % 2 ? 0.42 : 1.1));
    return [a![0] + (b![0] - a![0]) * part, a![1] + (b![1] - a![1]) * part] as const;
  }),
};
type Shape = keyof typeof SHAPES;
const SHAPE_NAMES = Object.keys(SHAPES) as Shape[];

function at(turn: number, distance: number): readonly [number, number] {
  return [Math.cos(turn * 2 * Math.PI) * distance, Math.sin(turn * 2 * Math.PI) * distance];
}

function circle(count: number, distance: number) {
  return Array.from({ length: count }, (_, i) => at(i / count, distance));
}

let frame = 0;

export function stopFireworks(): void {
  cancelAnimationFrame(frame);
  fireworks.hidden = true;
}

/** About 13 seconds, with the most in the winner's colour and many at once at the end. Each rocket goes up from
 *  another territory. `places` are the middles of the territories on the whole map. */
export function startFireworks(winner: number, places: readonly number[][]): void {
  stopFireworks();
  if (!animated()) return;
  const c = fireworks.getContext("2d")!;
  const own = PLAYERS[winner]!;
  const bases = places.map(([x, y]) => ({ at: [x! / 2, y! / 2] as const, order: Math.random() })).sort((a, b) => a.order - b.order);
  /** When each rocket goes up, in steps. */
  const launches: number[] = [];
  for (let t = NIGHT.length * STEPS_PER_SHADE; t < 260; t += between(8, 18)) launches.push(t);
  for (let i = 0; i < 9; i++) launches.push(285 + i * 4);

  const rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  let steps = 0, dawn = 0;

  const dot = (x: number, y: number, color: string, size = 1) => {
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), size, size);
  };
  const burst = ({ to: [x, y], color, shape }: Rocket) => {
    const speed = between(2.4, 3.9), willow = shape === "willow", second = shape === "rings" ? pick(COLOR_NAMES) : color;
    SHAPES[shape]().forEach(([dx, dy], i) => sparks.push({
      x, y, dx: dx * speed, dy: dy * speed, age: 0, life: willow ? between(50, 66) : between(30, 42), gravity: willow ? 0.09 : 0.04,
      color: willow ? "gold" : i < 36 ? color : second, tail: [],
    }));
  };

  const step = () => {
    steps++;
    while (launches.length && launches[0]! <= steps) {
      launches.shift();
      const base = bases.shift()!;
      bases.push(base);
      const [x, y] = base.at;
      rockets.push({
        from: base.at, age: 0,
        // A little to the side, but not off the map. Those from the far north have less room to climb.
        to: [Math.min(WIDTH - 25, Math.max(25, x + between(-14, 14))), Math.max(between(14, 30), y - between(45, 85))],
        color: Math.random() < 0.5 ? own : pick(COLOR_NAMES), shape: pick(SHAPE_NAMES),
      });
    }
    for (const rocket of rockets) if (++rocket.age === CLIMB) burst(rocket);
    while (rockets.length && rockets[0]!.age >= CLIMB) rockets.shift();
    for (const s of sparks) {
      s.tail.unshift([s.x, s.y]);
      s.tail.length = Math.min(s.tail.length, 4);
      s.dx *= 0.93;
      s.dy = s.dy * 0.93 + s.gravity;
      s.x += s.dx;
      s.y += s.dy;
      s.age++;
    }
    sparks = sparks.filter((s) => s.age < s.life);
    if (!launches.length && !rockets.length && !sparks.length) dawn++;
  };

  const paint = () => {
    c.clearRect(0, 0, WIDTH, HEIGHT);
    const shade = dawn ? NIGHT.length - 1 - Math.floor(dawn / STEPS_PER_SHADE) : Math.min(NIGHT.length - 1, Math.floor(steps / STEPS_PER_SHADE));
    if (shade < 0) return;
    c.fillStyle = `rgb(8 8 40 / ${NIGHT[shade]})`;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    for (const { from, to, age, color } of rockets) {
      const across = (age: number) => Math.round(from[0] + (to[0] - from[0]) * age / CLIMB);
      const height = (age: number) => to[1] + (from[1] - to[1]) * (1 - age / CLIMB) ** 2;
      for (let i = Math.min(5, age); i > 0; i--) {
        c.fillStyle = COLORS.gold[i > 3 ? 3 : i > 1 ? 2 : 1]!;
        const top = Math.round(height(age - i + 1));
        c.fillRect(across(age - i) + (i + age) % 2, top, 1, Math.max(1, Math.round(height(age - i)) - top));
      }
      dot(across(age), height(age), COLORS[color][0]!, 2);
    }
    for (const { x, y, age, life, color, tail } of sparks) {
      const left = 1 - age / life;
      if (left < 0.25 && age % 4 < 2) continue; // twinkles before it goes out
      const tone = left > 0.85 ? 0 : left > 0.55 ? 1 : left > 0.25 ? 2 : 3;
      tail.forEach(([x, y], i) => { if (i % 2) dot(x, y, COLORS[color][Math.min(3, tone + 1 + (i >> 1))]!); });
      dot(x, y, COLORS[color][tone]!, left > 0.4 ? 2 : 1);
    }
  };

  fireworks.hidden = false;
  let last = performance.now(), owed = 1;
  const run = (now: number) => {
    // After a pause, such as in another tab, it goes on where it was.
    owed = Math.min(owed + (now - last) * STEPS_PER_SECOND / 1000, 3);
    last = now;
    for (; owed >= 1; owed--) {
      step();
      if (steps % STEPS_PER_PICTURE === 0) paint();
    }
    if (dawn < NIGHT.length * STEPS_PER_SHADE) frame = requestAnimationFrame(run);
    else stopFireworks();
  };
  frame = requestAnimationFrame(run);
}
