// The world is round: the left and right edges of the map meet.
import { MAP_WIDTH } from "../../../map/types.ts";

/** Turns a distance across the map into the one that goes the shorter way, over the edge if need be. Negative is to the left. */
export const shorter = (wide: number): number => wide - Math.round(wide / MAP_WIDTH) * MAP_WIDTH;

/** Where on the map a place beyond its edges is. */
export const ontoMap = (x: number): number => x - Math.floor(x / MAP_WIDTH) * MAP_WIDTH;

/** The shorter way from one place to another, for arrows: its size, its direction as (ux, uy), and how far to shift each
 *  arrow to the side. Two are needed, one on each side, if the way is over the edge of the map. */
export function wayBetween([x1, y1]: readonly number[], [x2, y2]: readonly number[]):
  { wide: number; high: number; long: number; ux: number; uy: number; shifts: number[] } {
  const wide = shorter(x2 - x1), high = y2 - y1, long = Math.hypot(wide, high), over = Math.round((x2 - x1) / MAP_WIDTH) * MAP_WIDTH;
  return { wide, high, long, ux: wide / long, uy: high / long, shifts: over ? [0, over] : [0] };
}
