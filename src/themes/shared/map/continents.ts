// The names, bonuses and edges of the continents, and the grid of an atlas.
import { CONTINENTS, TERRITORIES } from "../../../engine/index.ts";
import { el } from "../../../ui/map/svg.ts";
import { landPicture } from "./land-picture.ts";
import { MAP_HEIGHT, MAP_WIDTH, type Art } from "../../../ui/map/types.ts";

/** A faint grid over the sea, as in an atlas. */
export const GRID = Array.from({ length: 12 }, (_, i) => `M${(i + 0.5) * MAP_WIDTH / 12} 0V${MAP_HEIGHT}`).join("") +
  Array.from({ length: 8 }, (_, i) => `M0 ${MAP_HEIGHT / 2 + (i - 3.5) * MAP_WIDTH / 12}H${MAP_WIDTH}`).join("");

/** Where the sea has room for the names and bonuses of the continents, indexed like CONTINENTS. */
const CONTINENT_LABELS = [[43, 184], [113, 322], [244, 164], [278, 318], [590, 164], [604, 280]] as const;

export function nameContinents(svg: SVGSVGElement, short = false): void {
  const g = el("g", { class: "continents", "aria-hidden": "true" }, svg);
  CONTINENTS.forEach(({ name, bonus }, i) => {
    const [x, y] = CONTINENT_LABELS[i]!;
    el("text", { x, y }, g).textContent = short ? name.replace(/^(N|S)\w+ /, "$1. ") : name;
    el("text", { x, y: y + 9.5, class: "bonus" }, g).textContent = `+${bonus}`;
  });
}

/** The land of all continents that pass the test, as a path. */
export function landOf(art: Art, test: (continent: number) => boolean): string {
  return art.territories.map((t, i) => test(TERRITORIES[i].continent) ? t.path : "").join("");
}

/** Lies over the territories and draws each continent's edge as a glowing coastline, also where it meets another continent. */
export function paintGlowingEdges(svg: SVGSVGElement, art: Art, colour: string): void {
  // This covers the dark borders along the coast, but not those inside a continent: it is where the continent as a whole,
  // slightly blurred, is neither solid nor empty.
  const steep = (slope: number, start: number, name: string) =>
    `<feComponentTransfer in="soft" result="${name}"><feFuncA type="linear" slope="${slope}" intercept="${start}"/></feComponentTransfer>`;
  landPicture(svg, art, `<feGaussianBlur stdDeviation="0.55" result="soft"/>${steep(5, -4.1, "inside")}${steep(7, -0.7, "outside")}` +
    `<feFlood flood-color="${colour}"/><feComposite in2="outside" operator="in"/><feComposite in2="inside" operator="out"/>`,
    [...CONTINENTS.map((_, c) => landOf(art, (x) => x === c)), art.neutral]
      .map((d) => `<path d="${d}" stroke="#000" stroke-width="0.5" filter="url(#f)"/>`).join(""));
}
