// The atlas at night: dark, shallow water and pale edges around the continents.
import type { ThemeMap } from "../../theme.ts";
import { drawArrow } from "../../shared/map/arrows.ts";
import { nameContinents, paintGlowingEdges } from "../../shared/map/continents.ts";
import { standardCounter } from "../../shared/map/counter.ts";
import { paintShallows } from "../../shared/map/shallows.ts";
import { smooth } from "../../shared/map/smooth-shapes.ts";

export const map: ThemeMap = {
  shapes: smooth,
  classes: ["standard", "fading", "bare-unclaimed", "modern-dark"],
  lines: "under",
  paintUnder: (svg, art) => paintShallows(svg, art, [["#131e23", 15], ["#18262c", 9], ["#1f3038", 4.5]], `stroke="#93b0ba" opacity="0.13"`),
  paintOver(svg, art, preview) {
    paintGlowingEdges(svg, art, "#93b0ba");
    if (!preview) nameContinents(svg);
  },
  counter: standardCounter,
  drawAttack: drawArrow,
};
