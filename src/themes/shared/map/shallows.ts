import { GRID } from "./continents.ts";
import { landPicture } from "./land-picture.ts";
import type { Art } from "../../../ui/map/types.ts";

/** The sea around the coasts, from deep to shallow, as colours and how far out they reach, under a faint grid.
 *  `coast` is what else the picture shows, with the filter "f" to blur it. */
export function paintShallows(svg: SVGSVGElement, art: Art, depths: readonly (readonly [colour: string, reach: number])[], grid: string, coast = ""): void {
  landPicture(svg, art, `<feGaussianBlur stdDeviation="1.6"/>`,
    depths.map(([colour, reach]) => `<use href="#land" fill="none" stroke="${colour}" stroke-width="${reach * 2}" stroke-linejoin="round"/>`).join("") +
    `<path d="${GRID}" fill="none" stroke-width="0.6" ${grid}/>` + coast);
}
