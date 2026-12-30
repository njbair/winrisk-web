// The map breaks up into big pixels while the game is paused.
import type { ThemeMap } from "../../theme.ts";
import { addOverlay } from "../../shared/map/overlay.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../shared/map/types.ts";
import { canMove } from "../../shared/motion.ts";

/** In the map's own units. */
const SIZES = [3, 6, 9];

/** Lies over the map while the game is paused, and shows a snapshot of it with few pixels. SVG filters can do this
 *  to the map itself, but are very slow in some browsers. Both are made for the first pause. */
let made: { mosaic: HTMLCanvasElement; snapshot: HTMLCanvasElement } | undefined;
let stepping: ReturnType<typeof setTimeout> | undefined;
let shown = SIZES[0];

/** Goes through the sizes one by one, up when the game pauses and down when it goes on. The overlay that dims the map
 *  gets darker and lighter in the same steps. */
function set(map: HTMLElement, overlay: HTMLElement, paused: boolean): void {
  const moves = canMove();
  if (!paused && (!moves || !made || made.mosaic.hidden)) return clear(overlay);
  clearTimeout(stepping);
  const { mosaic, snapshot } = made ??= { mosaic: addOverlay(map, "mosaic"), snapshot: document.createElement("canvas") };
  if (paused) takeSnapshot(map.querySelector("svg")!, snapshot);
  const steps = !moves ? SIZES.slice(-1) : paused ? [...SIZES] : SIZES.slice(0, SIZES.indexOf(shown) + 1).reverse();
  overlay.classList.toggle("leaving", !paused);
  const step = () => {
    const size = steps.shift();
    if (size) {
      shown = size;
      overlay.style.opacity = String((SIZES.indexOf(size) + 1) / SIZES.length);
      mosaic.width = Math.round(snapshot.width / size);
      mosaic.height = Math.round(snapshot.height / size);
      const c = mosaic.getContext("2d")!;
      c.imageSmoothingEnabled = false; // takes one point of each square
      c.drawImage(snapshot, 0, 0, mosaic.width, mosaic.height);
      mosaic.hidden = false;
    } else {
      mosaic.hidden = true;
      overlay.classList.remove("leaving");
    }
    if (steps.length || (size && !paused)) stepping = setTimeout(step, 110);
  };
  step();
}

/** Shows the map as it is, at once. */
function clear(overlay: HTMLElement): void {
  clearTimeout(stepping);
  if (made) made.mosaic.hidden = true;
  overlay.classList.remove("leaving");
  overlay.style.opacity = "";
}

export const pausing: ThemeMap["pausing"] = { set, clear };

/** Draws the part of the map in view, with its colours but without its fine textures. */
function takeSnapshot(svg: SVGSVGElement, snapshot: HTMLCanvasElement): void {
  const { x, y, width, height } = svg.viewBox.baseVal;
  snapshot.width = MAP_WIDTH;
  snapshot.height = MAP_HEIGHT;
  const c = snapshot.getContext("2d")!;
  c.scale(MAP_WIDTH / width, MAP_HEIGHT / height);
  c.translate(-x, -y);
  c.textAlign = "center";
  c.miterLimit = 4;
  for (const shape of svg.querySelectorAll<SVGElement>(".sea, path, text")) {
    if (shape.closest("defs, .light, .dark")) continue;
    const style = getComputedStyle(shape), path = new Path2D(shape.getAttribute("d") ?? "");
    c.globalAlpha = Number(style.opacity);
    c.fillStyle = style.fill;
    c.strokeStyle = style.stroke;
    c.lineWidth = parseFloat(style.strokeWidth);
    const outlined = style.stroke !== "none";
    if (shape.matches("text")) {
      const at = [shape.textContent!, Number(shape.getAttribute("x")), Number(shape.getAttribute("y"))] as const;
      c.font = style.font;
      if (outlined) c.strokeText(...at);
      c.fillText(...at);
    } else if (shape.matches(".sea")) {
      c.fillRect(0, 0, MAP_WIDTH, MAP_HEIGHT);
    } else {
      if (shape.matches(".dither")) { // a checkerboard, so half as dark on average
        c.fillStyle = "#000";
        c.globalAlpha /= 2;
      }
      const opacity = c.globalAlpha;
      c.globalAlpha = opacity * Number(style.fillOpacity); // clear over land that an attack does not darken
      if (style.fill !== "none") c.fill(path);
      c.globalAlpha = opacity;
      if (outlined) c.stroke(path);
    }
  }
}
