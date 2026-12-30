// The same at night.
import type { Theme } from "../theme.ts";
import { map } from "./map/layers.ts";
import { victory } from "../shared/victory/ripple.ts";

export const modernDark: Theme = {
  id: "modern-dark",
  name: "Modern (Dark)",
  pageClasses: ["tinted-buttons", "tinted-row"],
  map,
  victory,
};
