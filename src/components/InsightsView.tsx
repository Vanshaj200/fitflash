import { Activity, ShieldCheck, Clock, BarChart3, Download } from 'lucide-react';
import type { TelemetryEvent, UserPreferences } from '../types';
import { summarizeTelemetryByGeneration } from '../lib/telemetry';

interface Props {
  bootMs: number;
  lastWeatherMs: number;
  lastTagMs: number | null;
  events: TelemetryEvent[];
  prefs: UserPreferences;
}

export function InsightsView({ bootMs, lastWeatherMs, lastTagMs, events, prefs }: Props) {
  const summary = summarizeTelemetryByGeneration(events);
  const brackets = Object.entries(summary.byAgeBracket);

  const handleExportReport = () => {
    const blob = new Blob([JSON.stringify({ summary, events }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fitflash-generational-trends.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      {/* Live Performance Telemetry */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <Clock className="w-4 h-4 text-cyan-400" />
          Measured On-Device Speed
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
            <div className="text-[11px] text-slate-400">App Boot</div>
            <div className="text-sm font-mono font-semibold text-emerald-300">{bootMs} ms</div>
          </div>
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
            <div className="text-[11px] text-slate-400">Weather Sync</div>
            <div className="text-sm font-mono font-semibold text-cyan-300">{lastWeatherMs} ms</div>
          </div>
          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-2.5">
            <div className="text-[11px] text-slate-400">Photo Tag</div>
            <div className="text-sm font-mono font-semibold text-indigo-300">
              {lastTagMs !== null ? `${lastTagMs} ms` : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* 10k-User Generational Data Preview */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <BarChart3 className="w-4 h-4 text-indigo-400" />
            Generational Trend Queue ({summary.totalEvents} events)
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              {prefs.telemetryConsent ? 'Anon Opt-In' : 'Paused'}
            </span>
            <button
              onClick={handleExportReport}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-2 py-1 text-[11px] text-slate-200"
            >
              <Download className="w-3 h-3" />
              Export
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Anonymized metadata collected for brand design trends across age brackets (zero photos, zero PII, 0 ms UI blocking).
        </p>

        <div className="space-y-1.5">
          {brackets.map(([bracket, info]) => (
            <div
              key={bracket}
              className="flex items-center justify-between gap-2 rounded-xl bg-slate-950/70 border border-slate-800/80 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                <span className="font-mono font-semibold text-indigo-300 w-12">{bracket}</span>
                <span className="text-slate-400">
                  {info.topMaterials.length > 0
                    ? `${info.topMaterials.join(', ')} · ${info.topColors.join(', ')}`
                    : 'No events logged yet'}
                </span>
              </div>
              <span className="font-mono text-slate-300">{info.count}</span>
            </div>
          ))}
        </div>

        {events.length > 0 && (
          <div className="space-y-1 pt-2 border-t border-slate-800/80">
            <div className="flex items-center gap-1 text-[11px] text-slate-400">
              <Activity className="w-3 h-3" />
              Latest anonymized payload queued:
            </div>
            <pre className="rounded-xl bg-slate-950 border border-slate-800 p-2.5 text-[10px] font-mono text-slate-300 overflow-x-auto">
              {JSON.stringify(events[0].payload, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
