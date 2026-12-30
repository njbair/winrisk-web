/** The original put a white box with its bottom left corner at a territory's label position, at least two characters wide. */
export function counter([x, y]: readonly number[], digits: number) {
  const width = Math.max(2, digits) * 5.6 + 1;
  return { box: { x, y: y - 11, width, height: 11 }, text: { x: x + width / 2, y: y - 2 } };
}
