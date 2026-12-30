// What a theme must provide. Only types.
import type { GameState, PlayerId, TerritoryId } from "../../engine/index.ts";
import type { Art, MapArt } from "../map/types.ts";

export interface Theme {
  /** The same as the name of its folder. */
  id: string;
  /** What players see. */
  name: string;
  /** Classes for the whole page, for the shared page styles that the theme uses. */
  pageClasses?: readonly string[];
  map: ThemeMap;
  victory: Victory;
  /** What the theme does when something happens, besides what the application does for every theme. */
  on?: ThemeEvents;
}

/** The parts of the page that events can use. */
export interface MapScene {
  /** Holds the map and what lies over it. Does not zoom with the map. */
  board: HTMLElement;
  /** The element that holds the map. */
  map: HTMLElement;
  /** Covers the map while the game is paused. */
  pauseOverlay: HTMLElement;
}

/** The texts that tell whose turn it is and what to do. */
export interface PromptLine {
  /** Has the new text already. */
  element: HTMLElement;
  before: string;
  text: string;
}

/** What `main.ts` reports. Named after what happens, not after what a theme shows for it. */
export interface ThemeEvents {
  /** The theme is chosen, also when the page opens. Its map is not drawn yet. */
  themeEnter?(scene: MapScene): void;
  /** Another theme is chosen. Undoes at once what the other events left behind. */
  themeLeave?(scene: MapScene): void;
  /** The game pauses, or the theme is chosen while it is paused. */
  pause?(scene: MapScene): void;
  /** The game goes on, or ends while it is paused. */
  resume?(scene: MapScene): void;
  /** The prompt has a new text. All its lines are given, also those that stay the same. */
  promptChange?(lines: readonly PromptLine[]): void;
}

/** What a victory animation can use. */
export interface VictoryScene {
  /** The element that holds the map. */
  map: HTMLElement;
  winner: PlayerId;
  /** The winner's, as on the map. */
  color: string;
  /** All territories. */
  pieces: readonly Piece[];
  /** The last conquest. */
  last: TerritoryId;
  /** The winner's last conquests in a row, up to the last one. */
  campaign: readonly TerritoryId[];
  adjacent(a: TerritoryId, b: TerritoryId): boolean;
  /** False while the board shows another map than the one the game was played on, in setup. */
  onBoard: boolean;
}

export interface Victory {
  /** When a game is won. */
  start(scene: VictoryScene): void;
  /** Ends all movement at once. Can be called at any time. */
  stop(): void;
  /** Shows what stays after the animation, without it. Can be called again and again. */
  rest?(scene: VictoryScene): void;
  /** Takes that away again. `stop` is called first. */
  clear?(): void;
}

/** Where an army count goes. Themes without a box leave it out. */
export interface Counter {
  box?: { x: number; y: number; width: number; height: number; rx?: number };
  text: { x: number; y: number };
}

/** The parts of the map on the board that a theme may need after it is drawn. */
export interface MapParts {
  art: Art;
  /** Indexed by territory ID, like the labels. */
  shapes: readonly SVGPathElement[];
  labels: readonly { box: SVGRectElement; text: SVGTextElement }[];
  marks: SVGGElement;
  /** Empty layers for the theme to use: above the land but under the marks, and above the army counts. */
  layers: { aboveLand: SVGGElement; aboveCounts: SVGGElement };
}

export interface ThemeMap {
  shapes: MapArt;
  /** The theme's own style class and the shared ones it uses. */
  classes: readonly string[];
  /** When the black lines or sea routes are drawn: before or after the land. Themes without this draw them themselves. */
  lines?: "under" | "over";
  /** Draws on the sea, under the land. `preview` is for the small pictures in setup. */
  paintUnder?(svg: SVGSVGElement, art: Art, preview: boolean): void;
  /** Draws over the land. Can return a shade for each territory, in their
   *  order, which gets the class "involved" while its territory takes part in an attack. */
  paintOver?(svg: SVGSVGElement, art: Art, preview: boolean): readonly SVGElement[] | void;
  /** Draws on top of all else. */
  paintTop?(svg: SVGSVGElement): void;
  /** The place of an army count of so many digits, around a territory's label position. */
  counter(at: readonly number[], digits: number): Counter;
  /** What shows an attack between two label positions, where `target` is the box of the army count under attack.
   *  Without this the map does not change for attacks at all. */
  drawAttack?(from: readonly number[], to: readonly number[], target: SVGRectElement): SVGElement[];
  /** The part of a territory's outline that marks follow. All of it without this. */
  outline?(path: string): string;
  /** Like `on` of the theme, for what happens on the map. */
  on?: MapEvents;
}

/** What `board.ts` reports. Named like ThemeEvents. */
export interface MapEvents {
  /** Owners, armies or marks may change. Must call `draw`, which changes the map, so that it can compare before and after. */
  mapUpdate?(parts: MapParts, draw: () => void): void;
  /** The pointer or the keyboard focus leaves a territory. */
  hoverEnd?(parts: MapParts, territory: TerritoryId): void;
}

/** A territory as it lies on the map. */
export interface Piece { path: string; box: DOMRect; label: number[]; armies: GameState["territories"][number]["armies"] }
