import type { WorldMap } from "../../engine/index.ts";

/** SVG path, army label position and, on the parchment map, the printed name. */
export interface Shape { path: string; label: number[]; name?: { at: number[]; lines: string[] } }

/** The WinRisk map, and what is drawn differently on the Traditional one. */
export interface MapArt {
  /** Indexed by territory ID. */
  territories: Shape[];
  traditional: Record<number, Shape>;
  /** Not part of the game: spare land, or the Great Lakes on the parchment map. */
  neutral: string;
  /** Original: every black line that both maps share. Others: sea routes. */
  lines: string;
  /** Original: the black lines where the maps differ. */
  borders?: Record<WorldMap, string>;
}

/** Both maps are drawn in the original's pixel coordinates. */
export const MAP_WIDTH = 640;
export const MAP_HEIGHT = 436;
