// What a theme must provide. Only types.
import type { GameState, TerritoryId } from "../engine/index.ts";
import type { Art, MapArt } from "./shared/map/types.ts";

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
