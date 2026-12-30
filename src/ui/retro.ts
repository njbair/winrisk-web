// The 16-Bit 1994 theme's movement: text that types itself out, as in the Monochrome 1983 and CGA 1981 themes, and a map that breaks up
// into big pixels.
import { MAP_HEIGHT, MAP_WIDTH } from "../themes/shared/map/types.ts";

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Whether the theme may move now. */
export const animated = (): boolean => ["pixel", "mono", "cga"].includes(document.documentElement.dataset.map!) && !calm.matches && !document.hidden;

// --- Typing ---

// Not in a style file, because the build tool does not know highlights.
if ("highlights" in CSS) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync("::highlight(untyped) { color: transparent; }");
  document.adoptedStyleSheets.push(sheet);
}

let typing: ReturnType<typeof setInterval> | undefined;
let typed = 0;

/** Sets the texts of these elements, which type themselves out from the first letter that changed.
 *  The whole text is there at once, for screen readers and so that nothing moves. A highlight hides what is
 *  not typed yet. Browsers without highlights show it all. */
export function say(...lines: [element: HTMLElement, text: string][]): void {
  const before = lines.map(([element]) => element.textContent!);
  if (lines.every(([, text], i) => text === before[i])) return;
  let same = 0;
  const old = before.join("\n"), whole = lines.map(([, text]) => text).join("\n");
  while (same < whole.length && whole[same] === old[same]) same++;
  typed = typing === undefined ? same : Math.min(typed, same);
  stopTyping();
  lines.forEach(([element, text], i) => { if (text !== before[i]) element.textContent = text; });
  if (!animated() || !("highlights" in CSS)) return;
  const step = () => {
    let start = 0;
    const hidden: Range[] = [];
    for (const [element, text] of lines) {
      const from = Math.max(0, typed - start);
      if (from < text.length) {
        const range = new Range();
        range.setStart(element.firstChild!, from);
        range.setEnd(element.firstChild!, text.length);
        hidden.push(range);
      }
      start += text.length + 1;
    }
    if (!hidden.length || !animated()) return stopTyping();
    CSS.highlights.set("untyped", new Highlight(...hidden));
    document.body.classList.add("typing");
    typed += 2;
  };
  typing = setInterval(step, 25);
  step();
}

function stopTyping(): void {
  clearInterval(typing);
  typing = undefined;
  document.body.classList.remove("typing");
  if ("highlights" in CSS) CSS.highlights.delete("untyped");
}

// --- Big pixels ---

/** In the map's own units. */
const SIZES = [3, 6, 9];

/** Lies over the map while the game is paused, and shows a snapshot of it with few pixels. SVG filters can do this
 *  to the map itself, but are very slow in some browsers. */
export const mosaic = document.createElement("canvas");
mosaic.id = "mosaic";
mosaic.className = "overlay";
mosaic.hidden = true;
const snapshot = document.createElement("canvas");
let stepping: ReturnType<typeof setTimeout> | undefined;
let shown = SIZES[0];

/** Goes through the sizes one by one, up when the game pauses and down when it goes on. The overlay that dims the map
 *  gets darker and lighter in the same steps. */
export function breakUp(map: HTMLElement, overlay: HTMLElement, paused: boolean): void {
  clearTimeout(stepping);
  const moves = animated();
  if (document.documentElement.dataset.map !== "pixel" || (!paused && (!moves || mosaic.hidden))) {
    mosaic.hidden = true;
    overlay.classList.remove("leaving");
    overlay.style.opacity = "";
    return;
  }
  if (paused) takeSnapshot(map.querySelector("svg")!);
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

/** Draws the part of the map in view, with its colours but without its fine textures. */
function takeSnapshot(svg: SVGSVGElement): void {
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
