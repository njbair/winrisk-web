import type { WorldMap } from "../../../engine/index.ts";

/** SVG path, army label position and, on maps that print names, the name. */
export interface Shape { path: string; label: number[]; name?: { at: number[]; lines: string[] } }

/** The WinRisk map, and what is drawn differently on the Traditional one. */
export interface MapArt {
  /** Indexed by territory ID. */
  territories: Shape[];
  traditional: Record<number, Shape>;
  /** Spare land that is not part of the game. */
  neutral: string;
  /** Every black line that both maps share, or sea routes on maps that draw borders with the shapes. */
  lines: string;
  /** The black lines where the maps differ, if `lines` are black lines. */
  borders?: Record<WorldMap, string>;
}

/** The shapes of one of the two maps. */
export type Art = Pick<MapArt, "territories" | "neutral" | "lines">;

/** Both maps are drawn in the original's pixel coordinates. */
export const MAP_WIDTH = 640;
export const MAP_HEIGHT = 436;
