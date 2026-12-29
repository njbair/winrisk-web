// Small drawings: the players' icons and the dice. Their colours come from style.css.
import type { Level } from "../engine/index.ts";
import type { Die } from "./status.ts";

export function draw(tag: string, attributes: Record<string, string | number>, ...children: SVGElement[]): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, String(v));
  el.append(...children);
  return el;
}

// --- Players ---

const STRIPES: Record<Level, number> = { easy: 1, normal: 2, hard: 3 };
const LABELS = { human: "Human", easy: "Easy computer", normal: "Normal computer", hard: "Hard computer" };
const PERSON = "M12 1.2a3.8 3.8 0 1 1 0 7.6a3.8 3.8 0 1 1 0-7.6zM4.8 16.8c0-4.6 2.9-6.8 7.2-6.8s7.2 2.2 7.2 6.8z";

/** A person, or one to three chevrons for a computer's level. */
export function playerIcon(kind: "human" | Level): SVGElement {
  const shapes = kind === "human" ? [PERSON] : Array.from({ length: STRIPES[kind] }, (_, i) => chevron(i, STRIPES[kind]));
  const title = draw("title", {});
  title.textContent = LABELS[kind];
  return draw("svg", { class: "player", viewBox: "0 0 24 18", role: "img", "aria-label": LABELS[kind] },
    title, ...shapes.map((d) => draw("path", { d })));
}

/** One of `count` stripes, stacked around the middle of the icon and as wide as the person. The step leaves
 *  room for both stripes' outlines (0.7 each, in style.css), so together they make one double line. */
function chevron(i: number, count: number): string {
  const [halfWidth, rise, thickness, step] = [7.2, 3.4, 3.4, 4.1];
  const top = 9 - (rise + thickness + step * (count - 1)) / 2 + step * i;
  return `M${12 - halfWidth} ${top + rise}L12 ${top}L${12 + halfWidth} ${top + rise}v${thickness}L12 ${top + thickness}L${12 - halfWidth} ${top + rise + thickness}z`;
}

// --- Dice ---

/** Which of the 9 spots of a die each value uses, counted row by row. */
const PIPS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

export function drawDie({ value, result }: Die): SVGElement {
  return draw("svg", { class: `die ${result}`, viewBox: "0 0 26 26" },
    draw("rect", { x: 1, y: 1, width: 24, height: 24, rx: 4 }),
    ...PIPS[value].map((spot) => draw("circle", { cx: 7 + 6 * (spot % 3), cy: 7 + 6 * Math.floor(spot / 3), r: 2.5 })));
}
