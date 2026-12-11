import { Sparkles, CheckCircle2, Smartphone, SlidersHorizontal, X, Images } from 'lucide-react';
import type { AgeBracket, StyleProfile, UserPreferences } from '../types';
import type { ModelStatus } from '../lib/tagger';

interface Props {
  prefs: UserPreferences;
  modelStatus: ModelStatus;
  canInstallPwa: boolean;
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  onAllowAndInstall: () => void;
  onConnectGooglePhotos: () => void;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
}

const AGE_BRACKETS: { id: AgeBracket; label: string }[] = [
  { id: '0-17', label: 'Under 18' },
  { id: '18-24', label: '18–24' },
  { id: '25-34', label: '25–34' },
  { id: '35-44', label: '35–44' },
  { id: '45-54', label: '45–54' },
  { id: '55+', label: '55+' },
];

const PROFILES: { id: StyleProfile; label: string }[] = [
  { id: 'menswear', label: "Men's" },
  { id: 'womenswear', label: "Women's" },
  { id: 'unisex', label: 'Everyone' },
];

export function AllowOnDeviceBanner({
  prefs,
  modelStatus,
  canInstallPwa,
  isOpen,
  onToggleOpen,
  onAllowAndInstall,
  onConnectGooglePhotos,
  onUpdatePrefs,
}: Props) {
  const isDownloading = modelStatus.state === 'downloading';
  const isReady = modelStatus.state === 'ready' || modelStatus.state === 'fallback' || prefs.modelAllowed;

  if (!isOpen) {
    const profileLabel = PROFILES.find((p) => p.id === prefs.styleProfile)?.label ?? "Men's";
    const ageLabel = AGE_BRACKETS.find((a) => a.id === prefs.ageBracket)?.label ?? prefs.ageBracket;
    return (
      <div className="flex items-center justify-between rounded-2xl bg-white border border-stone-200/90 px-4 py-2.5 shadow-xs">
        <div className="flex items-center gap-2 text-sm text-stone-700 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="truncate">
            Dressing <strong className="font-semibold text-stone-900">{profileLabel}</strong> · Age{' '}
            <strong className="font-semibold text-stone-900">{ageLabel}</strong>
          </span>
          {modelStatus.state === 'ready' && (
            <span
              title={modelStatus.detail || 'On-device AI Ready'}
              className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700"
            >
              AI Ready
            </span>
          )}
          {modelStatus.state === 'downloading' && (
            <span
              title={modelStatus.detail || 'Loading AI model'}
              className="shrink-0 rounded-full bg-orange-50 border border-orange-200 px-2 py-0.5 text-[10px] font-semibold text-[#D95D39]"
            >
              AI {modelStatus.progress}%
            </span>
          )}
        </div>
        <button
          onClick={() => onToggleOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 transition"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Change
        </button>
      </div>
    );
  }

  return (
    <section className="rounded-3xl border border-stone-200 bg-white p-5 space-y-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600">
            <Sparkles className="w-4 h-4" />
            Quick Setup
          </div>
          <h2 className="text-base font-bold text-stone-900">
            {isReady ? 'Your Smart Closet Is Ready' : 'Turn On Instant Outfit Helper'}
          </h2>
          <p className="text-sm text-stone-600 leading-relaxed">
            {isReady
              ? 'Saved on your phone so it opens fast and works anytime.'
              : 'Tap Allow once to save this helper on your phone and pick your style below.'}
          </p>
        </div>

        <button
          onClick={() => onToggleOpen(false)}
          aria-label="Close setup"
          className="p-1.5 rounded-full text-stone-400 hover:bg-stone-100 hover:text-stone-700"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!isReady && (
        <button
          onClick={onAllowAndInstall}
          disabled={isDownloading}
          className="w-full rounded-2xl bg-[#D95D39] hover:bg-[#c54f2d] active:scale-[0.99] disabled:opacity-60 py-3.5 px-4 text-sm font-bold text-white shadow-sm transition"
        >
          {isDownloading ? `Setting up... ${modelStatus.progress}%` : 'Allow & Save to Phone'}
        </button>
      )}

      <button
        onClick={onConnectGooglePhotos}
        className={`w-full inline-flex items-center justify-center gap-2 rounded-2xl border py-2.5 px-4 text-xs font-semibold transition ${
          prefs.googlePhotosConnected
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100'
        }`}
      >
        <Images className="w-4 h-4 text-[#D95D39]" />
        {prefs.googlePhotosConnected
          ? 'Google Photos Connected · Sync Clothes'
          : 'Connect Google Photos (One-Time Permission)'}
      </button>

      {isDownloading && (
        <div className="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
          <div
            className="h-full bg-[#D95D39] transition-all duration-200"
            style={{ width: `${Math.max(10, modelStatus.progress)}%` }}
          />
        </div>
      )}

      <div className="space-y-3 pt-1">
        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-stone-700">Who are these clothes for?</span>
          <div className="grid grid-cols-3 gap-2">
            {PROFILES.map((p) => (
              <button
                key={p.id}
                onClick={() => onUpdatePrefs({ styleProfile: p.id })}
                className={`py-2.5 px-3 rounded-2xl text-sm font-semibold border transition ${
                  prefs.styleProfile === p.id
                    ? 'bg-stone-900 text-white border-stone-900'
                    : 'bg-stone-50 text-stone-700 border-stone-200 hover:bg-stone-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-stone-700">Choose age group</span>
          <div className="grid grid-cols-3 gap-2">
            {AGE_BRACKETS.map((b) => (
              <button
                key={b.id}
                onClick={() => onUpdatePrefs({ ageBracket: b.id })}
                className={`py-2 px-2 rounded-2xl text-xs font-semibold border transition ${
                  prefs.ageBracket === b.id
                    ? 'bg-orange-50 border-[#D95D39] text-[#B84523]'
                    : 'bg-stone-50 border-stone-200 text-stone-600 hover:bg-stone-100'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 text-xs text-stone-500">
        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={prefs.telemetryConsent}
            onChange={(e) => onUpdatePrefs({ telemetryConsent: e.target.checked })}
            className="w-4 h-4 rounded accent-[#D95D39]"
          />
          Share anonymous style trends only
        </label>

        {!canInstallPwa && (
          <span className="inline-flex items-center gap-1 text-stone-400">
            <Smartphone className="w-3.5 h-3.5" />
            iPhone: Share → Add to Home Screen
          </span>
        )}
      </div>
    </section>
  );
}
