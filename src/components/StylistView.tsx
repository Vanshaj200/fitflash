import { useMemo, useState } from 'react';
import {
  CloudRain,
  Sun,
  Snowflake,
  Leaf,
  RefreshCw,
  Zap,
  Check,
  Sparkles,
  Shirt,
} from 'lucide-react';
import type {
  Garment,
  Occasion,
  OutfitRecommendation,
  Season,
  StyleProfile,
  Vibe,
  WeatherSnapshot,
} from '../types';
import { recommendTop3Outfits } from '../lib/recommender';

interface Props {
  garments: Garment[];
  weather: WeatherSnapshot;
  styleProfile: StyleProfile;
  cityQuery: string;
  onSetCity: (city: string) => void;
  onRefreshWeather: () => void;
  onOverrideSeason: (season: Season) => void;
  onSelectOutfit: (outfit: OutfitRecommendation, occasion: Occasion) => void;
  onGoToCloset: () => void;
  onLoadSample: () => void;
}

const OCCASIONS: { id: Occasion; label: string }[] = [
  { id: 'casual', label: 'Casual' },
  { id: 'work', label: 'Work' },
  { id: 'date', label: 'Date' },
  { id: 'party', label: 'Party' },
  { id: 'formal', label: 'Formal' },
  { id: 'active', label: 'Active' },
];

const VIBES: { id: Vibe; label: string }[] = [
  { id: 'any', label: 'Best Match' },
  { id: 'relaxed', label: 'Relaxed' },
  { id: 'sharp', label: 'Sharp' },
  { id: 'cozy', label: 'Cozy' },
  { id: 'bold', label: 'Bold' },
];

const LAYER_LABELS: Record<string, string> = {
  outerwear: 'Outer',
  mid_layer: 'Mid',
  base_top: 'Top',
  bottom: 'Bottom',
  one_piece: 'One-Piece',
  footwear: 'Shoes',
};

function SeasonIcon({ season }: { season: Season }) {
  if (season === 'winter') return <Snowflake className="w-4 h-4 text-cyan-300" />;
  if (season === 'rainy') return <CloudRain className="w-4 h-4 text-sky-400" />;
  if (season === 'summer') return <Sun className="w-4 h-4 text-amber-300" />;
  return <Leaf className="w-4 h-4 text-emerald-300" />;
}

