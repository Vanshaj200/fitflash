export type StyleProfile = 'menswear' | 'womenswear' | 'unisex';

export type AgeBracket = '0-17' | '18-24' | '25-34' | '35-44' | '45-54' | '55+';

export type Season = 'summer' | 'winter' | 'spring' | 'rainy';

export type LayerSlot =
  | 'base_top'
  | 'mid_layer'
  | 'outerwear'
  | 'bottom'
  | 'one_piece'
  | 'footwear';

export type Occasion = 'casual' | 'work' | 'date' | 'party' | 'formal' | 'active';

export type Vibe = 'any' | 'relaxed' | 'sharp' | 'cozy' | 'bold';

export type Material =
  | 'cotton'
  | 'linen'
  | 'wool'
  | 'fleece'
  | 'denim'
  | 'leather'
  | 'synthetic'
  | 'silk';

export type ColorFamily =
  | 'black'
  | 'white'
  | 'gray'
  | 'navy'
  | 'blue'
  | 'beige'
  | 'brown'
  | 'green'
  | 'red'
  | 'pink'
  | 'yellow'
  | 'purple';

export interface Garment {
  id: string;
  name: string;
  imageDataUrl: string;
  layer: LayerSlot;
  category: string;
  colorHex: string;
  colorName: string;
  colorFamily: ColorFamily;
  material: Material;
  warmth: 1 | 2 | 3;
  waterResistant: boolean;
  seasons: Season[];
  occasions: Occasion[];
  styleProfile: StyleProfile;
  wearCount: number;
  lastWornAt?: number;
  createdAt: number;
  taggedBy: 'onnx-webgpu' | 'onnx-wasm' | 'instant-local' | 'manual' | 'sample';
  tagLatencyMs?: number;
}

export interface WeatherSnapshot {
  tempC: number;
  apparentTempC: number;
  precipitationMm: number;
  windKmh: number;
  humidityPct: number;
  weatherCode: number;
  conditionLabel: string;
  detectedSeason: Season;
  cityLabel: string;
  fetchedAt: number;
  fetchLatencyMs: number;
}

export interface UserPreferences {
  anonId: string;
  styleProfile: StyleProfile;
  ageBracket: AgeBracket;
  telemetryConsent: boolean;
  modelAllowed: boolean;
  modelCached: boolean;
  googlePhotosConnected: boolean;
  faceReferenceDataUrl?: string;
  cityQuery: string;
}

export interface OutfitRecommendation {
  id: string;
  rank: 1 | 2 | 3;
  items: Garment[];
  score: number;
  reason: string;
  tags: string[];
}

export interface TelemetryEvent {
  id: string;
  type: 'item_cataloged' | 'outfit_chosen';
  timestamp: number;
  synced: boolean;
  payload: Record<string, unknown>;
}
