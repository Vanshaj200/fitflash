import type {
  Garment,
  Occasion,
  OutfitRecommendation,
  Season,
  StyleProfile,
  Vibe,
  WeatherSnapshot,
} from '../types';
import { scoreColorHarmony } from './color';

export interface RecommendInput {
  garments: Garment[];
  weather: WeatherSnapshot;
  occasion: Occasion;
  vibe: Vibe;
  styleProfile: StyleProfile;
  anchorGarmentId?: string;
  preferenceText?: string;
}

export interface RecommendResult {
  recommendations: OutfitRecommendation[];
  computeLatencyMs: number;
}

function isProfileMatch(item: Garment, profile: StyleProfile): boolean {
  if (profile === 'unisex') return true;
  return item.styleProfile === 'unisex' || item.styleProfile === profile;
}

function scoreSingleGarment(
  item: Garment,
  season: Season,
  occasion: Occasion,
  vibe: Vibe,
  weather: WeatherSnapshot
): number {
  let score = 0;

  // 1. Season & temperature match
  if (item.seasons.includes(season)) {
    score += 24;
  } else {
    score -= 14;
  }

  if (season === 'winter') {
    if (item.warmth === 3) score += 16;
    else if (item.warmth === 2) score += 8;
    else if (item.layer === 'bottom') score -= 12; // thin bottoms penalized in winter
  } else if (season === 'summer') {
    if (item.warmth === 1) score += 15;
    else if (item.warmth === 3) score -= 22;
  } else if (season === 'rainy') {
    if (item.waterResistant) score += 20;
    if (item.material === 'linen' || item.material === 'silk') score -= 12;
  } else if (weather.apparentTempC <= 18 && item.warmth >= 2) {
    score += 6;
  }

  // 2. Occasion match
  if (item.occasions.includes(occasion)) {
    score += 22;
  } else {
    score -= 10;
  }

  // 3. Vibe preference
  if (vibe === 'sharp') {
    if (item.occasions.includes('work') || item.occasions.includes('formal')) score += 10;
    if (item.colorFamily === 'navy' || item.colorFamily === 'black' || item.colorFamily === 'white') {
      score += 5;
    }
  } else if (vibe === 'cozy') {
    if (item.material === 'wool' || item.material === 'fleece' || item.layer === 'mid_layer') {
      score += 12;
    }
  } else if (vibe === 'relaxed') {
    if (item.occasions.includes('casual') && (item.material === 'cotton' || item.material === 'denim' || item.material === 'linen')) {
      score += 10;
    }
  } else if (vibe === 'bold') {
    if (!['black', 'white', 'gray', 'navy', 'beige', 'brown'].includes(item.colorFamily)) {
      score += 12;
    }
  }

  // 4. Wear rotation (avoid repeating yesterday's garment)
  if (item.lastWornAt) {
    const hoursSinceWorn = (Date.now() - item.lastWornAt) / (1000 * 60 * 60);
    if (hoursSinceWorn < 36) score -= 12;
    else if (hoursSinceWorn < 72) score -= 4;
  } else {
    score += 3;
  }

  return score;
}

function buildReason(
  items: Garment[],
  weather: WeatherSnapshot,
  occasion: Occasion
): string {
  const season = weather.detectedSeason;
  const hasOuterwear = items.some((i) => i.layer === 'outerwear');
  const hasWaterResistant = items.some((i) => i.waterResistant);
  const materials = Array.from(new Set(items.map((i) => i.material))).slice(0, 2).join(' + ');

  if (season === 'winter' && hasOuterwear) {
    return `Layered ${materials} for ${Math.round(weather.tempC)}°C cold and ${occasion} polish.`;
  }
  if (season === 'rainy' && hasWaterResistant) {
    return `Weather-shielded ${materials} built for ${weather.conditionLabel.toLowerCase()} & ${occasion}.`;
  }
  if (season === 'summer') {
    return `Breathable ${materials} pairing to stay cool at ${Math.round(weather.tempC)}°C.`;
  }
  return `Balanced ${materials} tones tuned for ${Math.round(weather.tempC)}°C ${occasion}.`;
}

