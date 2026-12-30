// An atlas in pale colours: shallow water, white coastlines and a soft shadow under each continent.
import { CONTINENTS } from "../../../../engine/index.ts";
import type { ThemeMap } from "../../theme.ts";
import { drawArrow } from "../../shared/map/arrows.ts";
import { landOf, nameContinents } from "../../shared/map/continents.ts";
import { standardCounter } from "../../shared/map/counter.ts";
import { paintShallows } from "../../shared/map/shallows.ts";
import { smooth } from "../../shared/map/smooth-shapes.ts";
import { landPicture } from "../../shared/map/land-picture.ts";
import type { Art } from "../../../map/types.ts";

export const map: ThemeMap = {
  shapes: smooth,
  classes: ["standard", "fading", "bare-unclaimed", "modern-light"],
  lines: "under",
  paintUnder: (svg, art) => paintShallows(svg, art, [["#d0e0e5", 14], ["#d7e5ea", 8.5], ["#dfebee", 4]], `stroke="#4d7380" opacity="0.2"`,
    // A soft shadow and a white coastline.
    `<use href="#land" x="1" y="2.2" fill="#23424d" opacity="0.4" filter="url(#f)"/><use href="#land" fill="none" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>`),
  paintOver(svg, art, preview) {
    paintEdges(svg, art);
    if (!preview) nameContinents(svg);
  },
  counter: standardCounter,
  drawAttack: drawArrow,
};

/** Each continent's edge as a coastline, also where it meets another continent. The coasts are there already. This adds the
 *  same shadow and white edge, but only on other continents. */
function paintEdges(svg: SVGSVGElement, art: Art): void {
  // Europe and Asia are one stretch of land, so they have just the edge between them.
  const joined = ["Europe", "Asia"], shaded = (c: number, x: number) =>
    x !== c && !(joined.includes(CONTINENTS[c].name) && joined.includes(CONTINENTS[x].name));
  // Each outline is written once, and used wherever it is needed.
  const land = (test: (continent: number) => boolean) => CONTINENTS.map((_, c) => test(c) ? `<use href="#c${c}"/>` : "").join("");
  landPicture(svg, art, `<feGaussianBlur stdDeviation="1.2"/>`,
    `<defs>${CONTINENTS.map((_, c) => `<path id="c${c}" d="${landOf(art, (x) => x === c)}"/>`).join("")}</defs>` +
    CONTINENTS.map((_, c) =>
      `<clipPath id="not${c}">${land((x) => x !== c)}</clipPath><clipPath id="shaded${c}">${land((x) => shaded(c, x))}</clipPath>` +
      `<g clip-path="url(#shaded${c})"><use href="#c${c}" transform="translate(1 2)" fill="#14262c" opacity="0.45" filter="url(#f)"/></g>`).join("") +
    CONTINENTS.map((_, c) => `<use href="#c${c}" fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round" clip-path="url(#not${c})"/>`).join(""));
}
