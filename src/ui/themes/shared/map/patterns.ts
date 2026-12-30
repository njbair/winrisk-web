import { el } from "../../../map/svg.ts";

/** Returns what adds a map's fill patterns to the page, but only the first time. They get a drawing of their own that is
 *  never hidden, because the maps in setup use them too. */
export function patternsOnce(draw: (svg: SVGSVGElement) => void): () => void {
  let added = false;
  return () => {
    if (added) return;
    added = true;
    draw(el("svg", { width: 0, height: 0, "aria-hidden": "true", style: "position: absolute" }, document.body));
  };
}
