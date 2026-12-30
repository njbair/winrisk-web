import { el } from "../../shared/map/svg.ts";

/** How the players' territories differ: solid, striped and dotted. */
const DRAWINGS = [
  [`<path fill="#37c967" d="M0 0h4v4h-4z"/>`, ""],
  [`<path fill="#06200e" d="M0 0h4v4h-4z"/><path fill="#37c967" d="M0 0h1.4v4h-1.4z"/>`, "rotate(45)"],
  [`<path fill="#03110a" d="M0 0h4v4h-4z"/><path fill="#37c967" d="M0 0h1.3v1.3h-1.3zM2 2h1.3v1.3h-1.3z"/>`, ""],
];

let added = false;

/** Adds the patterns to the page, once. In a drawing of their own that is never hidden, because the maps in setup use them too. */
export function addPatterns(): void {
  if (added) return;
  added = true;
  const svg = el("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position: absolute" }, document.body);
  DRAWINGS.forEach(([drawing, patternTransform], i) => {
    el("pattern", { id: `monochrome-${i}`, width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform }, svg).innerHTML = drawing;
  });
}
