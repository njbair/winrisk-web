// A green phosphor screen.
import type { Theme } from "../theme.ts";
import { stopTyping, typeOut } from "../shared/page/typing.ts";
import { map } from "./map/layers.ts";
import { victory } from "./victory/targeting.ts";

export const monochrome: Theme = {
  id: "monochrome",
  name: "Monochrome 1983",
  pageClasses: ["old-screen"],
  map,
  victory,
  on: { promptChange: typeOut, themeLeave: stopTyping },
};
