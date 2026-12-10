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
  let best = COLOR_PALETTE[0];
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

  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return {
    hex: `#${toHex(r)}${toHex(g)}${toHex(b)}`,
    colorName: best.name,
    colorFamily: best.family,
  };
}

/**
 * Sample the central 50% of an image (where the garment sits, ignoring edges/background)
 * to extract dominant garment color in <5 ms.
 */
export function extractDominantColorFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number
): { hex: string; colorName: string; colorFamily: ColorFamily } {
  const xStart = Math.floor(width * 0.25);
  const xEnd = Math.floor(width * 0.75);
  const yStart = Math.floor(height * 0.25);
  const yEnd = Math.floor(height * 0.75);

  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let count = 0;

  for (let y = yStart; y < yEnd; y += 2) {
    for (let x = xStart; x < xEnd; x += 2) {
      const idx = (y * width + x) * 4;
      const a = data[idx + 3];
      if (a < 128) continue;
      rSum += data[idx];
      gSum += data[idx + 1];
      bSum += data[idx + 2];
      count++;
    }
  }

  if (count === 0) {
    return { hex: '#334155', colorName: 'Slate Gray', colorFamily: 'gray' };
  }

  return classifyRgb(rSum / count, gSum / count, bSum / count);
}

/** Score color harmony across an outfit's garments (0 to 25 points). */
export function scoreColorHarmony(families: ColorFamily[]): number {
  if (families.length <= 1) return 18;
  const unique = Array.from(new Set(families));
  const nonNeutrals = unique.filter((f) => !NEUTRAL_FAMILIES.has(f));

  // Classic: all neutrals, or 1 accent + neutrals
  if (nonNeutrals.length === 0) {
    return unique.length >= 2 ? 22 : 16; // Slight boost for tonal contrast over monochrome
  }
  if (nonNeutrals.length === 1) {
    return 25;
  }
  // Complementary pairs that work well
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
  // Too many clashing brights
  return Math.max(4, 15 - nonNeutrals.length * 4);
}
