// Pixel art, in the style of console role-playing games.
import type { Theme } from "../theme.ts";
import { map } from "./map/layers.ts";
import { victory } from "./victory/fireworks.ts";

export const sixteenBit: Theme = {
  id: "pixel",
  name: "16-Bit 1994",
  typesText: true,
  map,
  victory,
};
