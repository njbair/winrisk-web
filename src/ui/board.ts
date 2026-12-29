// Draws the map and reports clicks. Knows nothing about the rules.
import { CONTINENTS, TERRITORIES, territoriesOf, WORLD_MAPS, type GameState, type TerritoryId, type WorldMap } from "../engine/index.ts";
import { modern } from "./maps/modern.ts";
import { original } from "./maps/original.ts";
import { parchment } from "./maps/parchment.ts";
import { MAP_HEIGHT, MAP_WIDTH, type MapArt } from "./maps/types.ts";
import { Zoom } from "./zoom.ts";

export type MapStyle = "original" | "modern" | "dark" | "parchment";
/** Named after the original's mouse buttons. */
export type Press = "left" | "right" | "middle";

/** The dark theme is the modern map in other colours. */
export const MAPS: Record<MapStyle, MapArt> = { original, modern, dark: modern, parchment };

function artFor(style: MapStyle, world: WorldMap): Pick<MapArt, "territories" | "neutral" | "lines"> {
  const { territories, traditional, neutral, lines, borders } = MAPS[style];
  return {
    territories: world === "winrisk" ? territories : territories.map((t, i) => traditional[i] ?? t),
    neutral,
    lines: lines + (borders?.[world] ?? ""),
  };
}
type Art = ReturnType<typeof artFor>;

function el<K extends keyof SVGElementTagNameMap>(
  name: K, attributes: Record<string, string | number> = {}, parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  parent?.append(node);
  return node;
}

function mapSvg(style: MapStyle, art: Art): SVGSVGElement {
  const svg = el("svg", { viewBox: `0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`, class: `map ${style === "dark" ? "modern dark" : style}` });
  el("rect", { width: MAP_WIDTH, height: MAP_HEIGHT, class: "sea" }, svg);
  if (style === "parchment") paintLand(svg, art);
  el("path", { d: art.neutral, class: "neutral" }, svg);
  return svg;
}

/** Worn paper: fine dark grain, faint brown stains and pale scuffs. A separate picture, so that browsers draw it only once. */
const WEAR = "data:image/svg+xml," + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">` + [
    // How fine, how detailed, then red, green and blue, and how strong and how common.
    [0.9, 2, 0.24, 0.13, 0.04, 0.7, -0.295],
    [0.018, 4, 0.36, 0.2, 0.06, 0.9, -0.44],
    [0.3, 3, 1, 0.96, 0.85, 1.25, -0.735],
  ].map(([fine, detail, r, g, b, strength, common], i) =>
    `<filter id="f${i}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${fine}" numOctaves="${detail}" seed="${i + 7}"/>` +
    `<feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${strength} 0 0 0 ${common}"/></filter>` +
    `<rect width="100%" height="100%" filter="url(#f${i})"/>`).join("") + "</svg>");

let paintings = 0;

