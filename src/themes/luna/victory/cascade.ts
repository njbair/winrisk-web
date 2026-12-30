// The Luna 2001 theme's reward for winning: the territories leap off the map one by one, bounce across it and leave
// trails, like the playing cards in the card games of the time.
import type { Piece } from "../../theme.ts";
import { standardCounter } from "../../shared/map/counter.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../shared/map/types.ts";

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Lies over the map, and lets everything through to it. */
export const cascade = document.createElement("canvas");
cascade.id = "cascade";
cascade.className = "overlay";
cascade.hidden = true;

/** The steps are the same on every screen, so that the trails are too. */
const STEPS_PER_SECOND = 60, STEPS_PER_PIECE = 20;
const GRAVITY = 0.35, BOUNCE = 0.82;
/** Room around a piece for its outline. */
const EDGE = 1;

interface Flight { picture: HTMLCanvasElement; x: number; y: number; width: number; height: number; dx: number; dy: number }

let frame = 0;
let ending: ReturnType<typeof setTimeout> | undefined;

export function stopCascade(): void {
  cancelAnimationFrame(frame);
  clearTimeout(ending);
  cascade.hidden = true;
}

/** Sends off every piece, in a random order, from its place on the whole map. Afterwards the trails fade away. */
export function startCascade(pieces: readonly Piece[], color: string): void {
  stopCascade();
  if (calm.matches) return;
  cascade.hidden = false;
  cascade.classList.remove("fading");
  const { width } = cascade.getBoundingClientRect();
  if (!width) return stopCascade();
  const scale = (width / MAP_WIDTH) * Math.min(devicePixelRatio, 2);
  cascade.width = Math.round(MAP_WIDTH * scale);
  cascade.height = Math.round(MAP_HEIGHT * scale);
  const c = cascade.getContext("2d")!;
  c.scale(scale, scale);

  const waiting = pieces.map((piece) => ({ piece, order: Math.random() })).sort((a, b) => a.order - b.order).map(({ piece }) => piece);
  const moving: Flight[] = [];
  let steps = 0;
  const step = () => {
    if (steps++ % STEPS_PER_PIECE === 0 && waiting.length) moving.push(launch(waiting.pop()!, color, scale));
    for (const f of moving) {
      f.dy += GRAVITY;
      f.x += f.dx;
      f.y += f.dy;
      const floor = MAP_HEIGHT - f.height;
      if (f.y > floor) {
        f.y = floor;
        f.dy *= -BOUNCE;
      }
      c.drawImage(f.picture, f.x, f.y, f.width, f.height);
    }
    for (let i = moving.length - 1; i >= 0; i--) if (moving[i].x < -moving[i].width || moving[i].x > MAP_WIDTH) moving.splice(i, 1);
  };
  let last = performance.now(), owed = 0;
  const run = (now: number) => {
    // After a pause, such as in another tab, it goes on where it was.
    owed = Math.min(owed + (now - last) * STEPS_PER_SECOND / 1000, 4);
    last = now;
    for (; owed >= 1; owed--) step();
    if (waiting.length || moving.length) frame = requestAnimationFrame(run);
    else ending = setTimeout(() => {
      cascade.classList.add("fading");
      ending = setTimeout(stopCascade, 1000);
    }, 1500);
  };
  frame = requestAnimationFrame(run);
}

function launch(piece: Piece, color: string, scale: number): Flight {
  const x = piece.box.x - EDGE, y = piece.box.y - EDGE, width = piece.box.width + 2 * EDGE, height = piece.box.height + 2 * EDGE;
  // It leaps to somewhere in the upper part of the map, so that those from the far south bounce as well as the others.
  const top = Math.min(y, Math.random() * 130);
  // Mostly toward the side with more room.
  const left = x + width / 2 > MAP_WIDTH / 2 === Math.random() < 0.8;
  const speed = 2 + Math.random() * 4;
  return { picture: draw(piece, color, scale, width, height), x, y, width, height, dx: left ? -speed : speed, dy: -Math.sqrt(2 * GRAVITY * (y - top)) };
}

/** The territory as Luna's map shows it: glossy, with a white outline and its armies. */
function draw({ path, box, label, armies }: Piece, color: string, scale: number, width: number, height: number): HTMLCanvasElement {
  const picture = document.createElement("canvas");
  picture.width = Math.ceil(width * scale);
  picture.height = Math.ceil(height * scale);
  const c = picture.getContext("2d")!, land = new Path2D(path);
  c.scale(picture.width / width, picture.height / height);
  c.translate(EDGE - box.x, EDGE - box.y);
  c.fillStyle = color;
  c.fill(land);
  const gloss = c.createLinearGradient(0, box.y, 0, box.y + box.height);
  gloss.addColorStop(0, "rgb(255 255 255 / 0.5)");
  gloss.addColorStop(0.45, "rgb(255 255 255 / 0.08)");
  gloss.addColorStop(0.55, "rgb(0 0 0 / 0)");
  gloss.addColorStop(1, "rgb(0 0 0 / 0.16)");
  c.fillStyle = gloss;
  c.fill(land);
  c.strokeStyle = "#fff";
  c.lineWidth = 1;
  c.lineJoin = "round";
  c.stroke(land);

  const digits = String(armies), { box: room, text } = standardCounter(label, digits.length);
  c.beginPath();
  c.roundRect(room.x, room.y, room.width, room.height, room.rx);
  c.fillStyle = "#0a246a";
  c.fill();
  c.lineWidth = 0.8;
  c.stroke();
  c.fillStyle = "#fff";
  c.font = '700 8.5px Tahoma, "Segoe UI", Geneva, Verdana, sans-serif';
  c.textAlign = "center";
  c.fillText(digits, text.x, text.y);
  return picture;
}
