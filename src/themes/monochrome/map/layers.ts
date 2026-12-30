// One colour has no shallows: the grid is dotted and the coast glows, but not on the land.
import type { ThemeMap } from "../../theme.ts";
import { drawDashes } from "../../shared/map/arrows.ts";
import { GRID, nameContinents, paintGlowingEdges } from "../../shared/map/continents.ts";
import { standardCounter } from "../../shared/map/counter.ts";
import { smooth } from "../../shared/map/smooth-shapes.ts";
import { landPicture } from "../../shared/map/land-picture.ts";
import { fadeChanges, fadeHighlight } from "./ghosts.ts";
import { addPatterns } from "./patterns.ts";

export const map: ThemeMap = {
  shapes: smooth,
  classes: ["standard", "old-screen", "bare-unclaimed", "monochrome"],
  lines: "under",
  paintUnder(svg, art) {
    addPatterns();
    landPicture(svg, art, `<feGaussianBlur stdDeviation="2.4"/>`,
      `<path d="${GRID}" fill="none" stroke="#2b9a50" stroke-width="0.8" stroke-dasharray="0.8 3.2"/>` +
      `<use href="#land" fill="none" stroke="#37c967" stroke-width="4" opacity="0.6" filter="url(#f)"/><use href="#land" fill="#020a04"/>`);
  },
  paintOver(svg, art, preview) {
    paintGlowingEdges(svg, art, "#6dffa0");
    if (!preview) nameContinents(svg);
  },
  counter: standardCounter,
  drawAttack: drawDashes,
  on: { mapUpdate: fadeChanges, hoverEnd: fadeHighlight },
};
