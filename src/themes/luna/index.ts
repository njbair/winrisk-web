// In the style of Windows XP.
import type { Theme } from "../theme.ts";
import { map } from "./map/layers.ts";
import { victory } from "./victory/cascade.ts";

export const luna: Theme = {
  id: "luna",
  name: "Luna 2001",
  map,
  victory,
};
