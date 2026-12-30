// The Monochrome theme's afterglow. Phosphor goes on glowing for a while, so what disappears from the map leaves a ghost that fades.
const SVG = "http://www.w3.org/2000/svg";

/** On fast computer turns, the oldest ones go early. */
const MOST = 12;

/** Fades a copy of what was there, first quickly and then slowly. `layer` is the group on the map that it belongs in. */
export function leaveGhost(layer: SVGGElement, parts: readonly Element[], strength: number, seconds: number): void {
  if (!parts.length || document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ghost = document.createElementNS(SVG, "g");
  ghost.append(...parts);
  layer.append(ghost);
  while (layer.childElementCount > MOST) layer.firstElementChild!.remove();
  // In small steps, and the colours instead of the group as a whole, as Firefox is slow to blend large patterned shapes.
  const fade = [strength, strength * 0.45, strength * 0.15, 0];
  ghost.animate({ fillOpacity: fade, strokeOpacity: fade, offset: [0, 0.25, 0.6, 1], easing: ["steps(5)", "steps(7)", "steps(8)"] }, seconds * 1000)
    .addEventListener("finish", () => ghost.remove());
}
