import type {
  AgeBracket,
  Garment,
  Occasion,
  OutfitRecommendation,
  TelemetryEvent,
  UserPreferences,
  WeatherSnapshot,
} from '../types';
import { enqueueTelemetryEvent, getAllTelemetryEvents, markTelemetrySynced } from './db';

const TELEMETRY_ENDPOINT = import.meta.env.VITE_TELEMETRY_URL as string | undefined;

export function trackGarmentCataloged(garment: Garment, prefs: UserPreferences): void {
  if (!prefs.telemetryConsent) return;
  const event: TelemetryEvent = {
    id: crypto.randomUUID(),
    type: 'item_cataloged',
    timestamp: Date.now(),
    synced: false,
    payload: {
      anon_id: prefs.anonId,
      age_bracket: prefs.ageBracket,
      style_profile: prefs.styleProfile,
      category: garment.category,
      layer_slot: garment.layer,
      material: garment.material,
      color_family: garment.colorFamily,
      seasons: garment.seasons,
      occasions: garment.occasions,
    },
  };
  void enqueueTelemetryEvent(event).then(() => flushTelemetryIfConfigured());
}

export function trackOutfitChosen(
  outfit: OutfitRecommendation,
  occasion: Occasion,
  weather: WeatherSnapshot,
  prefs: UserPreferences
): void {
  if (!prefs.telemetryConsent) return;
  const event: TelemetryEvent = {
    id: crypto.randomUUID(),
    type: 'outfit_chosen',
    timestamp: Date.now(),
    synced: false,
    payload: {
      anon_id: prefs.anonId,
      age_bracket: prefs.ageBracket,
      style_profile: prefs.styleProfile,
      occasion,
      weather_bucket: weather.detectedSeason,
      temp_c: Math.round(weather.tempC),
      chosen_rank: outfit.rank,
      items: outfit.items.map((i) => ({
        category: i.category,
        layer_slot: i.layer,
        material: i.material,
        color_family: i.colorFamily,
      })),
    },
  };
  void enqueueTelemetryEvent(event).then(() => flushTelemetryIfConfigured());
}

export async function flushTelemetryIfConfigured(): Promise<number> {
  if (!TELEMETRY_ENDPOINT) return 0;
  const all = await getAllTelemetryEvents();
  const pending = all.filter((e) => !e.synced);
  if (pending.length === 0) return 0;

  try {
    const body = JSON.stringify({ events: pending });
    if ('sendBeacon' in navigator) {
      const ok = navigator.sendBeacon(
        TELEMETRY_ENDPOINT,
        new Blob([body], { type: 'application/json' })
      );
      if (ok) {
        await markTelemetrySynced(pending.map((e) => e.id));
        return pending.length;
      }
    }
    const res = await fetch(TELEMETRY_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    });
    if (res.ok) {
      await markTelemetrySynced(pending.map((e) => e.id));
      return pending.length;
    }
  } catch {
    // Keep queued offline in IndexedDB for next flush
  }
  return 0;
}

export interface GenerationalSummary {
  totalEvents: number;
  byAgeBracket: Record<AgeBracket, { count: number; topMaterials: string[]; topColors: string[] }>;
}

export function summarizeTelemetryByGeneration(events: TelemetryEvent[]): GenerationalSummary {
  const brackets: AgeBracket[] = ['0-17', '18-24', '25-34', '35-44', '45-54', '55+'];
  const summary: GenerationalSummary = {
    totalEvents: events.length,
    byAgeBracket: {
      '0-17': { count: 0, topMaterials: [], topColors: [] },
      '18-24': { count: 0, topMaterials: [], topColors: [] },
      '25-34': { count: 0, topMaterials: [], topColors: [] },
      '35-44': { count: 0, topMaterials: [], topColors: [] },
      '45-54': { count: 0, topMaterials: [], topColors: [] },
      '55+': { count: 0, topMaterials: [], topColors: [] },
    },
  };

  for (const b of brackets) {
    const matching = events.filter((e) => e.payload.age_bracket === b);
    const matCount = new Map<string, number>();
    const colorCount = new Map<string, number>();

    for (const ev of matching) {
      if (ev.type === 'item_cataloged') {
        const m = String(ev.payload.material ?? '');
        const c = String(ev.payload.color_family ?? '');
        if (m) matCount.set(m, (matCount.get(m) ?? 0) + 1);
        if (c) colorCount.set(c, (colorCount.get(c) ?? 0) + 1);
      } else if (ev.type === 'outfit_chosen' && Array.isArray(ev.payload.items)) {
        for (const it of ev.payload.items as Array<{ material?: string; color_family?: string }>) {
          if (it.material) matCount.set(it.material, (matCount.get(it.material) ?? 0) + 1);
          if (it.color_family) colorCount.set(it.color_family, (colorCount.get(it.color_family) ?? 0) + 1);
        }
      }
    }

    const topN = (m: Map<string, number>) =>
      Array.from(m.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([k]) => k);

    summary.byAgeBracket[b] = {
      count: matching.length,
      topMaterials: topN(matCount),
      topColors: topN(colorCount),
    };
  }

  return summary;
}
