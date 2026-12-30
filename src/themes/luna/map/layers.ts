// A deep blue sea with glowing ribbons and desktop icons, under glossy land.
import type { ThemeMap } from "../../theme.ts";
import { drawArrow } from "../../shared/map/arrows.ts";
import { standardCounter } from "../../shared/map/counter.ts";
import { smooth } from "../../shared/map/smooth-shapes.ts";
import { el } from "../../../ui/map/svg.ts";
import { landPicture } from "../../shared/map/land-picture.ts";
import { MAP_HEIGHT, MAP_WIDTH, type Art } from "../../../ui/map/types.ts";
import { ICONS } from "./desktop-icons.ts";

export const map: ThemeMap = {
  shapes: smooth,
  classes: ["standard", "fading", "luna"],
  lines: "under",
  paintUnder: paintRibbons,
  paintOver: paintGloss,
  counter: standardCounter,
  drawAttack: drawArrow,
};

/** The sea: soft, glowing ribbons that sweep across deep blue, under desktop icons. A picture of its own, so that browsers draw it only once.
 *  Each ribbon lies between two curves, and its upper edge catches the light. */
const RIBBONS = "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">` +
  `<linearGradient id="sea" x2="0.35" y2="1"><stop stop-color="#0b2f86"/><stop offset="0.5" stop-color="#1b5cc0"/><stop offset="1" stop-color="#0a2c7c"/></linearGradient>` +
  `<linearGradient id="band" x2="0" y2="1"><stop stop-color="#7db8ff" stop-opacity="0.42"/><stop offset="1" stop-color="#4d8fee" stop-opacity="0"/></linearGradient>` +
  `<linearGradient id="edge"><stop stop-color="#a9d2ff" stop-opacity="0"/><stop offset="0.5" stop-color="#a9d2ff" stop-opacity="0.6"/><stop offset="1" stop-color="#a9d2ff" stop-opacity="0.1"/></linearGradient>` +
  `<filter id="glow" x="-5%" y="-20%" width="110%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>` +
  `<rect width="100%" height="100%" fill="url(#sea)"/>` + [
    // The upper edge from left to right, then the lower edge back.
    ["M-20 330C120 180 260 420 420 300S600 130 660 170", "L660 260C600 220 540 330 420 380S120 330 -20 420z"],
    ["M-20 250C140 360 250 170 400 230S580 330 660 230", "L660 300C580 400 520 290 400 290S140 420 -20 330z"],
    ["M-20 120C100 20 220 190 360 110S560 10 660 70", "L660 130C560 80 480 160 360 180S100 100 -20 190z"],
    ["M-20 400C160 300 300 460 460 390S600 330 660 350", "L660 450H-20z"],
  ].map(([upper, lower]) =>
    `<path d="${upper}${lower}" fill="url(#band)"/>` +
    `<path d="${upper}" fill="none" stroke="url(#edge)" stroke-width="5" filter="url(#glow)"/>` +
    `<path d="${upper}" fill="none" stroke="url(#edge)" stroke-width="0.8"/>`).join("") + ICONS + "</svg>");

/** The ribbons, and one soft shadow for all land, so that no part darkens the next. */
function paintRibbons(svg: SVGSVGElement, art: Art): void {
  el("image", { href: RIBBONS, width: MAP_WIDTH, height: MAP_HEIGHT, class: "ribbons" }, svg);
  landPicture(svg, art, `<feGaussianBlur stdDeviation="1"/>`,
    `<use href="#land" transform="translate(1.2 1.8)" fill="#04123c" stroke="#04123c" stroke-width="1.5" opacity="0.6" filter="url(#f)"/>`);
}

/** The shine: each territory is lighter at the top, like a button. Lies over the owners' colours. */
function paintGloss(svg: SVGSVGElement, art: Art): void {
  const stops = [["0", "#fff", 0.5], ["0.45", "#fff", 0.08], ["0.55", "#000", 0], ["1", "#000", 0.16]]
    .map(([offset, colour, opacity]) => `<stop offset="${offset}" stop-color="${colour}" stop-opacity="${opacity}"/>`).join("");
  landPicture(svg, art, "", `<linearGradient id="gloss" x2="0" y2="1">${stops}</linearGradient>` +
    art.territories.map((t) => `<path d="${t.path}" fill="url(#gloss)"/>`).join(""));
}
