export function counter([x, y]: readonly number[], digits: number) {
  const width = digits * 10 + 4;
  return { box: { x: x - width / 2, y: y - 9, width, height: 18 }, text: { x: x + 1, y: y + 7 } };
}
