// The original's map: its own shapes and black lines, with nothing painted on it.
import type { ThemeMap } from "../../theme.ts";
import { counter } from "./counter.ts";
import { pixelExact } from "./shapes.ts";

export const map: ThemeMap = {
  shapes: pixelExact,
  classes: ["original"],
  lines: "over",
  counter,
  // Without its lakes, which would show up as dots when outlined. Outer edges start by going right here, and holes never do.
  outline: (path) => path.match(/M\d+ \d+h\d[^z]*z/g)!.join(""),
};
