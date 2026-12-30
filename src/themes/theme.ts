// What a theme must provide. Only types.
import type { GameState, PlayerId, TerritoryId } from "../engine/index.ts";
import type { Art, MapArt } from "./shared/map/types.ts";

export interface Theme {
  /** The same as the name of its folder, except for some older ones. */
  id: string;
  /** What players see. */
  name: string;
  /** Classes for the whole page, for the shared page styles that the theme uses. */
  pageClasses?: readonly string[];
  /** Whether the prompts type themselves out. */
  typesText?: boolean;
  map: ThemeMap;
  victory: Victory;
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
  /** Empty layers for what fades: under the marks, and above the army counts. */
  ghosts: { land: SVGGElement; counts: SVGGElement };
}

export interface ThemeMap {
  shapes: MapArt;
  /** The theme's own style class and the shared ones it uses. */
  classes: readonly string[];
  /** When the black lines or sea routes are drawn: before or after the land. Themes without this draw them themselves. */
  lines?: "under" | "over";
  /** Draws on the sea, under the land. */
  paintUnder?(svg: SVGSVGElement, art: Art): void;
  /** Draws over the land. `preview` is for the small pictures in setup. Can return a shade for each territory, in their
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
  /** Adds what lies on the edge of the board and does not zoom with the map. Called each time that the theme is chosen. */
  addFrame?(board: HTMLElement): void;
  /** For what pausing does to the map, besides showing the overlay. */
  pausing?: {
    set(map: HTMLElement, overlay: HTMLElement, paused: boolean): void;
    /** Undoes it at once. */
    clear(overlay: HTMLElement): void;
  };
  /** For what goes on glowing after it is gone. */
  afterglow?: {
    /** Calls `draw`, which changes the map, and lets fade what that took away. */
    during(parts: MapParts, draw: () => void): void;
    /** The pointer leaves a territory. */
    leave(parts: MapParts, territory: TerritoryId): void;
  };
}

/** A territory as it lies on the map. */
export interface Piece { path: string; box: DOMRect; label: number[]; armies: GameState["territories"][number]["armies"] }
