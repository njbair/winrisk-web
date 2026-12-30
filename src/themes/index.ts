// The only place that lists the themes, besides src/styles.css for their styles.
import type { Theme } from "./theme.ts";
import { cga } from "./cga/index.ts";
import { classic } from "./classic/index.ts";
import { luna } from "./luna/index.ts";
import { modernDark } from "./modern-dark/index.ts";
import { modernLight } from "./modern-light/index.ts";
import { monochrome } from "./monochrome/index.ts";
import { parchment } from "./parchment/index.ts";
import { sixteenBit } from "./sixteen-bit/index.ts";

/** In the order of the menus. The first is the one to start with. */
export const THEMES: readonly [Theme, ...Theme[]] = [classic, luna, monochrome, cga, sixteenBit, parchment, modernLight, modernDark];