export function StylistView({
  garments,
  weather,
  styleProfile,
  cityQuery,
  onSetCity,
  onRefreshWeather,
  onOverrideSeason,
  onSelectOutfit,
  onGoToCloset,
  onLoadSample,
}: Props) {
  const [occasion, setOccasion] = useState<Occasion>('casual');
  const [vibe, setVibe] = useState<Vibe>('any');
  const [preferenceText, setPreferenceText] = useState('');
  const [cityDraft, setCityDraft] = useState(cityQuery);
  const [anchorId, setAnchorId] = useState<string | undefined>(undefined);
  const [pickedId, setPickedId] = useState<string | null>(null);

  const { recommendations, computeLatencyMs } = useMemo(
    () =>
      recommendTop3Outfits({
        garments,
        weather,
        occasion,
        vibe,
        styleProfile,
        anchorGarmentId: anchorId,
        preferenceText,
      }),
    [garments, weather, occasion, vibe, styleProfile, anchorId, preferenceText]
  );

  const handlePick = (outfit: OutfitRecommendation) => {
    setPickedId(outfit.id);
    onSelectOutfit(outfit, occasion);
  };

  return (
    <div className="space-y-4">
      {/* Live Weather Strip */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-slate-800">
              <SeasonIcon season={weather.detectedSeason} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-100">
                  {Math.round(weather.tempC)}°C · {weather.conditionLabel}
                </span>
                <span className="text-[11px] font-mono text-cyan-300 bg-cyan-500/10 px-1.5 py-0.5 rounded">
                  {weather.fetchLatencyMs === 0 ? '0 ms cache' : `${weather.fetchLatencyMs} ms`}
                </span>
              </div>
              <p className="text-xs text-slate-400 truncate">
                {weather.cityLabel} · Auto-mode: <span className="capitalize text-slate-200">{weather.detectedSeason}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onRefreshWeather}
            aria-label="Refresh weather"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 active:scale-95 transition"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Instant Season Test Pills + City Sync */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[11px] text-slate-500 shrink-0">Season:</span>
            {(['winter', 'summer', 'rainy', 'spring'] as Season[]).map((s) => (
              <button
                key={s}
                onClick={() => onOverrideSeason(s)}
                className={`px-2.5 py-1 rounded-full text-xs capitalize shrink-0 transition ${
                  weather.detectedSeason === s
                    ? 'bg-indigo-500 text-white font-medium'
                    : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSetCity(cityDraft);
            }}
            className="flex items-center gap-1"
          >
            <input
              value={cityDraft}
              onChange={(e) => setCityDraft(e.target.value)}
              placeholder="City (e.g. Delhi)"
              aria-label="City for live weather"
              className="w-28 rounded-lg bg-slate-950 border border-slate-800 px-2 py-1 text-[11px] text-slate-200 placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[11px] text-slate-300"
            >
              Sync
            </button>
          </form>
        </div>
      </div>

      {/* Prompt: What's the occasion & what do you feel like wearing? */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">What&apos;s the occasion today?</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-emerald-300">
              <Zap className="w-3 h-3" />
              {computeLatencyMs} ms
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {OCCASIONS.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setOccasion(o.id);
                  setPickedId(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition active:scale-95 ${
                  occasion === o.id
                    ? 'bg-indigo-500 text-white shadow-sm shadow-indigo-500/30'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-800/80">
          <span className="text-xs font-semibold text-slate-200">What do you feel like wearing?</span>
          <div className="flex flex-wrap gap-1.5">
            {VIBES.map((v) => (
              <button
                key={v.id}
                onClick={() => {
                  setVibe(v.id);
                  setPickedId(null);
                }}
                className={`px-2.5 py-1 rounded-xl text-xs font-medium transition ${
                  vibe === v.id
                    ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-800 border border-transparent text-slate-400'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>
          <input
            value={preferenceText}
            onChange={(e) => setPreferenceText(e.target.value)}
            placeholder="Optional: e.g. navy wool jacket, linen, black..."
            aria-label="Outfit preference keywords"
            className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500"
          />
        </div>

        {garments.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">Optional: build around one piece</span>
              {anchorId && (
                <button
                  onClick={() => setAnchorId(undefined)}
                  className="text-[11px] text-indigo-400 hover:underline"
                >
                  Clear pin
                </button>
              )}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {garments.slice(0, 12).map((g) => (
                <button
                  key={g.id}
                  onClick={() => setAnchorId((prev) => (prev === g.id ? undefined : g.id))}
                  className={`shrink-0 flex items-center gap-1.5 rounded-xl px-2 py-1 border text-xs transition ${
                    anchorId === g.id
                      ? 'border-indigo-400 bg-indigo-500/20 text-indigo-100'
                      : 'border-slate-800 bg-slate-800/60 text-slate-300'
                  }`}
                >
                  <img
                    src={g.imageDataUrl}
                    alt={g.name}
                    className="w-6 h-6 rounded-md object-cover bg-slate-900"
                  />
                  <span className="max-w-[96px] truncate">{g.category}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Empty Wardrobe State */}
      {garments.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-6 text-center space-y-3">
          <Shirt className="w-8 h-8 text-indigo-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-100">Your Closet Is Empty</h3>
            <p className="text-xs text-slate-400">
              Upload photos of your clothes or load a starter men&apos;s &amp; women&apos;s 4-season wardrobe to test Top-3 outfits instantly.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              onClick={onGoToCloset}
              className="rounded-xl bg-indigo-500 hover:bg-indigo-400 px-4 py-2 text-xs font-semibold text-white"
            >
              Upload Clothes
            </button>
            <button
              onClick={onLoadSample}
              className="rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-slate-200"
            >
              Load Sample Wardrobe
            </button>
          </div>
        </div>
      )}

      {/* Strictly Top 3 Outfit Cards */}
      {garments.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
              Top {recommendations.length} Choices Only
            </h3>
            <span className="text-[11px] text-slate-500">Top-to-bottom layered picks</span>
          </div>

          {recommendations.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-400">
              No complete top + bottom (or one-piece) combo matched this filter yet. Try adding more garments or switching style profile to Unisex.
            </div>
          ) : (
            recommendations.map((outfit) => {
              const isPicked = pickedId === outfit.id;
              return (
                <article
                  key={outfit.id}
                  className={`rounded-2xl border p-3.5 space-y-3 transition ${
                    isPicked
                      ? 'border-emerald-500/60 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-900/90'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                          #{outfit.rank} {outfit.rank === 1 ? 'Best Match' : 'Choice'}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          Score {outfit.score}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 pt-0.5">{outfit.reason}</p>
                    </div>

                    <button
                      onClick={() => handlePick(outfit)}
                      className={`shrink-0 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                        isPicked
                          ? 'bg-emerald-500 text-slate-950'
                          : 'bg-slate-800 hover:bg-indigo-500 text-slate-200 hover:text-white'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isPicked ? 'Chosen' : 'Wear This'}
                    </button>
                  </div>

                  {/* Garment Pieces Row */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {outfit.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2 rounded-xl bg-slate-950/70 border border-slate-800/80 p-1.5 min-w-0"
                      >
                        <img
                          src={item.imageDataUrl}
                          alt={item.name}
                          className="w-10 h-10 rounded-lg object-cover bg-slate-900 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-medium uppercase tracking-wide text-indigo-300">
                            {LAYER_LABELS[item.layer] ?? item.layer}
                          </div>
                          <div className="text-[11px] font-medium text-slate-200 leading-tight line-clamp-2">
                            {item.name}
                          </div>
                          <div className="text-[10px] text-slate-500 capitalize truncate">
                            {item.material} · {item.colorName}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
