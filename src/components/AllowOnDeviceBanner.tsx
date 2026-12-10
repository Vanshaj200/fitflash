import { Download, CheckCircle2, Smartphone, Sparkles, ShieldCheck } from 'lucide-react';
import type { AgeBracket, StyleProfile, UserPreferences } from '../types';
import type { ModelStatus } from '../lib/tagger';

interface Props {
  prefs: UserPreferences;
  modelStatus: ModelStatus;
  canInstallPwa: boolean;
  onAllowAndInstall: () => void;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
}

const AGE_BRACKETS: AgeBracket[] = ['0-17', '18-24', '25-34', '35-44', '45-54', '55+'];
const PROFILES: { id: StyleProfile; label: string }[] = [
  { id: 'menswear', label: 'Menswear' },
  { id: 'womenswear', label: 'Womenswear' },
  { id: 'unisex', label: 'All / Unisex' },
];

export function AllowOnDeviceBanner({
  prefs,
  modelStatus,
  canInstallPwa,
  onAllowAndInstall,
  onUpdatePrefs,
}: Props) {
  const isDownloading = modelStatus.state === 'downloading';
  const isReady = modelStatus.state === 'ready' || modelStatus.state === 'fallback';

  return (
    <section className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/50 p-4 space-y-3 shadow-lg">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300">
            <Sparkles className="w-3.5 h-3.5" />
            On-Device AI &amp; Mobile Web App
          </div>
          <h2 className="text-sm font-semibold text-slate-100">
            {isReady
              ? 'On-Device Engine Ready'
              : 'One-Tap Allow: Cache Light AI on Your Phone'}
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed">
            {isReady
              ? `Cached locally (${modelStatus.detail ?? 'ready'}). Runs offline with zero server wait.`
              : 'Tap Allow once to cache the ~20 MB vision model locally and install as a phone app.'}
          </p>
        </div>

        {!isReady && (
          <button
            onClick={onAllowAndInstall}
            disabled={isDownloading}
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 active:scale-95 disabled:opacity-60 px-3.5 py-2 text-xs font-semibold text-white transition"
          >
            <Download className="w-3.5 h-3.5" />
            {isDownloading ? `${modelStatus.progress}%` : 'Allow'}
          </button>
        )}

        {isReady && (
          <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Active
          </span>
        )}
      </div>

      {isDownloading && (
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-indigo-500 to-cyan-400 transition-all duration-200"
              style={{ width: `${Math.max(8, modelStatus.progress)}%` }}
            />
          </div>
          <p className="text-[11px] text-slate-400">{modelStatus.detail ?? 'Caching model...'}</p>
        </div>
      )}

      {/* Style Profile + Age Bracket for Personalization & Anonymous Project Telemetry */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-slate-800/80">
        <div className="space-y-1">
          <span className="text-[11px] text-slate-400 font-medium">Style Profile</span>
          <div className="flex flex-wrap gap-1.5">
            {PROFILES.map((p) => (
              <button
                key={p.id}
                onClick={() => onUpdatePrefs({ styleProfile: p.id })}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  prefs.styleProfile === p.id
                    ? 'bg-indigo-500 text-white'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <span className="text-[11px] text-slate-400 font-medium">Age Group (Project Insights)</span>
          <div className="flex flex-wrap gap-1">
            {AGE_BRACKETS.map((b) => (
              <button
                key={b}
                onClick={() => onUpdatePrefs({ ageBracket: b })}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                  prefs.ageBracket === b
                    ? 'bg-cyan-500/20 border border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-800/90 border border-transparent text-slate-400'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={prefs.telemetryConsent}
            onChange={(e) => onUpdatePrefs({ telemetryConsent: e.target.checked })}
            className="rounded accent-indigo-500"
          />
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          Share anonymous outfit tags only (no photos)
        </label>

        {!canInstallPwa && (
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Smartphone className="w-3 h-3" />
            iOS: Share → Add to Home Screen
          </span>
        )}
      </div>
    </section>
  );
}
