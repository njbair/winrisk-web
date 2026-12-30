/** Creates an SVG element, and adds it to `parent` if there is one. */
export function el<K extends keyof SVGElementTagNameMap>(
  name: K, attributes: Record<string, string | number> = {}, parent?: Element,
): SVGElementTagNameMap[K] {
  const node = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  parent?.append(node);
  return node;
}
