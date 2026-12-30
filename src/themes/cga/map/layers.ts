// A black sea with magenta coastlines, and black borders one pixel wide around and between the territories. A pixel is two units.
import type { ThemeMap } from "../../theme.ts";
import { drawDashes } from "../../shared/map/arrows.ts";
import { nameContinents } from "../../shared/map/continents.ts";
import { largePixel } from "../../shared/map/large-pixel-shapes.ts";
import { el } from "../../../ui/map/svg.ts";
import { landPicture } from "../../shared/map/land-picture.ts";
import { MAP_HEIGHT, MAP_WIDTH } from "../../../ui/map/types.ts";
import { counter } from "./counter.ts";
import { addPatterns } from "./patterns.ts";

export const map: ThemeMap = {
  shapes: largePixel,
  classes: ["standard", "old-screen", "bare-unclaimed", "cga"],
  paintUnder(svg, art) {
    addPatterns();
    landPicture(svg, art, "", `<use href="#land" stroke="#f5f" stroke-width="8" shape-rendering="crispEdges"/>`);
    // The sea routes are over the coastlines but under the black borders. Drawn four times, a pixel apart, to make them twice as thick.
    const d = [[0, 0], [2, 0], [0, 2], [2, 2]].map(([right, down]) =>
      art.lines.replace(/M(\d+) (\d+)/g, (_, x, y) => `M${Number(x) + right} ${Number(y) + down}`)).join("");
    el("path", { d, class: "lines" }, svg);
    landPicture(svg, art, "", `<use href="#land" stroke="#000" stroke-width="4" shape-rendering="crispEdges"/>`);
  },
  paintOver(svg, _art, preview) {
    if (!preview) nameContinents(svg, true);
  },
  // The black lines over a paused game. On the map itself, so that they line up with the dots there however far the map is zoomed in.
  paintTop: (svg) => void el("rect", { class: "veil", width: MAP_WIDTH, height: MAP_HEIGHT }, svg),
  counter,
  drawAttack: drawDashes,
};
