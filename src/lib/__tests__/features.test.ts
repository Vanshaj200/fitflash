import { describe, expect, it } from 'vitest';
import { recommendTop3Outfits } from '../recommender';
import { buildSampleWardrobe } from '../sampleWardrobe';
import { createFallbackWeather, wmoCodeToLabel } from '../weather';
import { classifyRgb, extractDominantColorFromImageData } from '../color';
import { detectBottomSilhouetteHint, resolveClassificationWithSilhouette } from '../tagger';
import { computeOutfitCropBox } from '../faceFilter';
import worker from '../../../worker/telemetry-worker';
import type { Garment } from '../../types';

function makeGarment(overrides: Partial<Garment>): Garment {
  return {
    id: crypto.randomUUID(),
    name: 'Test Item',
    imageDataUrl: 'data:image/webp;base64,AA==',
    layer: 'base_top',
    category: 't-shirt',
    colorHex: '#ffffff',
    colorName: 'Crisp White',
    colorFamily: 'white',
    material: 'cotton',
    warmth: 1,
    waterResistant: false,
    seasons: ['summer', 'spring', 'winter', 'rainy'],
    occasions: ['casual', 'work'],
    styleProfile: 'unisex',
    wearCount: 0,
    createdAt: Date.now(),
    taggedBy: 'sample',
    ...overrides,
  };
}

