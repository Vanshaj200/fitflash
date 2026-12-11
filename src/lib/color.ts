import type { ColorFamily } from '../types';

interface ColorRef {
  family: ColorFamily;
  name: string;
  r: number;
  g: number;
  b: number;
  neutral: boolean;
}

const COLOR_PALETTE: ColorRef[] = [
  { family: 'black', name: 'Charcoal Black', r: 24, g: 24, b: 27, neutral: true },
  { family: 'white', name: 'Crisp White', r: 245, g: 245, b: 245, neutral: true },
  { family: 'gray', name: 'Slate Gray', r: 120, g: 125, b: 135, neutral: true },
  { family: 'navy', name: 'Deep Navy', r: 28, g: 45, b: 85, neutral: true },
  { family: 'blue', name: 'Sky Blue', r: 70, g: 130, b: 210, neutral: false },
  { family: 'beige', name: 'Warm Beige', r: 214, g: 196, b: 168, neutral: true },
  { family: 'brown', name: 'Espresso Brown', r: 112, g: 72, b: 45, neutral: true },
  { family: 'green', name: 'Olive Green', r: 85, g: 115, b: 70, neutral: false },
  { family: 'red', name: 'Crimson Red', r: 185, g: 45, b: 55, neutral: false },
  { family: 'pink', name: 'Blush Pink', r: 225, g: 145, b: 165, neutral: false },
  { family: 'yellow', name: 'Mustard Gold', r: 215, g: 165, b: 45, neutral: false },
  { family: 'purple', name: 'Plum Purple', r: 120, g: 65, b: 150, neutral: false },
];

const NEUTRAL_FAMILIES = new Set<ColorFamily>([
  'black',
  'white',
  'gray',
  'navy',
  'beige',
  'brown',
]);

/** Map an RGB triplet to the nearest named color family. */
export function classifyRgb(r: number, g: number, b: number): {
  hex: string;
  colorName: string;
  colorFamily: ColorFamily;
} {
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  const chroma = maxC - minC;
  const brightness = (r + g + b) / 3;

  let best = COLOR_PALETTE[0];

  // Low-chroma neutral pixels stay black/gray/white instead of drifting into Warm Beige under shadows.
  if (chroma <= 18) {
    if (brightness < 65) {
      best = COLOR_PALETTE[0];
    } else if (brightness >= 192) {
      best = COLOR_PALETTE[1];
    } else {
      best = COLOR_PALETTE[2];
    }
  } else if (r - g >= 18 && r - b >= 12 && b >= g - 10 && g >= 105 && r >= 150) {
    // Pastel/light pink shirts have R > B >= G-10 with mid/high G, distinguishing them from warm beige (G > B) and deep red.
    best = COLOR_PALETTE.find((c) => c.family === 'pink') ?? COLOR_PALETTE[9];
  } else {
    let bestDist = Infinity;

    for (const ref of COLOR_PALETTE) {
      const dr = r - ref.r;
      const dg = g - ref.g;
      const db = b - ref.b;
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        best = ref;
      }
    }
  }

  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return {
    hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
    colorName: best.name,
    colorFamily: best.family,
  };
}

/**
 * Sample foreground garment pixels using corner-background rejection and
 * dominant color-bucket voting (avoids averaging black pants + white background into green/gray).
 */
export function extractDominantColorFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { hex: string; colorName: string; colorFamily: ColorFamily } {
  if (width < 4 || height < 4) {
    return { hex: '#334155', colorName: 'Slate Gray', colorFamily: 'gray' };
  }

  // Sample all 4 outer corners individually so light studio walls & shaded floors both reject cleanly.
  const corners = [
    [1, 1],
    [width - 2, 1],
    [1, height - 2],
    [width - 2, height - 2],
  ];
  const cornerColors = corners.map(([cx, cy]) => {
    const idx = (cy * width + cx) * 4;
    return [data[idx], data[idx + 1], data[idx + 2]] as const;
  });

  const xStart = Math.floor(width * 0.18);
  const xEnd = Math.floor(width * 0.82);
  const yStart = Math.floor(height * 0.15);
  const yEnd = Math.floor(height * 0.85);
  const coreXStart = Math.floor(width * 0.28);
  const coreXEnd = Math.floor(width * 0.72);
  const coreYStart = Math.floor(height * 0.35);
  const coreYEnd = Math.floor(height * 0.8);

  const fgBuckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  const allBuckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  let fgCount = 0;
  let allCount = 0;

  const addSample = (
    map: Map<string, { count: number; r: number; g: number; b: number }>,
    r: number,
    g: number,
    b: number,
    weight: number
  ) => {
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const entry = map.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    entry.count += weight;
    entry.r += r * weight;
    entry.g += g * weight;
    entry.b += b * weight;
    map.set(key, entry);
  };

  for (let y = yStart; y < yEnd; y += 2) {
    for (let x = xStart; x < xEnd; x += 2) {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] < 128) continue;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const inCore = x >= coreXStart && x <= coreXEnd && y >= coreYStart && y <= coreYEnd;
      const weight = inCore ? 3 : 1;

      addSample(allBuckets, r, g, b, weight);
      allCount++;

      let minCornerDiff = Infinity;
      for (const [cr, cg, cb] of cornerColors) {
        const diff = Math.abs(r - cr) + Math.abs(g - cg) + Math.abs(b - cb);
        if (diff < minCornerDiff) minCornerDiff = diff;
      }
      if (minCornerDiff > 25) {
        addSample(fgBuckets, r, g, b, weight);
        fgCount++;
      }
    }
  }

  if (allCount === 0) {
    return { hex: '#334155', colorName: 'Slate Gray', colorFamily: 'gray' };
  }

  // Use foreground-only histogram when enough foreground pixels exist (>8%); else full center
  const targetBuckets = fgCount >= Math.max(12, allCount * 0.08) ? fgBuckets : allBuckets;
  let topBucket: { count: number; r: number; g: number; b: number } | null = null;
  for (const b of targetBuckets.values()) {
    if (!topBucket || b.count > topBucket.count) {
      topBucket = b;
    }
  }

  if (!topBucket) {
    return { hex: '#334155', colorName: 'Slate Gray', colorFamily: 'gray' };
  }

  return classifyRgb(
    topBucket.r / topBucket.count,
    topBucket.g / topBucket.count,
    topBucket.b / topBucket.count
  );
}

/** Score color harmony across an outfit's garments (0 to 25 points). */
export function scoreColorHarmony(families: ColorFamily[]): number {
  if (families.length <= 1) return 18;
  const unique = Array.from(new Set(families));
  const nonNeutrals = unique.filter((f) => !NEUTRAL_FAMILIES.has(f));

  if (nonNeutrals.length === 0) {
    return unique.length >= 2 ? 22 : 16;
  }
  if (nonNeutrals.length === 1) {
    return 25;
  }
  const pair = new Set(nonNeutrals);
  if (
    nonNeutrals.length === 2 &&
    ((pair.has('blue') && pair.has('green')) ||
      (pair.has('blue') && pair.has('yellow')) ||
      (pair.has('green') && pair.has('yellow')) ||
      (pair.has('pink') && pair.has('blue')))
  ) {
    return 18;
  }
  return Math.max(4, 15 - nonNeutrals.length * 4);
}
