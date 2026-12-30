// The four colours of early PC graphics.
import type { Theme } from "../theme.ts";
import { map } from "./map/layers.ts";
import { victory } from "./victory/palettes.ts";

export const cga: Theme = {
  id: "cga",
  name: "CGA 1981",
  pageClasses: ["old-screen"],
  typesText: true,
  map,
  victory,
};