/** Parchment land: pale inside, with each continent's colour soaking in from its coast. */
function paintLand(svg: SVGSVGElement, art: Art): void {
  // Each picture needs its own IDs, because the setup window shows this map too.
  const coastId = `coast-${++paintings}`, dotId = `dot-${paintings}`, shadowId = `shadow-${paintings}`;
  const defs = el("defs", {}, svg);
  const filter = el("filter", { id: coastId, x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs);
  el("feGaussianBlur", { in: "SourceAlpha", stdDeviation: 6 }, filter);
  const edge = el("feComponentTransfer", { result: "edge" }, filter);
  el("feFuncA", { type: "table", tableValues: "1 1 0.9 0.4 0.12" }, edge);
  el("feComposite", { in: "SourceGraphic", in2: "edge", operator: "in" }, filter);
  const dot = el("marker", { id: dotId, viewBox: "-2 -2 4 4", markerWidth: 4, markerHeight: 4, markerUnits: "userSpaceOnUse" }, defs);
  el("circle", { r: 1.9, class: "dot" }, dot);
  // One shadow for all land, under everything, so that no continent darkens the next.
  el("feGaussianBlur", { stdDeviation: 1 }, el("filter", { id: shadowId, x: "-5%", y: "-5%", width: "110%", height: "110%" }, defs));
  const land = art.territories.map((t) => t.path).join("") + art.neutral;
  el("path", { d: land, class: "shadow", transform: "translate(1.2 1.8)", filter: `url(#${shadowId})` }, svg);
  CONTINENTS.forEach((_, c) => {
    const d = art.territories.filter((_, t) => TERRITORIES[t].continent === c).map((t) => t.path).join("");
    el("path", { d, class: "coast" }, svg);
    el("path", { d, class: "land" }, svg);
    el("path", { d, class: `soak c${c}`, filter: `url(#${coastId})` }, svg);
  });
  const routes = el("path", { d: art.lines, class: "lines" }, svg);
  for (const end of ["start", "mid", "end"]) routes.setAttribute(`marker-${end}`, `url(#${dotId})`);
  // Under the names and the army counters, which stay clear.
  el("image", { href: WEAR, width: MAP_WIDTH, height: MAP_HEIGHT, class: "wear" }, svg);
}

/** A territory's shape without its lakes, which would show up as dots when outlined. */
function coast(style: MapStyle, path: string): string {
  // In the original map, outer edges start by going right and holes never do.
  return style !== "original" ? path : path.match(/M\d+ \d+h\d[^z]*z/g)!.join("");
}

/** A small, non-interactive picture of a map with sample owners. */
export function thumbnail(style: MapStyle): SVGSVGElement {
  const art = artFor(style, "winrisk");
  const svg = mapSvg(style, art);
  if (style === "modern" || style === "dark") el("path", { d: art.lines, class: "lines" }, svg);
  art.territories.forEach((t, i) => el("path", { d: t.path, class: "territory", "data-owner": (i * 7) % 3 }, svg));
  if (style === "original") el("path", { d: art.lines, class: "lines" }, svg);
  if (style === "parchment") {
    // Owners show on the counters here, drawn large enough to see at this size.
    art.territories.forEach((t, i) => el("circle", { cx: t.label[0], cy: t.label[1], r: 11, class: "counter", "data-owner": (i * 7) % 3 }, svg));
  }
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

export interface Marks { from: TerritoryId | null; to: TerritoryId | null; targets: TerritoryId[] }

export class Board {
  hovered: TerritoryId | null = null;
  readonly zoom: Zoom;
  private world: WorldMap | null = null;
  private style: MapStyle = "original";
  private art!: Art;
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
    this.style = style;
    if (world !== this.world) this.zoom.reset();
    this.world = world;
    const art = this.art = artFor(style, world);
    const svg = mapSvg(style, art);
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "World map");
    if (style === "modern" || style === "dark") el("path", { d: art.lines, class: "lines" }, svg);
    this.shapes = art.territories.map((t, i) =>
      el("path", { d: t.path, class: "territory", "data-territory": i, tabindex: 0, role: "button", "aria-label": WORLD_MAPS[world][i].name }, svg));
    if (style === "original") el("path", { d: art.lines, class: "lines" }, svg);
    this.marks = el("g", { class: "marks" }, svg);
    const names = el("g", { class: "names", "aria-hidden": "true" }, svg);
    for (const { name } of art.territories) {
      name?.lines.forEach((line, i) => el("text", { x: name.at[0], y: name.at[1] + i * 6.6 }, names).textContent = line);
    }
    const labels = el("g", { class: "labels" }, svg);
    this.labels = art.territories.map(() => {
      const g = el("g", {}, labels);
      return { box: el("rect", {}, g), text: el("text", {}, g) };
    });
    this.host.replaceChildren(svg);
    this.zoom.apply();
  }

  /** `s` must be on the map last given to `setStyle`. */
  render(s: GameState, marks: Marks): void {
    const territories = territoriesOf(s);
    s.territories.forEach((t, i) => {
      const owner = t.owner === null ? "Unclaimed" : s.config.players[t.owner].name;
      this.shapes[i].setAttribute("data-owner", String(t.owner ?? "none"));
      this.shapes[i].setAttribute("aria-label", `${territories[i].name}, ${owner}, ${t.armies} armies`);
      this.labels[i].box.setAttribute("data-owner", String(t.owner ?? "none"));
      this.placeLabel(i, t.armies);
    });
    this.marks.replaceChildren();
    const outline = (t: TerritoryId, kind: string) =>
      el("path", { d: coast(this.style, this.art.territories[t].path), class: kind }, this.marks);
    for (const t of marks.targets) outline(t, "target");
    if (marks.from !== null) outline(marks.from, "from");
    if (marks.to !== null) outline(marks.to, "to");
  }

  private placeLabel(t: TerritoryId, armies: number): void {
    const { box, text } = this.labels[t];
    const digits = String(armies);
    if (text.textContent === digits) return;
    text.textContent = digits;
    const [x, y] = this.art.territories[t].label;
    if (this.style === "original") {
      // The original put a white box with its bottom left corner here, two characters wide.
      const width = Math.max(2, digits.length) * 5.6 + 1;
      set(box, { x, y: y - 11, width, height: 11 });
      set(text, { x: x + width / 2, y: y - 2 });
    } else if (this.style === "parchment") {
      const width = Math.max(14, digits.length * 5 + 6);
      set(box, { x: x - width / 2, y: y - 7, width, height: 14, rx: 7 });
      set(text, { x, y: y + 3.1 });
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
