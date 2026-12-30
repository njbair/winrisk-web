export function counter([x, y]: readonly number[], digits: number) {
  const width = Math.max(14, digits * 5 + 6);
  return { box: { x: x - width / 2, y: y - 7, width, height: 14, rx: 7 }, text: { x, y: y + 3.1 } };
}
