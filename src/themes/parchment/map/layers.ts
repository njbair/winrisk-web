// Old paper: land in the colours of its continent, names, sea routes and what sea charts have in their waters, all in ink.
import { CONTINENTS } from "../../../engine/index.ts";
import type { ThemeMap } from "../../theme.ts";
import { landOf } from "../../shared/map/continents.ts";
import { el, landPicture } from "../../shared/map/svg.ts";
import { MAP_HEIGHT, MAP_WIDTH, type Art } from "../../shared/map/types.ts";
import { drawArrow } from "./arrow.ts";
import { counter } from "./counter.ts";
import { parchment } from "./names.ts";
import { addFrame } from "./torn-edges.ts";
import { VOYAGE } from "./voyage.ts";

export const map: ThemeMap = {
  shapes: parchment,
  classes: ["parchment"],
  paintUnder: paintLand,
  paintOver(svg, art, preview) {
    // Owners show on the counters, which are large enough here to see at this size.
    if (preview) art.territories.forEach((t, i) => el("circle", { cx: t.label[0], cy: t.label[1], r: 11, class: "counter", "data-owner": (i * 7) % 3 }, svg));
  },
  counter,
  drawAttack: drawArrow,
  addFrame,
};

/** Worn paper: fine dark grain, faint brown stains and pale scuffs. A separate picture, so that browsers draw it only once. */
const WEAR = "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">` + [
    // How fine, how detailed, then red, green and blue, and how strong and how common.
    [0.9, 2, 0.24, 0.13, 0.04, 0.7, -0.295],
    [0.018, 4, 0.36, 0.2, 0.06, 0.9, -0.44],
    [0.3, 3, 1, 0.96, 0.85, 1.25, -0.735],
  ].map(([fine, detail, r, g, b, strength, common], i) =>
    `<filter id="f${i}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${fine}" numOctaves="${detail}" seed="${i + 7}"/>` +
    `<feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${strength} 0 0 0 ${common}"/></filter>` +
    `<rect width="100%" height="100%" filter="url(#f${i})"/>`).join("") + "</svg>");

/** The colours of the continents, indexed like CONTINENTS. */
const SOAKS = ["#e2792c", "#d3ab14", "#7370c4", "#ad6c36", "#8fae1f", "#c243ae"];

/** The land: pale inside, with each continent's colour soaking in from its coast, one soft shadow under all of it, and
 *  the sea routes. All one picture, because some browsers work out its filters anew for every change on the map. */
function paintLand(svg: SVGSVGElement, art: Art): void {
  el("image", { href: VOYAGE, width: MAP_WIDTH, height: MAP_HEIGHT, class: "voyage" }, svg);
  const soak = `<feGaussianBlur in="SourceAlpha" stdDeviation="6"/><feComponentTransfer result="edge"><feFuncA type="table" tableValues="1 1 0.9 0.4 0.12"/></feComponentTransfer>` +
    `<feComposite in="SourceGraphic" in2="edge" operator="in"/>`;
  landPicture(svg, art, soak,
    `<filter id="blur" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1"/></filter>` +
    `<marker id="dot" viewBox="-2 -2 4 4" markerWidth="4" markerHeight="4" markerUnits="userSpaceOnUse"><circle r="1.9" fill="#c8321f"/></marker>` +
    `<use href="#land" transform="translate(1.2 1.8)" fill="#2a1a0a" stroke="#2a1a0a" stroke-width="2" opacity="0.28" filter="url(#blur)"/>` +
    CONTINENTS.map((_, c) => {
      const d = landOf(art, (x) => x === c);
      return `<path d="${d}" stroke="#2a1a0a" stroke-width="2.6" stroke-linejoin="round"/><path d="${d}" fill="#f6edd3"/><path d="${d}" fill="${SOAKS[c]}" filter="url(#f)"/>`;
    }).join("") +
    `<path d="${art.lines}" fill="none" stroke="#37240f" stroke-width="0.7" marker-start="url(#dot)" marker-mid="url(#dot)" marker-end="url(#dot)"/>`);
  // Under the names and the army counters, which stay clear.
  el("image", { href: WEAR, width: MAP_WIDTH, height: MAP_HEIGHT, class: "wear" }, svg);
}
