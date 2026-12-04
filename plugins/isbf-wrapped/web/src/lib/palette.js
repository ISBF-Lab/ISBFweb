/*
 * Category hues. Six slots validated as a ring (adjacent pairs, last next to first) on the
 * ink ground: lightness band, chroma floor, CVD and normal-vision separation, contrast.
 * The values live in main.css as .hue-0 … .hue-5; “其他” and anything past six is .hue-o.
 */
export const HUES = 6;

export const catKey = (c) => c.slug || c.n;

/** Community categories take hues in their ranked order; “其他” stays neutral. */
export function hueMap(rows) {
  const map = new Map();
  let k = 0;
  (rows || []).forEach((r) => {
    if (!r.other && k < HUES) {
      map.set(catKey(r), k++);
    }
  });
  return map;
}

/**
 * The viewer's categories reuse the community hue of the same category, so 学习 looks the
 * same in both acts. Categories the community view merged into “其他” take the free hues.
 */
export function personalHueMap(community, mine) {
  const map = new Map(community);
  const used = new Set(map.values());
  let k = 0;
  (mine || []).forEach((c) => {
    const key = catKey(c);
    if (map.has(key)) {
      return;
    }
    while (used.has(k)) {
      k++;
    }
    if (k < HUES) {
      map.set(key, k);
      used.add(k);
    }
  });
  return map;
}

export function hueClass(map, c) {
  const k = c && map.get(catKey(c));
  return k == null ? "hue-o" : `hue-${k}`;
}

/**
 * Splits `count` marks across rows in proportion to their values (largest remainder), so the
 * marks add up exactly. Rows without a value get none.
 */
export function apportion(values, count) {
  const total = values.reduce((a, v) => a + (v || 0), 0);
  if (!total || !count) {
    return values.map(() => 0);
  }
  const raw = values.map((v) => ((v || 0) / total) * count);
  const out = raw.map(Math.floor);
  let left = count - out.reduce((a, v) => a + v, 0);
  raw
    .map((v, i) => [v - Math.floor(v), i])
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .forEach(([, i]) => {
      if (left > 0 && values[i]) {
        out[i]++;
        left--;
      }
    });
  return out;
}
