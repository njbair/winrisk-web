import type { Counter } from "../../theme.ts";

/** A rounded box around an army count, for the themes whose map has the class "standard". */
export function standardCounter([x, y]: readonly number[], digits: number): Counter & Required<Pick<Counter, "box">> {
  const width = Math.max(12, digits * 5 + 6);
  return { box: { x: x - width / 2, y: y - 6, width, height: 12, rx: 6 }, text: { x, y: y + 3 } };
}
