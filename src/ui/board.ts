// Draws the map and reports clicks. Knows nothing about the rules.
import { territoriesOf, WORLD_MAPS, type GameState, type TerritoryId, type WorldMap } from "../engine/index.ts";
import { map as cga } from "../themes/cga/map/layers.ts";
import { map as original } from "../themes/classic/map/layers.ts";
import { map as luna } from "../themes/luna/map/layers.ts";
import { map as dark } from "../themes/modern-dark/map/layers.ts";
import { map as modern } from "../themes/modern-light/map/layers.ts";
import { map as mono } from "../themes/monochrome/map/layers.ts";
import { map as parchment } from "../themes/parchment/map/layers.ts";
import { map as pixel } from "../themes/sixteen-bit/map/layers.ts";
import { el } from "../themes/shared/map/svg.ts";
import { MAP_HEIGHT, MAP_WIDTH, type Art } from "../themes/shared/map/types.ts";
import type { MapParts, Piece, ThemeMap } from "../themes/theme.ts";
import { Zoom } from "./zoom.ts";

export type MapStyle = "original" | "luna" | "pixel" | "modern" | "dark" | "parchment" | "mono" | "cga";
/** Named after the original's mouse buttons. */
export type Press = "left" | "right" | "middle";

export const MAPS: Record<MapStyle, ThemeMap> = { original, modern, dark, luna, mono, cga, pixel, parchment };

function artFor({ shapes }: ThemeMap, world: WorldMap): Art {
  const { territories, traditional, neutral, lines, borders } = shapes;
  return {
    territories: world === "winrisk" ? territories : territories.map((t, i) => traditional[i] ?? t),
    neutral,
    lines: lines + (borders?.[world] ?? ""),
  };
}

