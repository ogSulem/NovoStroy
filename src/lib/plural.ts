/**
 * Русское склонение после числа: 1 лист, 2 листа, 5 листов.
 * Общий помощник для всех подписей: «3 куска», а не «3 кусков».
 */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}