describe('FitFlash Full Feature & Edge Case Suite', () => {
  it('pairs mid_layer sweater + bottom when wardrobe has zero base_top items', () => {
    const garments: Garment[] = [
      makeGarment({ id: 'sw1', name: 'Gray Wool Sweater', layer: 'mid_layer', category: 'sweater', material: 'wool', warmth: 2 }),
      makeGarment({ id: 'bt1', name: 'Navy Denim Jeans', layer: 'bottom', category: 'jeans', material: 'denim', colorFamily: 'navy', warmth: 2 }),
    ];
    const res = recommendTop3Outfits({
      garments,
      weather: createFallbackWeather('winter'),
      occasion: 'casual',
      vibe: 'cozy',
      styleProfile: 'menswear',
    });

    expect(res.recommendations).toHaveLength(1);
    expect(res.recommendations[0].items.map((i) => i.id)).toEqual(['sw1', 'bt1']);
  });

  it('keeps pinned 3rd+ shoe and pinned summer jacket when anchorGarmentId is set', () => {
    const base = buildSampleWardrobe();
    const thirdShoe = makeGarment({
      id: 'shoe-pinned',
      name: 'Red Canvas Sneakers',
      layer: 'footwear',
      category: 'sneakers',
      colorFamily: 'red',
      seasons: ['summer', 'spring'],
      occasions: ['casual'],
    });
    const garments = [...base, thirdShoe];

    const shoeRes = recommendTop3Outfits({
      garments,
      weather: createFallbackWeather('summer'),
      occasion: 'casual',
      vibe: 'any',
      styleProfile: 'menswear',
      anchorGarmentId: 'shoe-pinned',
    });
    expect(shoeRes.recommendations.length).toBeGreaterThan(0);
    expect(shoeRes.recommendations.every((r) => r.items.some((i) => i.id === 'shoe-pinned'))).toBe(true);

    const jacketSample = base.find((g) => g.layer === 'outerwear' && g.styleProfile === 'menswear')!;
    const summerJacketRes = recommendTop3Outfits({
      garments,
      weather: createFallbackWeather('summer'),
      occasion: 'work',
      vibe: 'any',
      styleProfile: 'menswear',
      anchorGarmentId: jacketSample.id,
    });
    expect(summerJacketRes.recommendations.length).toBeGreaterThan(0);
    expect(summerJacketRes.recommendations[0].items.some((i) => i.id === jacketSample.id)).toBe(true);
  });

  it('rotates away from recently worn garments', () => {
    const topFresh = makeGarment({ id: 'top-fresh', colorFamily: 'navy' });
    const topWorn = makeGarment({ id: 'top-worn', colorFamily: 'navy', lastWornAt: Date.now() - 1000 * 60 * 60 });
    const bottom = makeGarment({ id: 'bot', layer: 'bottom', category: 'chinos', colorFamily: 'beige' });

    const res = recommendTop3Outfits({
      garments: [topWorn, topFresh, bottom],
      weather: createFallbackWeather('spring'),
      occasion: 'casual',
      vibe: 'any',
      styleProfile: 'unisex',
    });

    expect(res.recommendations[0].items.some((i) => i.id === 'top-fresh')).toBe(true);
  });

  it('extracts center garment color while ignoring outer background pixels', () => {
    const w = 40;
    const h = 40;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const inCenter = x >= 10 && x < 30 && y >= 10 && y < 30;
        // White background outside, crimson red shirt inside
        data[idx] = inCenter ? 185 : 255;
        data[idx + 1] = inCenter ? 45 : 255;
        data[idx + 2] = inCenter ? 55 : 255;
        data[idx + 3] = 255;
      }
    }
    const color = extractDominantColorFromImageData(data, w, h);
    expect(color.colorFamily).toBe('red');
  });

  it('extracts Charcoal Black on dark pants over white background without olive drift', () => {
    const w = 128;
    const h = 160;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const inWaist = y >= 16 && y < 64 && x >= 36 && x < 92;
        const inLegs = y >= 64 && y < 144 && ((x >= 34 && x < 56) || (x >= 72 && x < 94));
        const fg = inWaist || inLegs;
        data[idx] = fg ? 28 : 245;
        data[idx + 1] = fg ? 28 : 245;
        data[idx + 2] = fg ? 32 : 245;
        data[idx + 3] = 255;
      }
    }
    const color = extractDominantColorFromImageData(data, w, h);
    expect(color.colorFamily).toBe('black');
  });

  it('preserves strong bottom silhouette when CLIP confidence is low', () => {
    const resolved = resolveClassificationWithSilhouette(
      {
        category: 't-shirt',
        layer: 'base_top',
        material: 'cotton',
        warmth: 1,
        waterResistant: false,
        seasons: ['summer'],
        occasions: ['casual'],
        confidence: 0.22,
        backend: 'onnx-webgpu',
        latencyMs: 50,
      },
      true
    );
    expect(resolved.layer).toBe('bottom');
    expect(resolved.category).toBe('trousers');

    // Does not override 0.41-0.44 confidence coat or dress shirt on portrait photos
    const coatResolved = resolveClassificationWithSilhouette(
      {
        category: 'jacket',
        layer: 'outerwear',
        material: 'wool',
        warmth: 3,
        waterResistant: false,
        seasons: ['winter'],
        occasions: ['work'],
        confidence: 0.41,
        backend: 'onnx-wasm',
        latencyMs: 120,
      },
      true
    );
    expect(coatResolved.layer).toBe('outerwear');

    const shirtResolved = resolveClassificationWithSilhouette(
      {
        category: 'shirt',
        layer: 'base_top',
        material: 'cotton',
        warmth: 1,
        waterResistant: false,
        seasons: ['summer', 'spring'],
        occasions: ['work'],
        confidence: 0.42,
        backend: 'onnx-wasm',
        latencyMs: 120,
      },
      true
    );
    expect(shirtResolved.layer).toBe('base_top');
  });

  it('distinguishes solid shirt silhouette from split-leg pants silhouette', () => {
    const w = 32;
    const h = 32;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 250;
      data[i + 1] = 250;
      data[i + 2] = 250;
      data[i + 3] = 255;
    }
    // Wide solid t-shirt torso & sleeves across upper & lower center
    for (let y = 4; y < 28; y++) {
      const xStart = y < 12 ? 3 : 8;
      const xEnd = y < 12 ? 29 : 24;
      for (let x = xStart; x < xEnd; x++) {
        const idx = (y * w + x) * 4;
        data[idx] = 40;
        data[idx + 1] = 80;
        data[idx + 2] = 160;
      }
    }
    expect(detectBottomSilhouetteHint(data, w, h)).toBe(false);
  });

  it('clamps outfit crop boxes cleanly inside image bounds', () => {
    const box = computeOutfitCropBox({ x: 5, y: 20, width: 100, height: 100 }, 220, 500);
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(220);
    expect(box!.y + box!.height).toBeLessThanOrEqual(500);
  });

  it('maps WMO weather codes to readable labels', () => {
    expect(wmoCodeToLabel(0)).toBe('Clear Sky');
    expect(wmoCodeToLabel(2)).toBe('Partly Cloudy');
    expect(wmoCodeToLabel(63)).toBe('Rain');
    expect(wmoCodeToLabel(73)).toBe('Snow');
    expect(wmoCodeToLabel(95)).toBe('Thunderstorm');
  });

  it('enforces telemetry worker PII stripping and vanshaj@outlook.in admin auth', async () => {
    const memoryBucket = new Map<string, string>();
    const env = {
      ADMIN_TOKEN: 'secret-token',
      TELEMETRY_BUCKET: {
        put: async (key: string, value: string) => {
          memoryBucket.set(key, value);
        },
        list: async () => ({ objects: Array.from(memoryBucket.keys()).map((key) => ({ key })) }),
        get: async (key: string) => {
          const val = memoryBucket.get(key);
          return val ? { text: async () => val } : null;
        },
      },
    };

    // OPTIONS preflight
    const optRes = await worker.fetch(new Request('https://api.test/', { method: 'OPTIONS' }), env);
    expect(optRes.status).toBe(204);

    // POST strips PII (email/name) and invalid events
    const postRes = await worker.fetch(
      new Request('https://api.test/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          events: [
            {
              id: 'ev-1',
              type: 'item_cataloged',
              timestamp: 123456,
              payload: {
                age_bracket: '18-24',
                material: 'cotton',
                email: 'leak@example.com',
                photo: 'data:image/png;base64,...',
              },
            },
            { id: 'bad', type: 'unknown_event', payload: {} },
          ],
        }),
      }),
      env
    );
    expect(postRes.status).toBe(202);
    const postJson = (await postRes.json()) as { accepted: number };
    expect(postJson.accepted).toBe(1);

    const savedBatch = JSON.parse(Array.from(memoryBucket.values())[0]) as Array<{
      payload: Record<string, unknown>;
    }>;
    expect(savedBatch[0].payload.email).toBeUndefined();
    expect(savedBatch[0].payload.photo).toBeUndefined();
    expect(savedBatch[0].payload.material).toBe('cotton');

    // GET /events denied for wrong email or missing token
    const unauthRes = await worker.fetch(
      new Request('https://api.test/events', {
        headers: { 'X-Admin-Email': 'other@gmail.com', Authorization: 'Bearer secret-token' },
      }),
      env
    );
    expect(unauthRes.status).toBe(401);

    const badTokenRes = await worker.fetch(
      new Request('https://api.test/events', {
        headers: { 'X-Admin-Email': 'vanshaj@outlook.in', Authorization: 'Bearer wrong' },
      }),
      env
    );
    expect(badTokenRes.status).toBe(401);

    // GET /events allowed for vanshaj@outlook.in with valid Bearer token
    const adminRes = await worker.fetch(
      new Request('https://api.test/events', {
        headers: { 'X-Admin-Email': 'vanshaj@outlook.in', Authorization: 'Bearer secret-token' },
      }),
      env
    );
    expect(adminRes.status).toBe(200);
    const adminJson = (await adminRes.json()) as { admin: string; batches: unknown[] };
    expect(adminJson.admin).toBe('vanshaj@outlook.in');
    expect(adminJson.batches).toHaveLength(1);
  });

  it('classifies shadowed white and pastel pink without Warm Beige drift', () => {
    expect(classifyRgb(195, 198, 202).colorFamily).toBe('white');
    expect(classifyRgb(225, 170, 175).colorFamily).toBe('pink');
    expect(classifyRgb(235, 192, 196).colorFamily).toBe('pink');
    expect(classifyRgb(214, 196, 168).colorFamily).toBe('beige');
  });

  it('extracts Warm Beige chinos on a medium gray studio background', () => {
    const w = 128;
    const h = 160;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const inWaist = y >= 20 && y < 65 && x >= 38 && x < 90;
        const inLegs = y >= 65 && y < 140 && ((x >= 36 && x < 58) || (x >= 70 && x < 92));
        const fg = inWaist || inLegs;
        // Beige foreground (192, 178, 158) over gray background (182, 182, 182): L1 diff = 38 (>25, <45)
        data[idx] = fg ? 192 : 182;
        data[idx + 1] = fg ? 178 : 182;
        data[idx + 2] = fg ? 158 : 182;
        data[idx + 3] = 255;
      }
    }
    const color = extractDominantColorFromImageData(data, w, h);
    expect(color.colorFamily).toBe('beige');
  });

  it('extracts Crisp White on a lower-center tee over a mottled concrete wall and Slate Gray over shaded white corners', () => {
    const w = 120;
    const h = 160;
    const wallData = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const inTee = y >= 72 && y < 140 && x >= 36 && x < 84;
        // Mottled concrete wall: darker in corners (75), lighter patches upper-center (125)
        const wallVal = y < 65 && x > 25 && x < 95 ? 125 : 75;
        wallData[idx] = inTee ? 215 : wallVal;
        wallData[idx + 1] = inTee ? 217 : wallVal;
        wallData[idx + 2] = inTee ? 222 : wallVal;
        wallData[idx + 3] = 255;
      }
    }
    expect(extractDominantColorFromImageData(wallData, w, h).colorFamily).toBe('white');

    const chinosData = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const inWaist = y >= 20 && y < 65 && x >= 38 && x < 82;
        const inLegs = y >= 65 && y < 140 && ((x >= 36 && x < 56) || (x >= 64 && x < 84));
        const fg = inWaist || inLegs;
        // Top corners 245 (wall), bottom corners 218 (shaded floor), gray chinos 144
        const bgVal = y > 110 ? 218 : 245;
        chinosData[idx] = fg ? 144 : bgVal;
        chinosData[idx + 1] = fg ? 145 : bgVal;
        chinosData[idx + 2] = fg ? 148 : bgVal - 6;
        chinosData[idx + 3] = 255;
      }
    }
    expect(extractDominantColorFromImageData(chinosData, w, h).colorFamily).toBe('gray');
  });
});
