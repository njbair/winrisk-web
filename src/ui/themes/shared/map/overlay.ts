import { MAP_HEIGHT, MAP_WIDTH } from "../../../map/types.ts";

/** A hidden canvas over the map, for animations. Its styles are in overlay.css. */
export function addOverlay(map: Element, id: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.id = id;
  canvas.className = "overlay";
  canvas.hidden = true;
  map.after(canvas);
  return canvas;
}

/** Shows an overlay, empty and as sharp as the screen, to draw on in the map's units. `scale` is how many of its pixels
 *  one unit has, or 0 if the map does not show. */
export function openOverlay(canvas: HTMLCanvasElement): { c: CanvasRenderingContext2D; scale: number } {
  canvas.hidden = false;
  const scale = canvas.getBoundingClientRect().width / MAP_WIDTH * Math.min(devicePixelRatio, 2);
  canvas.width = Math.round(MAP_WIDTH * scale);
  canvas.height = Math.round(MAP_HEIGHT * scale);
  const c = canvas.getContext("2d")!;
  c.scale(scale, scale);
  return { c, scale };
}
