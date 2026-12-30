// Helpers to draw with.
import { MAP_HEIGHT, MAP_WIDTH, type Art } from "./types.ts";

export function el<K extends keyof SVGElementTagNameMap>(
  name: K, attributes: Record<string, string | number> = {}, parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  parent?.append(node);
  return node;
}

/** An SVG as a picture, which browsers draw only once. "#land" is all land. */
export function landPicture(svg: SVGSVGElement, art: Art, filter: string, content: string): void {
  const land = art.territories.map((t) => t.path).join("") + art.neutral;
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">` +
    `<defs><path id="land" d="${land}"/><filter id="f" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">${filter}</filter></defs>${content}</svg>`;
  el("image", { href: "data:image/svg+xml," + encodeURIComponent(picture), width: MAP_WIDTH, height: MAP_HEIGHT, class: "picture" }, svg);
}
