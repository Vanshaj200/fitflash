import { useMemo, useState } from 'react';
import {
  CloudRain,
  Sun,
  Snowflake,
  Leaf,
  CloudSun,
  Check,
  Sparkles,
  Shirt,
  Plus,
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
  onOverrideSeason: (season: Season) => void;
  onSelectOutfit: (outfit: OutfitRecommendation, occasion: Occasion) => void;
  onOpenUpload: () => void;
  onLoadSample: () => void;
}

const OCCASIONS: { id: Occasion; label: string; emoji: string }[] = [
  { id: 'casual', label: 'Everyday', emoji: '👕' },
  { id: 'work', label: 'Work / School', emoji: '💼' },
  { id: 'date', label: 'Going Out', emoji: '✨' },
  { id: 'party', label: 'Party', emoji: '🎉' },
  { id: 'formal', label: 'Formal', emoji: '👔' },
  { id: 'active', label: 'Workout', emoji: '👟' },
];

const VIBES: { id: Vibe; label: string }[] = [
  { id: 'any', label: 'Surprise Me' },
  { id: 'relaxed', label: 'Comfy' },
  { id: 'sharp', label: 'Neat & Sharp' },
  { id: 'cozy', label: 'Warm & Cozy' },
  { id: 'bold', label: 'Colorful' },
];

const LAYER_LABELS: Record<string, string> = {
  outerwear: 'Jacket / Coat',
  mid_layer: 'Sweater',
  base_top: 'Top',
  bottom: 'Bottom',
  one_piece: 'Outfit',
  footwear: 'Shoes',
};

function SubtleCornerWeatherIcon({ weather }: { weather: WeatherSnapshot }) {
  const code = weather.weatherCode;
  if (weather.detectedSeason === 'rainy' || (code >= 51 && code <= 82)) {
    return <CloudRain className="w-5 h-5 text-stone-600" />;
  }
  if (weather.detectedSeason === 'winter') {
    return <Snowflake className="w-5 h-5 text-stone-600" />;
  }
  if (code >= 1 && code <= 3) {
    return <CloudSun className="w-5 h-5 text-stone-600" />;
  }
  if (weather.detectedSeason === 'summer') {
    return <Sun className="w-5 h-5 text-stone-600" />;
  }
  return <Leaf className="w-5 h-5 text-stone-600" />;
}

