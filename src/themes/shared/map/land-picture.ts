import { el } from "../../../ui/map/svg.ts";
import { MAP_HEIGHT, MAP_WIDTH, type Art } from "../../../ui/map/types.ts";

/** An SVG as a picture, which browsers draw only once. "#land" is all land. */
export function landPicture(svg: SVGSVGElement, art: Art, filter: string, content: string): void {
  const land = art.territories.map((t) => t.path).join("") + art.neutral;
  const picture = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_WIDTH} ${MAP_HEIGHT}" width="${MAP_WIDTH}" height="${MAP_HEIGHT}">` +
    `<defs><path id="land" d="${land}"/><filter id="f" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">${filter}</filter></defs>${content}</svg>`;
  el("image", { href: "data:image/svg+xml," + encodeURIComponent(picture), width: MAP_WIDTH, height: MAP_HEIGHT, class: "picture" }, svg);
}
