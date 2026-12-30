// The look of the original game, with its own map artwork.
import type { Theme } from "../theme.ts";
import { map } from "./map/layers.ts";
import { victory } from "./victory/flag.ts";

export const classic: Theme = {
  id: "original",
  name: "Classic 1992",
  map,
  victory,
};