export function StylistView({
  garments,
  weather,
  styleProfile,
  onOverrideSeason,
  onSelectOutfit,
  onOpenUpload,
  onLoadSample,
}: Props) {
  const [occasion, setOccasion] = useState<Occasion>('casual');
  const [vibe, setVibe] = useState<Vibe>('any');
  const [preferenceText, setPreferenceText] = useState('');
  const [anchorId, setAnchorId] = useState<string | undefined>(undefined);
  const [pickedOutfitKey, setPickedOutfitKey] = useState<string | null>(null);
  const [showSeasonPicker, setShowSeasonPicker] = useState(false);

  const profileGarments = useMemo(
    () =>
      styleProfile === 'unisex'
        ? garments
        : garments.filter((g) => g.styleProfile === 'unisex' || g.styleProfile === styleProfile),
    [garments, styleProfile]
  );

  const effectiveAnchorId = useMemo(
    () => (anchorId && profileGarments.some((g) => g.id === anchorId) ? anchorId : undefined),
    [anchorId, profileGarments]
  );

  const { recommendations } = useMemo(
    () =>
      recommendTop3Outfits({
        garments,
        weather,
        occasion,
        vibe,
        styleProfile,
        anchorGarmentId: effectiveAnchorId,
        preferenceText,
      }),
    [garments, weather, occasion, vibe, styleProfile, effectiveAnchorId, preferenceText]
  );

  const handlePick = (outfit: OutfitRecommendation) => {
    const key = outfit.items.map((i) => i.id).join('|');
    setPickedOutfitKey(key);
    onSelectOutfit(outfit, occasion);
  };

  return (
    <div className="space-y-4">
      {/* Friendly Question Card with Subtle 55%-Opacity Corner Weather Icon */}
      <div className="relative rounded-3xl border border-stone-200 bg-white p-4 sm:p-5 space-y-4 shadow-xs">
        {/* Corner Weather Icon (50-60% visibility, unobtrusive) */}
        <button
          type="button"
          onClick={() => setShowSeasonPicker((prev) => !prev)}
          title={weather.conditionLabel}
          aria-label={`Weather: ${weather.conditionLabel}`}
          className="absolute top-3.5 right-3.5 p-2 rounded-full opacity-55 hover:opacity-80 transition"
        >
          <SubtleCornerWeatherIcon weather={weather} />
        </button>

        {showSeasonPicker && (
          <div className="flex items-center gap-1.5 pr-10 pb-1 overflow-x-auto no-scrollbar">
            <span className="text-xs text-stone-500 shrink-0">Season:</span>
            {(['winter', 'summer', 'rainy', 'spring'] as Season[]).map((s) => (
              <button
                key={s}
                onClick={() => {
                  onOverrideSeason(s);
                  setShowSeasonPicker(false);
                }}
                className={`px-3 py-1 rounded-full text-xs font-medium capitalize shrink-0 transition ${
                  weather.detectedSeason === s
                    ? 'bg-stone-900 text-white'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2 pr-8">
          <h2 className="text-lg font-bold text-stone-900 leading-snug">
            Where are you going today?
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {OCCASIONS.map((o) => (
              <button
                key={o.id}
                onClick={() => {
                  setOccasion(o.id);
                  setPickedOutfitKey(null);
                }}
                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-2xl border text-xs font-semibold transition active:scale-95 ${
                  occasion === o.id
                    ? 'bg-[#D95D39] border-[#D95D39] text-white shadow-sm'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <span className="text-base leading-none">{o.emoji}</span>
                <span>{o.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-stone-100">
          <span className="text-sm font-semibold text-stone-800 block">
            What do you feel like wearing?
          </span>
          <div className="flex flex-wrap gap-1.5">
            {VIBES.map((v) => (
              <button
                key={v.id}
                onClick={() => {
                  setVibe(v.id);
                  setPickedOutfitKey(null);
                }}
                className={`px-3.5 py-2 rounded-2xl text-xs font-semibold border transition ${
                  vibe === v.id
                    ? 'bg-stone-900 border-stone-900 text-white'
                    : 'bg-stone-50 border-stone-200 text-stone-700 hover:bg-stone-100'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <input
            value={preferenceText}
            onChange={(e) => setPreferenceText(e.target.value)}
            placeholder="Or type anything, e.g. white shirt, warm jacket..."
            aria-label="What would you like to wear"
            className="w-full rounded-2xl bg-stone-50 border border-stone-200 px-3.5 py-2.5 text-sm text-stone-800 placeholder:text-stone-400 focus:outline-none focus:border-[#D95D39]"
          />
        </div>

        {garments.length > 0 && (
          <div className="space-y-1.5 pt-2 border-t border-stone-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-stone-500">
                Want to wear a specific piece? Tap it:
              </span>
              {effectiveAnchorId && (
                <button
                  onClick={() => setAnchorId(undefined)}
                  className="text-xs font-semibold text-[#D95D39]"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {profileGarments.map((g) => (
                <button
                  key={g.id}
                  onClick={() => setAnchorId((prev) => (prev === g.id ? undefined : g.id))}
                  className={`shrink-0 flex items-center gap-2 rounded-2xl px-2.5 py-1.5 border text-xs font-medium transition ${
                    effectiveAnchorId === g.id
                      ? 'border-[#D95D39] bg-orange-50 text-[#B84523]'
                      : 'border-stone-200 bg-stone-50 text-stone-700'
                  }`}
                >
                  <img
                    src={g.imageDataUrl}
                    alt={g.name}
                    className="w-7 h-7 rounded-lg object-cover bg-stone-200"
                  />
                  <span className="capitalize max-w-[96px] truncate">{g.category}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Empty Wardrobe State */}
      {garments.length === 0 && (
        <div className="rounded-3xl border-2 border-dashed border-stone-300 bg-white p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-orange-50 text-[#D95D39] flex items-center justify-center mx-auto">
            <Shirt className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-stone-900">Add your clothes to get started</h3>
            <p className="text-sm text-stone-600">
              Upload photos of your shirts, pants, jackets, or dresses—or try sample clothes first.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row justify-center gap-2.5 pt-1">
            <button
              onClick={onOpenUpload}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#D95D39] hover:bg-[#c54f2d] px-5 py-3 text-sm font-bold text-white shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Upload Photos
            </button>
            <button
              onClick={onLoadSample}
              className="rounded-2xl bg-stone-100 hover:bg-stone-200 px-5 py-3 text-sm font-semibold text-stone-800"
            >
              Try Sample Clothes
            </button>
          </div>
        </div>
      )}

      {/* Strictly Top 3 Outfit Cards */}
      {garments.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-bold text-stone-800 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#D95D39]" />
              Your Top {recommendations.length} Outfits
            </h3>
            <span className="text-xs text-stone-500">Top to bottom</span>
          </div>

          {recommendations.length === 0 ? (
            <div className="rounded-3xl border border-stone-200 bg-white p-5 text-sm text-stone-600 space-y-1">
              <p className="font-semibold text-stone-800">
                Need at least 1 Top + 1 Bottom (or 1 Dress) to pair an outfit.
              </p>
              <p className="text-xs text-stone-500">
                Currently matched for this profile:{' '}
                {profileGarments.filter((g) => g.layer === 'base_top' || g.layer === 'mid_layer').length} Tops,{' '}
                {profileGarments.filter((g) => g.layer === 'bottom').length} Bottoms. Check My Closet to adjust an item&apos;s Type if needed.
              </p>
            </div>
          ) : (
            recommendations.map((outfit) => {
              const outfitKey = outfit.items.map((i) => i.id).join('|');
              const isPicked = pickedOutfitKey === outfitKey;
              return (
                <article
                  key={outfit.id}
                  className={`rounded-3xl border p-4 space-y-3 transition shadow-xs ${
                    isPicked
                      ? 'border-emerald-500 bg-emerald-50/60'
                      : 'border-stone-200 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <span className="inline-flex items-center rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-xs font-bold text-[#B84523]">
                        Option {outfit.rank} {outfit.rank === 1 ? '· Best Pick' : ''}
                      </span>
                      <p className="text-sm text-stone-700 leading-snug">{outfit.reason}</p>
                    </div>

                    <button
                      onClick={() => handlePick(outfit)}
                      className={`shrink-0 inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold transition active:scale-95 ${
                        isPicked
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-900 hover:bg-[#D95D39] text-white'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      {isPicked ? 'Picked!' : 'Wear This'}
                    </button>
                  </div>

                  {/* Garment Pieces */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {outfit.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-2.5 rounded-2xl bg-stone-50 border border-stone-200/80 p-2 min-w-0"
                      >
                        <img
                          src={item.imageDataUrl}
                          alt={item.name}
                          className="w-12 h-12 rounded-xl object-cover bg-stone-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-[#D95D39]">
                            {LAYER_LABELS[item.layer] ?? item.layer}
                          </div>
                          <div className="text-xs font-semibold text-stone-900 leading-tight line-clamp-2">
                            {item.name}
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
