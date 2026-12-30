// Pixel art, in the style of console role-playing games.
import type { Theme } from "../theme.ts";
import { stopTyping, typeOut } from "../shared/page/typing.ts";
import { map } from "./map/layers.ts";
import { breakUp, reassemble, restore } from "./map/mosaic.ts";
import { victory } from "./victory/fireworks.ts";

export const sixteenBit: Theme = {
  id: "sixteen-bit",
  name: "16-Bit 1994",
  map,
  victory,
  on: {
    pause: breakUp,
    resume: reassemble,
    promptChange: typeOut,
    themeLeave(scene) {
      restore(scene);
      stopTyping();
    },
  },
};