/** Draws the map up to the marks. `territory` gives the attributes of each territory's shape. */
function drawMap(map: ThemeMap, art: Art, preview: boolean, territory: (t: TerritoryId) => Record<string, string | number>) {
  const svg = el("svg", { viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`, class: `map ${map.classes.join(" ")}` });
  const drawLines = () => el("path", { d: art.lines, class: "lines" }, svg);
  el("rect", { width: MAP_WIDTH, height: MAP_HEIGHT, class: "sea" }, svg);
  map.paintUnder?.(svg, art);
  el("path", { d: art.neutral, class: "neutral" }, svg);
  if (map.lines === "under") drawLines();
  const shapes = art.territories.map((t, i) => el("path", { d: t.path, class: "territory", ...territory(i) }, svg));
  const shades = map.paintOver?.(svg, art, preview) ?? [];
  if (map.lines === "over") drawLines();
  return { svg, shapes, shades };
}

/** A small, non-interactive picture of a map with sample owners. */
export function thumbnail(style: MapStyle): SVGSVGElement {
  const { svg } = drawMap(MAPS[style], artFor(MAPS[style], "winrisk"), true, (t) => ({ "data-owner": (t * 7) % 3 }));
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

export interface Marks {
  from: TerritoryId | null; to: TerritoryId | null; targets: TerritoryId[];
  /** Whether this is an attack and not a move, and whether the rest of the map is dimmed for it. Some themes show neither. */
  attack: boolean; dim: "on" | "off" | "keep";
}

export class Board {
  hovered: TerritoryId | null = null;
  readonly zoom: Zoom;
  private world: WorldMap | null = null;
  private map!: ThemeMap;
  private svg!: SVGSVGElement;
  private parts!: MapParts;
  private names: SVGGElement[] = [];
  private shades: readonly SVGElement[] = [];
  private readonly host: HTMLElement;
  private readonly onPress: (territory: TerritoryId | null, press: Press) => void;
  private readonly onHover: () => void;

  constructor(
    host: HTMLElement,
    onPress: (territory: TerritoryId | null, press: Press) => void,
    onHover: () => void,
    onZoom: (zoomed: boolean) => void,
  ) {
    this.host = host;
    // First, so that it can hold back clicks that end a drag.
    this.zoom = new Zoom(host, onZoom);
    this.onPress = onPress;
    this.onHover = onHover;
    const at = (e: Event): TerritoryId | null => {
      const id = (e.target as Element).getAttribute("data-territory");
      return id === null ? null : Number(id);
    };
    const modified = (e: MouseEvent, plain: Press): Press =>
      e.ctrlKey || e.metaKey ? "middle" : e.shiftKey ? "right" : plain;
    host.addEventListener("click", (e) => onPress(at(e), modified(e, "left")));
    host.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      // On a Mac, Ctrl+click arrives here instead of as a click.
      onPress(at(e), modified(e, "right"));
    });
    host.addEventListener("mousedown", (e) => e.button === 1 && e.preventDefault());
    host.addEventListener("auxclick", (e) => e.button === 1 && onPress(at(e), "middle"));
    const hover = (id: TerritoryId | null) => {
      if (id === this.hovered) return;
      if (this.hovered !== null) this.map.afterglow?.leave(this.parts, this.hovered);
      this.hovered = id;
      this.onHover();
    };
    host.addEventListener("pointerover", (e) => hover(at(e)));
    host.addEventListener("pointerleave", () => hover(null));
    host.addEventListener("focusin", (e) => hover(at(e)));
    host.addEventListener("focusout", () => hover(null));
    host.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      this.onPress(at(e), "left");
    });
  }

  setStyle(style: MapStyle, world: WorldMap): void {
    const map = this.map = MAPS[style];
    if (world !== this.world) this.zoom.reset();
    this.world = world;
    const art = artFor(map, world);
    const { svg, shapes, shades } = drawMap(map, art, false, (t) =>
      ({ "data-territory": t, tabindex: 0, role: "button", "aria-label": WORLD_MAPS[world][t].name }));
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "World map");
    this.svg = svg;
    this.shades = shades;
    const land = el("g", { class: "ghosts" }, svg);
    const marks = el("g", { class: "marks" }, svg);
    const names = el("g", { class: "names", "aria-hidden": "true" }, svg);
    this.names = art.territories.map(({ name }) => {
      const g = el("g", {}, names);
      name?.lines.forEach((line, i) => el("text", { x: name.at[0], y: name.at[1] + i * 6.6 }, g).textContent = line);
      return g;
    });
    const counters = el("g", { class: "labels" }, svg);
    const labels = art.territories.map(() => {
      const g = el("g", {}, counters);
      return { box: el("rect", {}, g), text: el("text", {}, g) };
    });
    this.parts = { art, shapes, labels, marks, ghosts: { land, counts: el("g", { class: "ghosts" }, svg) } };
    map.paintTop?.(svg);
    this.host.replaceChildren(svg);
    this.zoom.apply();
  }

  /** `s` must be on the map last given to `setStyle`. */
  render(s: GameState, marks: Marks): void {
    const draw = () => this.draw(s, marks);
    if (this.map.afterglow) this.map.afterglow.during(this.parts, draw);
    else draw();
  }

  private draw(s: GameState, marks: Marks): void {
    const territories = territoriesOf(s), { art, shapes, labels, marks: layer } = this.parts;
    this.svg.setAttribute("data-turn", String(s.currentPlayer));
    s.territories.forEach((t, i) => {
      const owner = t.owner === null ? "Unclaimed" : s.config.players[t.owner].name;
      shapes[i].setAttribute("data-owner", String(t.owner ?? "none"));
      shapes[i].setAttribute("aria-label", `${territories[i].name}, ${owner}, ${t.armies} armies`);
      labels[i].box.setAttribute("data-owner", String(t.owner ?? "none"));
      this.placeLabel(i, t.armies);
    });
    layer.replaceChildren();
    const outline = (t: TerritoryId, kind: string) => {
      const { path } = art.territories[t];
      return el("path", { d: this.map.outline?.(path) ?? path, class: kind }, layer);
    };
    // Their place in the round, for themes in which they blink in turn.
    marks.targets.forEach((t, i) => outline(t, "target").style.setProperty("--turn", String(i / marks.targets.length)));
    if (marks.from !== null) outline(marks.from, "from");
    if (marks.to !== null) outline(marks.to, "to");
    if (!this.map.drawAttack) return;
    layer.classList.toggle("attack", marks.attack);
    if (marks.attack && marks.from !== null && marks.to !== null) {
      layer.append(...this.map.drawAttack(art.territories[marks.from].label, art.territories[marks.to].label, labels[marks.to].box));
    }
    this.dim(marks);
  }

  /** Dims all but the territories in an attack. */
  private dim({ from, to, targets, dim }: Marks): void {
    if (dim === "keep") return;
    this.svg.classList.toggle("dimmed", dim === "on");
    if (dim === "off") return;
    this.parts.shapes.forEach((shape, t) => {
      const involved = t === from || t === to || targets.includes(t);
      shape.classList.toggle("involved", involved);
      this.parts.labels[t].box.parentElement!.classList.toggle("involved", involved);
      this.names[t].classList.toggle("involved", involved);
      this.shades[t]?.classList.toggle("involved", involved);
    });
  }

  pieces(s: GameState): Piece[] {
    return this.parts.art.territories.map(({ path, label }, i) => ({ path, label, box: this.parts.shapes[i].getBBox(), armies: s.territories[i].armies }));
  }

  private placeLabel(t: TerritoryId, armies: number): void {
    const { box, text } = this.parts.labels[t];
    const digits = String(armies);
    if (text.textContent === digits) return;
    text.textContent = digits;
    const place = this.map.counter(this.parts.art.territories[t].label, digits.length);
    set(box, place.box ?? {});
    set(text, place.text);
  }
}

function set(node: Element, attributes: Record<string, number>): void {
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
}
