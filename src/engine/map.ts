// Map data extracted from WINRISK.EXE. See WINRISK-SPEC.md section 3.
import type { GameConfig, GameState, TerritoryId, WorldMap } from "./types.ts";

export interface Continent { name: string; size: number; bonus: number }
export interface Territory { name: string; continent: number; adjacent: readonly TerritoryId[] }

export const CONTINENTS: readonly Continent[] = [
  { name: "North America", size: 9, bonus: 5 },
  { name: "South America", size: 4, bonus: 2 },
  { name: "Europe", size: 7, bonus: 5 },
  { name: "Africa", size: 6, bonus: 3 },
  { name: "Asia", size: 12, bonus: 7 },
  { name: "Australia", size: 4, bonus: 2 },
];

/** The WinRisk map, indexed by territory ID. Continents are the same on both maps. Adjacency lists are in ascending ID order, which the AI relies on. */
export const TERRITORIES: readonly Territory[] = [
  /*  0 */ { name: "Alaska", continent: 0, adjacent: [1, 3, 31] },
  /*  1 */ { name: "Northwest Territory", continent: 0, adjacent: [0, 2, 3, 4] },
  /*  2 */ { name: "Greenland", continent: 0, adjacent: [1, 4, 5, 13] },
  /*  3 */ { name: "Alberta", continent: 0, adjacent: [0, 1, 4, 6] },
  /*  4 */ { name: "Ontario", continent: 0, adjacent: [1, 2, 3, 5, 6, 7] },
  /*  5 */ { name: "Quebec", continent: 0, adjacent: [2, 4, 7] },
  /*  6 */ { name: "Western US", continent: 0, adjacent: [3, 4, 7, 8] },
  /*  7 */ { name: "Eastern US", continent: 0, adjacent: [4, 5, 6, 8] },
  /*  8 */ { name: "Central America", continent: 0, adjacent: [6, 7, 9] },
  /*  9 */ { name: "Venezuela", continent: 1, adjacent: [8, 10, 11] },
  /* 10 */ { name: "Peru", continent: 1, adjacent: [9, 11, 12] },
  /* 11 */ { name: "Brazil", continent: 1, adjacent: [9, 10, 12, 20] },
  /* 12 */ { name: "Argentina", continent: 1, adjacent: [10, 11] },
  /* 13 */ { name: "Iceland", continent: 2, adjacent: [2, 14, 15] },
  /* 14 */ { name: "Scandinavia", continent: 2, adjacent: [13, 15, 17, 19] },
  /* 15 */ { name: "Great Britain", continent: 2, adjacent: [13, 14, 16, 17] },
  /* 16 */ { name: "Western Europe", continent: 2, adjacent: [15, 17, 18, 20] },
  /* 17 */ { name: "Northern Europe", continent: 2, adjacent: [14, 15, 16, 18, 19] },
  /* 18 */ { name: "Southern Europe", continent: 2, adjacent: [16, 17, 19, 20, 21, 26] },
  /* 19 */ { name: "Ukraine", continent: 2, adjacent: [14, 17, 18, 26, 27, 28] },
  /* 20 */ { name: "North Africa", continent: 3, adjacent: [11, 16, 18, 21, 22, 23] },
  /* 21 */ { name: "Egypt", continent: 3, adjacent: [18, 20, 22, 26] },
  /* 22 */ { name: "East Africa", continent: 3, adjacent: [20, 21, 23, 24, 25, 26] },
  /* 23 */ { name: "Congo", continent: 3, adjacent: [20, 22, 24] },
  /* 24 */ { name: "South Africa", continent: 3, adjacent: [22, 23, 25] },
  /* 25 */ { name: "Madagascar", continent: 3, adjacent: [22, 24] },
  /* 26 */ { name: "Middle East", continent: 4, adjacent: [18, 19, 21, 22, 27, 36] },
  /* 27 */ { name: "Kazakhstan", continent: 4, adjacent: [19, 26, 28, 35, 36] },
  /* 28 */ { name: "Yamal-Nemets", continent: 4, adjacent: [19, 27, 29, 33] },
  /* 29 */ { name: "Taymyr", continent: 4, adjacent: [28, 30, 32, 33] },
  /* 30 */ { name: "Yakut", continent: 4, adjacent: [29, 31, 32] },
  /* 31 */ { name: "Koryak", continent: 4, adjacent: [0, 30, 32, 33, 34] },
  /* 32 */ { name: "Buryat", continent: 4, adjacent: [29, 30, 31, 33] },
  /* 33 */ { name: "Mongolia", continent: 4, adjacent: [28, 29, 31, 32, 34, 35] },
  /* 34 */ { name: "Japan", continent: 4, adjacent: [31, 33] },
  /* 35 */ { name: "China", continent: 4, adjacent: [27, 33, 36, 37] },
  /* 36 */ { name: "India", continent: 4, adjacent: [26, 27, 35, 37] },
  /* 37 */ { name: "Siam", continent: 4, adjacent: [35, 36, 38] },
  /* 38 */ { name: "Indonesia", continent: 5, adjacent: [37, 39, 40] },
  /* 39 */ { name: "New Guinea", continent: 5, adjacent: [38, 40, 41] },
  /* 40 */ { name: "Western Australia", continent: 5, adjacent: [38, 39, 41] },
  /* 41 */ { name: "Eastern Australia", continent: 5, adjacent: [39, 40] },
];

/** Where the board game differs. */
const BOARD_GAME: Record<TerritoryId, Omit<Territory, "continent">> = {
  27: { name: "Afghanistan", adjacent: [19, 26, 28, 35, 36] },
  28: { name: "Ural", adjacent: [19, 27, 29, 35] },
  29: { name: "Siberia", adjacent: [28, 30, 32, 33, 35] },
  30: { name: "Yakutsk", adjacent: [29, 31, 32] },
  31: { name: "Kamchatka", adjacent: [0, 30, 32, 33, 34] },
  32: { name: "Irkutsk", adjacent: [29, 30, 31, 33] },
  33: { name: "Mongolia", adjacent: [29, 31, 32, 34, 35] },
  35: { name: "China", adjacent: [27, 28, 29, 33, 36, 37] },
};

export const WORLD_MAPS: Record<WorldMap, readonly Territory[]> = {
  winrisk: TERRITORIES,
  traditional: TERRITORIES.map((t, i) => ({ ...t, ...BOARD_GAME[i] })),
};

/** Which map a configuration has. Those saved before there was a choice do not say. */
export function worldOf(config: GameConfig | null | undefined): WorldMap {
  return config?.map ?? "winrisk";
}

/** The territories of the map this game is played on. */
export function territoriesOf(s: GameState): readonly Territory[] {
  return WORLD_MAPS[worldOf(s.config)];
}

export function areAdjacent(s: GameState, a: TerritoryId, b: TerritoryId): boolean {
  return territoriesOf(s)[a].adjacent.includes(b);
}
