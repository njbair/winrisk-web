/** A hidden canvas over the map, for animations. Its styles are in overlay.css. */
export function addOverlay(map: Element, id: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.id = id;
  canvas.className = "overlay";
  canvas.hidden = true;
  map.after(canvas);
  return canvas;
}
