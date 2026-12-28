export interface MapArt {
  /** SVG path and army label position for each territory ID. */
  territories: { path: string; label: number[] }[];
  /** Land that is not part of the game, such as New Zealand. */
  neutral: string;
  /** Original: every black line. Modern: sea routes. */
  lines: string;
}

/** Both maps are drawn in the original's pixel coordinates. */
export const MAP_WIDTH = 640;
export const MAP_HEIGHT = 436;
