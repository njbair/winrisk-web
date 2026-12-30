// The only place that lists the themes, besides src/ui/styles.css for their styles.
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

/** What some themes were called up to version 1.8.1. Browsers may still remember them. */
const OLD_IDS: Record<string, string> = {
  original: "classic", mono: "monochrome", pixel: "sixteen-bit", modern: "modern-light", dark: "modern-dark",
};

/** The theme with an ID, or the first one if there is none. */
export function themeOf(id: string | null): Theme {
  const now = id !== null && Object.hasOwn(OLD_IDS, id) ? OLD_IDS[id] : id;
  return THEMES.find((theme) => theme.id === now) ?? THEMES[0];
}
