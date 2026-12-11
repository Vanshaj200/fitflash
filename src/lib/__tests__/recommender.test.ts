import { describe, expect, it } from 'vitest';
import { recommendTop3Outfits } from '../recommender';
import { createFallbackWeather, deriveSeasonFromWeather } from '../weather';
import { buildSampleWardrobe } from '../sampleWardrobe';
import { classifyRgb, scoreColorHarmony } from '../color';
import { summarizeTelemetryByGeneration } from '../telemetry';
import { computeOutfitCropBox, cosineSimilarity } from '../faceFilter';
import { detectBottomSilhouetteHint } from '../tagger';
import type { TelemetryEvent } from '../../types';

describe('FitFlash Core Engine', () => {
  it('returns strictly at most 3 recommendations in milliseconds', () => {
    const garments = buildSampleWardrobe();
    const weather = createFallbackWeather('winter');
    const result = recommendTop3Outfits({
      garments,
      weather,
      occasion: 'work',
      vibe: 'sharp',
      styleProfile: 'menswear',
    });

    expect(result.recommendations.length).toBeLessThanOrEqual(3);
    expect(result.recommendations.length).toBeGreaterThan(0);
    expect(result.computeLatencyMs).toBeLessThan(50);

    // Winter menswear top pick should include outerwear
    const topPick = result.recommendations[0];
    expect(topPick.items.some((i) => i.layer === 'outerwear')).toBe(true);
  });

  it('supports womenswear one-piece and layered outfits', () => {
    const garments = buildSampleWardrobe();
    const weather = createFallbackWeather('summer');
    const result = recommendTop3Outfits({
      garments,
      weather,
      occasion: 'date',
      vibe: 'any',
      styleProfile: 'womenswear',
    });

    expect(result.recommendations).toHaveLength(3);
    const hasOnePiece = result.recommendations.some((rec) =>
      rec.items.some((i) => i.layer === 'one_piece')
    );
    expect(hasOnePiece).toBe(true);
    // Summer outfits should avoid heavy outerwear
    expect(result.recommendations[0].items.some((i) => i.layer === 'outerwear')).toBe(false);
  });

  it('prioritizes water-resistant gear in rainy weather', () => {
    const garments = buildSampleWardrobe();
    const weather = createFallbackWeather('rainy');
    const result = recommendTop3Outfits({
      garments,
      weather,
      occasion: 'casual',
      vibe: 'any',
      styleProfile: 'menswear',
    });

    expect(result.recommendations[0].items.some((i) => i.waterResistant)).toBe(true);
  });

  it('maps weather metrics into the 4 seasons accurately', () => {
    expect(deriveSeasonFromWeather(6, 0, 1)).toBe('winter');
    expect(deriveSeasonFromWeather(32, 0, 0)).toBe('summer');
    expect(deriveSeasonFromWeather(20, 2.5, 63)).toBe('rainy');
    expect(deriveSeasonFromWeather(20, 0, 1)).toBe('spring');
  });

  it('classifies RGB colors and scores harmonious outfits higher', () => {
    expect(classifyRgb(245, 245, 245).colorFamily).toBe('white');
    expect(classifyRgb(25, 42, 85).colorFamily).toBe('navy');
    expect(scoreColorHarmony(['navy', 'white', 'beige'])).toBeGreaterThan(
      scoreColorHarmony(['red', 'yellow', 'purple', 'green'])
    );
  });

  it('boosts garments matching free-text preference keywords', () => {
    const garments = buildSampleWardrobe();
    const weather = createFallbackWeather('spring');
    const result = recommendTop3Outfits({
      garments,
      weather,
      occasion: 'casual',
      vibe: 'any',
      styleProfile: 'unisex',
      preferenceText: 'olive rain',
    });

    expect(result.recommendations[0].items.some((i) => i.colorFamily === 'green')).toBe(true);
  });

  it('aggregates generational telemetry across age brackets', () => {
    const events: TelemetryEvent[] = [
      {
        id: '1',
        type: 'item_cataloged',
        timestamp: Date.now(),
        synced: false,
        payload: { age_bracket: '0-17', material: 'fleece', color_family: 'black' },
      },
      {
        id: '2',
        type: 'outfit_chosen',
        timestamp: Date.now(),
        synced: false,
        payload: {
          age_bracket: '18-24',
          items: [
            { material: 'denim', color_family: 'navy' },
            { material: 'cotton', color_family: 'white' },
          ],
        },
      },
    ];
    const summary = summarizeTelemetryByGeneration(events);
    expect(summary.totalEvents).toBe(2);
    expect(summary.byAgeBracket['0-17'].topMaterials).toContain('fleece');
    expect(summary.byAgeBracket['18-24'].topMaterials).toContain('denim');
  });

  it('scores identical face patch vectors higher than mismatched vectors', () => {
    const a = [0.2, -0.1, 0.3, -0.4];
    const b = [0.21, -0.09, 0.29, -0.41];
    const c = [-0.3, 0.4, -0.2, 0.1];
    expect(cosineSimilarity(a, b)).toBeGreaterThan(0.95);
    expect(cosineSimilarity(a, c)).toBeLessThan(0.2);
  });

  it('computes a below-face outfit crop box and skips tight headshots', () => {
    const fullBody = computeOutfitCropBox({ x: 160, y: 40, width: 80, height: 90 }, 400, 600);
    expect(fullBody).not.toBeNull();
    expect(fullBody!.y).toBeGreaterThan(130);
    expect(fullBody!.height).toBeGreaterThan(400);

    const headshot = computeOutfitCropBox({ x: 80, y: 40, width: 160, height: 180 }, 320, 260);
    expect(headshot).toBeNull();
  });

  it('detects pants silhouette via lower leg gap when background is clean', () => {
    const w = 32;
    const h = 32;
    const data = new Uint8ClampedArray(w * h * 4);
    // White background everywhere
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
    const paint = (x0: number, x1: number, y0: number, y1: number) => {
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = (y * w + x) * 4;
          data[idx] = 25;
          data[idx + 1] = 45;
          data[idx + 2] = 90;
        }
      }
    };
    // Waistband + two distinct pant legs
    paint(9, 23, 3, 14);
    paint(8, 13, 14, 30);
    paint(19, 24, 14, 30);

    expect(detectBottomSilhouetteHint(data, w, h)).toBe(true);
  });
});