/**
 * Deterministic <10 ms Top-3 Multi-Layer Outfit Recommender.
 * Enforces strictly up to 3 recommendations with gender/layer templates.
 */
export function recommendTop3Outfits(input: RecommendInput): RecommendResult {
  const t0 = performance.now();
  const { garments, weather, occasion, vibe, styleProfile, anchorGarmentId, preferenceText } = input;
  const season = weather.detectedSeason;
  const queryTokens = (preferenceText ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3);

  const eligible = garments.filter((g) => isProfileMatch(g, styleProfile));
  if (eligible.length === 0) {
    return { recommendations: [], computeLatencyMs: Math.round(performance.now() - t0) };
  }

  // Pre-score each garment once (O(N))
  const itemScoreMap = new Map<string, number>();
  for (const g of eligible) {
    let base = scoreSingleGarment(g, season, occasion, vibe, weather);
    if (queryTokens.length > 0) {
      const hay = `${g.name} ${g.category} ${g.material} ${g.colorFamily} ${g.colorName}`.toLowerCase();
      for (const tok of queryTokens) {
        if (hay.includes(tok)) base += 18;
      }
    }
    itemScoreMap.set(g.id, base);
  }

  const byScoreDesc = (a: Garment, b: Garment) =>
    (itemScoreMap.get(b.id) ?? 0) - (itemScoreMap.get(a.id) ?? 0);

  const tops = eligible.filter((g) => g.layer === 'base_top').sort(byScoreDesc).slice(0, 8);
  const mids = eligible.filter((g) => g.layer === 'mid_layer').sort(byScoreDesc).slice(0, 4);
  const outers = eligible.filter((g) => g.layer === 'outerwear').sort(byScoreDesc).slice(0, 5);
  const bottoms = eligible.filter((g) => g.layer === 'bottom').sort(byScoreDesc).slice(0, 8);
  const onePieces = eligible.filter((g) => g.layer === 'one_piece').sort(byScoreDesc).slice(0, 6);
  const footwear = eligible.filter((g) => g.layer === 'footwear').sort(byScoreDesc).slice(0, 5);

  const anchorItem = anchorGarmentId ? eligible.find((g) => g.id === anchorGarmentId) : undefined;
  const ensureAnchored = (list: Garment[], slot: Garment['layer']) => {
    if (anchorItem && anchorItem.layer === slot && !list.some((g) => g.id === anchorItem.id)) {
      return [anchorItem, ...list];
    }
    return list;
  };

  const finalTops = ensureAnchored(tops.length > 0 ? tops : mids, tops.length > 0 ? 'base_top' : 'mid_layer');
  const finalMids = ensureAnchored(mids, 'mid_layer');
  const finalOuters = ensureAnchored(outers, 'outerwear');
  const finalBottoms = ensureAnchored(bottoms, 'bottom');
  const finalOnePieces = ensureAnchored(onePieces, 'one_piece');
  const finalFootwear = ensureAnchored(footwear, 'footwear');

  const candidates: { items: Garment[]; score: number; coreKey: string }[] = [];

  const needOuter = season === 'winter' || season === 'rainy' || weather.apparentTempC <= 17;
  const allowOuter = season !== 'summer';

  const baseOuterOptions: (Garment | null)[] = needOuter
    ? [...finalOuters, null]
    : allowOuter
    ? [null, ...finalOuters.slice(0, 2)]
    : [null];

  const outerOptions: (Garment | null)[] =
    anchorItem?.layer === 'outerwear' && !baseOuterOptions.some((o) => o?.id === anchorItem.id)
      ? [anchorItem, ...baseOuterOptions]
      : baseOuterOptions;

  const baseShoeOptions: (Garment | null)[] =
    finalFootwear.length > 0 ? finalFootwear.slice(0, 2) : [null];
  const shoeOptions: (Garment | null)[] =
    anchorItem?.layer === 'footwear' && !baseShoeOptions.some((s) => s?.id === anchorItem.id)
      ? [anchorItem]
      : baseShoeOptions;

  // Template A: Layered Separates (base_top/sweater + optional mid_layer + optional outerwear + bottom + shoe)
  for (const top of finalTops) {
    for (const bottom of finalBottoms) {
      for (const outer of outerOptions) {
        const midChoices: (Garment | null)[] =
          anchorItem?.layer === 'mid_layer' && top.id !== anchorItem.id
            ? [anchorItem]
            : season === 'winter' && finalMids.length > 0 && top.id !== finalMids[0].id
            ? [finalMids[0], null]
            : [null];

        for (const mid of midChoices) {
          for (const shoe of shoeOptions) {
            const items = [top, mid, outer, bottom, shoe].filter((x): x is Garment => x !== null);
            if (anchorGarmentId && !items.some((i) => i.id === anchorGarmentId)) {
              continue;
            }

            let total =
              items.reduce((acc, i) => acc + (itemScoreMap.get(i.id) ?? 0), 0) / items.length;
            total += scoreColorHarmony(items.map((i) => i.colorFamily));

            if (season === 'winter' && outer) total += 18;
            if (season === 'winter' && !outer && !mid) total -= 15;
            if (season === 'summer' && outer && anchorItem?.layer !== 'outerwear') total -= 25;
            if (season === 'rainy' && outer?.waterResistant) total += 18;

            candidates.push({
              items,
              score: Math.round(total),
              coreKey: `${top.id}|${bottom.id}`,
            });
          }
        }
      }
    }
  }

  // Template B: One-Piece Outfits (womenswear / unisex)
  for (const piece of finalOnePieces) {
    for (const outer of outerOptions) {
      for (const shoe of shoeOptions) {
        const items = [piece, outer, shoe].filter((x): x is Garment => x !== null);
        if (anchorGarmentId && !items.some((i) => i.id === anchorGarmentId)) {
          continue;
        }
        let total =
          items.reduce((acc, i) => acc + (itemScoreMap.get(i.id) ?? 0), 0) / items.length;
        total += scoreColorHarmony(items.map((i) => i.colorFamily));
        if (season === 'winter' && outer) total += 16;
        if (season === 'summer' && outer) total -= 20;

        candidates.push({
          items,
          score: Math.round(total),
          coreKey: `${piece.id}|${outer?.id ?? 'none'}`,
        });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Deduplicate core combos so Top 3 offers 3 genuinely distinct looks
  const selected: OutfitRecommendation[] = [];
  const usedCoreKeys = new Set<string>();

  for (const cand of candidates) {
    if (selected.length >= 3) break;
    if (usedCoreKeys.has(cand.coreKey)) continue;
    usedCoreKeys.add(cand.coreKey);

    const rank = (selected.length + 1) as 1 | 2 | 3;
    const tags = Array.from(
      new Set([
        season,
        occasion,
        ...cand.items.map((i) => i.material),
      ])
    ).slice(0, 4);

    selected.push({
      id: `outfit-${rank}-${cand.items.map((i) => i.id).join('-')}`,
      rank,
      items: cand.items,
      score: cand.score,
      reason: buildReason(cand.items, weather, occasion),
      tags,
    });
  }

  // Fallback if fewer than 3 distinct core keys existed
  if (selected.length < 3) {
    const pickedIds = new Set(selected.map((s) => s.items.map((i) => i.id).join('|')));
    for (const cand of candidates) {
      if (selected.length >= 3) break;
      const fullKey = cand.items.map((i) => i.id).join('|');
      if (pickedIds.has(fullKey)) continue;
      pickedIds.add(fullKey);
      const rank = (selected.length + 1) as 1 | 2 | 3;
      selected.push({
        id: `outfit-${rank}-${cand.items.map((i) => i.id).join('-')}`,
        rank,
        items: cand.items,
        score: cand.score,
        reason: buildReason(cand.items, weather, occasion),
        tags: [season, occasion],
      });
    }
  }

  return {
    recommendations: selected.slice(0, 3),
    computeLatencyMs: Number((performance.now() - t0).toFixed(2)),
  };
}
