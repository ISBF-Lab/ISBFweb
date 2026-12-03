const UNITS = [
  1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000,
];

/**
 * How many members one dot stands for: the smallest unit from a fixed ladder that keeps
 * the dot count at or under `maxDots`. One dot is one member while the community is small.
 */
export function dotPlan(members, maxDots) {
  const n = Math.max(0, Math.round(members || 0));
  for (const unit of UNITS) {
    const count = Math.ceil(n / unit);
    if (count <= maxDots) {
      return { unit, count };
    }
  }
  const unit = UNITS[UNITS.length - 1];
  return { unit, count: Math.ceil(n / unit) };
}
