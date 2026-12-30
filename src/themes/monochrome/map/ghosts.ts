// The afterglow. Phosphor goes on glowing for a while, so what disappears from the map leaves a ghost that fades.
import type { TerritoryId } from "../../../engine/index.ts";
import type { MapParts, ThemeMap } from "../../theme.ts";
import { el } from "../../shared/map/svg.ts";

/** On fast computer turns, the oldest ones go early. */
const MOST = 12;

/** Fades a copy of what was there, first quickly and then slowly. `layer` is the group on the map that it belongs in. */
function leaveGhost(layer: SVGGElement, parts: readonly Element[], strength: number, seconds: number): void {
  if (!parts.length || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ghost = el("g");
  ghost.append(...parts);
  layer.append(ghost);
  while (layer.childElementCount > MOST) layer.firstElementChild!.remove();
  // In small steps, and the colours instead of the group as a whole, as Firefox is slow to blend large patterned shapes.
  const fade = [strength, strength * 0.45, strength * 0.15, 0];
  ghost.animate({ fillOpacity: fade, strokeOpacity: fade, offset: [0, 0.25, 0.6, 1], easing: ["steps(5)", "steps(7)", "steps(8)"] }, seconds * 1000)
    .addEventListener("finish", () => ghost.remove());
}

/** Whose pattern a territory shows now, if any. */
function litBy(shape: SVGPathElement): string | null {
  const owner = shape.getAttribute("data-owner");
  const dark = shape.ownerSVGElement!.classList.contains("dimmed") && !shape.classList.contains("involved");
  return owner === "none" || dark ? null : owner;
}

function shadeOf({ art }: MapParts, territories: readonly TerritoryId[], fill: string): SVGPathElement {
  const shade = el("path", { d: territories.map((t) => art.territories[t]!.path).join(""), class: "shade" });
  shade.style.fill = fill;
  return shade;
}

export const afterglow: ThemeMap["afterglow"] = {
  during(parts, draw) {
    const { shapes, labels, marks, ghosts } = parts;
    const lands = shapes.map(litBy), counts = labels.map(({ text }) => text.cloneNode(true) as Element);
    const before = [...marks.children];
    draw();
    // One shape for each owner, as up to 40 patterned ones are slow to draw.
    const gone = lands.map((owner, t) => owner === litBy(shapes[t]!) ? null : owner);
    leaveGhost(ghosts.land, ["0", "1", "2"].filter((owner) => gone.includes(owner)).map((owner) =>
      shadeOf(parts, gone.flatMap((was, t) => was === owner ? [t] : []), `url("#mono-${owner}")`)), 0.75, 1.5);
    // The marks are new each time, but most of them look the same. The dark edges under the arrows never glowed.
    const now = new Set([...marks.children].map((mark) => mark.outerHTML));
    leaveGhost(ghosts.land, before.filter((mark) => !mark.classList.contains("under") && !now.has(mark.outerHTML)), 0.8, 1.3);
    leaveGhost(ghosts.counts, counts.filter((count, t) => count.textContent && count.textContent !== labels[t]!.text.textContent && lands[t] !== null), 0.6, 1);
  },
  leave(parts, t) {
    const shape = parts.shapes[t]!, unclaimed = shape.getAttribute("data-owner") === "none";
    // Dark land in an attack does not light up.
    if (unclaimed || litBy(shape) !== null) leaveGhost(parts.ghosts.land, [shadeOf(parts, [t], "#6dffa0")], unclaimed ? 0.25 : 0.45, 1);
  },
};
