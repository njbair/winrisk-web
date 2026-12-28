// Draws the map and reports clicks. Knows nothing about the rules.
import { TERRITORIES, type GameState, type TerritoryId } from "../engine/index.ts";
import { modern } from "./maps/modern.ts";
import { original } from "./maps/original.ts";
import { MAP_HEIGHT, MAP_WIDTH, type MapArt } from "./maps/types.ts";

export type MapStyle = "original" | "modern" | "dark";
/** Named after the original's mouse buttons. */
export type Press = "left" | "right" | "middle";

/** The dark theme is the modern map in other colours. */
export const MAPS: Record<MapStyle, MapArt> = { original, modern, dark: modern };

function el<K extends keyof SVGElementTagNameMap>(
  name: K, attributes: Record<string, string | number> = {}, parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  parent?.append(node);
  return node;
}

function mapSvg(style: MapStyle): SVGSVGElement {
  const svg = el("svg", { viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`, class: `map ${style === "dark" ? "modern dark" : style}` });
  el("rect", { width: MAP_WIDTH, height: MAP_HEIGHT, class: "sea" }, svg);
  el("path", { d: MAPS[style].neutral, class: "neutral" }, svg);
  return svg;
}

/** A territory's shape without its lakes, which would show up as dots when outlined. */
function coast(style: MapStyle, t: TerritoryId): string {
  const { path } = MAPS[style].territories[t];
  // In the original map, outer edges start by going right and holes never do.
  return style !== "original" ? path : path.match(/M\d+ \d+h\d[^z]*z/g)!.join("");
}

/** A small, non-interactive picture of a map with sample owners. */
export function thumbnail(style: MapStyle): SVGSVGElement {
  const svg = mapSvg(style);
  if (style !== "original") el("path", { d: MAPS[style].lines, class: "lines" }, svg);
  MAPS[style].territories.forEach((t, i) => el("path", { d: t.path, class: "territory", "data-owner": (i * 7) % 3 }, svg));
  if (style === "original") el("path", { d: MAPS[style].lines, class: "lines" }, svg);
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

export interface Marks { from: TerritoryId | null; to: TerritoryId | null; targets: TerritoryId[] }

export class Board {
  hovered: TerritoryId | null = null;
  private style: MapStyle = "original";
  private shapes: SVGPathElement[] = [];
  private labels: { box: SVGRectElement; text: SVGTextElement }[] = [];
  private marks!: SVGGElement;
  private readonly host: HTMLElement;
  private readonly onPress: (territory: TerritoryId | null, press: Press) => void;
  private readonly onHover: () => void;

  constructor(
    host: HTMLElement,
    onPress: (territory: TerritoryId | null, press: Press) => void,
    onHover: () => void,
  ) {
    this.host = host;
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
      this.hovered = id;
      this.onHover();
    };
    host.addEventListener("pointerover", (e) => hover(at(e)));
    host.addEventListener("pointerleave", () => hover(null));
    host.addEventListener("focusin", (e) => hover(at(e)));
    host.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      this.onPress(at(e), "left");
    });
  }

  setStyle(style: MapStyle): void {
    this.style = style;
    const art = MAPS[style];
    const svg = mapSvg(style);
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "World map");
    if (style !== "original") el("path", { d: art.lines, class: "lines" }, svg);
    this.shapes = art.territories.map((t, i) =>
      el("path", { d: t.path, class: "territory", "data-territory": i, tabindex: 0, role: "button" }, svg));
    if (style === "original") el("path", { d: art.lines, class: "lines" }, svg);
    this.marks = el("g", { class: "marks" }, svg);
    const labels = el("g", { class: "labels" }, svg);
    this.labels = art.territories.map(() => {
      const g = el("g", {}, labels);
      return { box: el("rect", {}, g), text: el("text", {}, g) };
    });
    this.host.replaceChildren(svg);
  }

  render(s: GameState, marks: Marks): void {
    s.territories.forEach((t, i) => {
      const owner = t.owner === null ? "Unclaimed" : s.config.players[t.owner].name;
      this.shapes[i].setAttribute("data-owner", String(t.owner ?? "none"));
      this.shapes[i].setAttribute("aria-label", `${TERRITORIES[i].name}, ${owner}, ${t.armies} armies`);
      this.placeLabel(i, t.armies);
    });
    this.marks.replaceChildren();
    const outline = (t: TerritoryId, kind: string) =>
      el("path", { d: coast(this.style, t), class: kind }, this.marks);
    for (const t of marks.targets) outline(t, "target");
    if (marks.from !== null) outline(marks.from, "from");
    if (marks.to !== null) outline(marks.to, "to");
  }

  private placeLabel(t: TerritoryId, armies: number): void {
    const { box, text } = this.labels[t];
    const digits = String(armies);
    if (text.textContent === digits) return;
    text.textContent = digits;
    const [x, y] = MAPS[this.style].territories[t].label;
    if (this.style === "original") {
      // The original put a white box with its bottom left corner here, two characters wide.
      const width = Math.max(2, digits.length) * 5.6 + 1;
      set(box, { x, y: y - 11, width, height: 11 });
      set(text, { x: x + width / 2, y: y - 2 });
    } else {
      const width = Math.max(12, digits.length * 5 + 6);
      set(box, { x: x - width / 2, y: y - 6, width, height: 12, rx: 6 });
      set(text, { x, y: y + 3 });
    }
  }
}

function set(node: Element, attributes: Record<string, number>): void {
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
}
