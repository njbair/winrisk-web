// A plain page and an atlas in pale colours.
import type { Theme } from "../theme.ts";
import { map } from "./map/layers.ts";
import { victory } from "../shared/victory/ripple.ts";

export const modernLight: Theme = {
  id: "modern-light",
  name: "Modern (Light)",
  pageClasses: ["tinted-buttons", "tinted-row"],
  map,
  victory,
};
