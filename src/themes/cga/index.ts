// The four colours of early PC graphics.
import type { Theme } from "../theme.ts";
import { stopTyping, typeOut } from "../shared/page/typing.ts";
import { map } from "./map/layers.ts";
import { victory } from "./victory/palettes.ts";

export const cga: Theme = {
  id: "cga",
  name: "CGA 1981",
  pageClasses: ["old-screen"],
  map,
  victory,
  on: { promptChange: typeOut, themeLeave: stopTyping },
};
