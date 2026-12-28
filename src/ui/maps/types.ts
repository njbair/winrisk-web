export interface MapArt {
  /** SVG path and army label position for each territory ID. */
  territories: { path: string; label: number[]; name?: { at: number[]; lines: string[] } }[];
  /** Not part of the game: spare land, or the Great Lakes on the parchment map. */
  neutral: string;
  /** Original: every black line. Others: sea routes. */
  lines: string;
}

/** Both maps are drawn in the original's pixel coordinates. */
export const MAP_WIDTH = 640;
export const MAP_HEIGHT = 436;
