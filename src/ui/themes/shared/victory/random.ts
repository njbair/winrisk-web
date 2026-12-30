export const between = (low: number, high: number): number => low + Math.random() * (high - low);

/** A copy in random order. */
export function shuffled<T>(list: readonly T[]): T[] {
  return list.map((item) => ({ item, order: Math.random() })).sort((a, b) => a.order - b.order).map(({ item }) => item);
}
