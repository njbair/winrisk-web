import { el } from "../../../map/svg.ts";
import { patternsOnce } from "../../shared/map/patterns.ts";

/** How the players' territories differ: solid, striped and dotted. */
const DRAWINGS = [
  [`<path fill="#37c967" d="M0 0h4v4h-4z"/>`, ""],
  [`<path fill="#06200e" d="M0 0h4v4h-4z"/><path fill="#37c967" d="M0 0h1.4v4h-1.4z"/>`, "rotate(45)"],
  [`<path fill="#03110a" d="M0 0h4v4h-4z"/><path fill="#37c967" d="M0 0h1.3v1.3h-1.3zM2 2h1.3v1.3h-1.3z"/>`, ""],
];

export const addPatterns = patternsOnce((svg) => {
  DRAWINGS.forEach(([drawing, patternTransform], i) => {
    el("pattern", { id: `monochrome-${i}`, width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform }, svg).innerHTML = drawing;
  });
});
