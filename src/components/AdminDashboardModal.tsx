import { useState } from 'react';
import { BarChart3, Download, Lock, LogOut, ShieldCheck, X } from 'lucide-react';
import type { TelemetryEvent } from '../types';
import { summarizeTelemetryByGeneration } from '../lib/telemetry';

export const ADMIN_EMAIL = 'vanshaj@outlook.in';

interface Props {
  events: TelemetryEvent[];
  onClose: () => void;
  onRefreshEvents: () => Promise<void>;
}

export function AdminDashboardModal({ events, onClose, onRefreshEvents }: Props) {
  const [emailInput, setEmailInput] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(
    () => sessionStorage.getItem('fitflash_admin_email') === ADMIN_EMAIL
  );
  const [authError, setAuthError] = useState('');
  const [activeView, setActiveView] = useState<'trends' | 'logs'>('trends');

  const summary = summarizeTelemetryByGeneration(events);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = emailInput.trim().toLowerCase();
    if (normalized !== ADMIN_EMAIL) {
      setAuthError('Access restricted to authorized admin email.');
      return;
    }
    sessionStorage.setItem('fitflash_admin_email', ADMIN_EMAIL);
    setAuthError('');
    setIsUnlocked(true);
    await onRefreshEvents();
  };

  const handleLock = () => {
    sessionStorage.removeItem('fitflash_admin_email');
    setIsUnlocked(false);
    setEmailInput('');
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            admin: ADMIN_EMAIL,
            exportedAt: new Date().toISOString(),
            summary,
            events,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fitflash-admin-trends.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const header = 'id,type,timestamp,age_bracket,style_profile,occasion,weather_bucket,details';
    const rows = events.map((ev) => {
      const p = ev.payload;
      const rawDetails =
        ev.type === 'item_cataloged'
          ? `${p.category ?? ''}|${p.material ?? ''}|${p.color_family ?? ''}`
          : JSON.stringify(p.items ?? []);
      const details = rawDetails.replace(/[\r\n]+/g, ' ').replaceAll('"', '""');
      return [
        ev.id,
        ev.type,
        new Date(ev.timestamp).toISOString(),
        p.age_bracket ?? '',
        p.style_profile ?? '',
        p.occasion ?? '',
        p.weather_bucket ?? '',
        `"${details}"`,
      ].join(',');
    });
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fitflash-admin-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-lg rounded-3xl border border-stone-200 bg-white p-5 space-y-4 shadow-xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-orange-50 text-[#D95D39]">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-stone-900">Admin Dashboard</h3>
              <p className="text-[11px] text-stone-500">
                {isUnlocked ? ADMIN_EMAIL : 'Authorized access only'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close admin dashboard"
            className="p-1.5 rounded-full text-stone-400 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isUnlocked ? (
          <form onSubmit={handleUnlock} className="space-y-3">
            <div className="rounded-2xl bg-stone-50 border border-stone-200 p-3.5 text-xs text-stone-600 flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <span>
                Enter the authorized admin email ID to view generational clothing trends and user event logs.
              </span>
            </div>

            <input
              type="email"
              required
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="Enter admin email..."
              className="w-full rounded-2xl bg-stone-50 border border-stone-200 px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:border-[#D95D39]"
            />

            {authError && <p className="text-xs font-medium text-rose-600">{authError}</p>}

            <button
              type="submit"
              className="w-full rounded-2xl bg-stone-900 hover:bg-stone-800 py-3 text-sm font-bold text-white"
            >
              Open Admin Dashboard
            </button>
          </form>
        ) : (
          <div className="space-y-3">
            {/* Sub-tabs */}
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex rounded-xl bg-stone-100 p-1 text-xs font-semibold">
                <button
                  onClick={() => setActiveView('trends')}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    activeView === 'trends' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                  }`}
                >
                  Trends ({summary.totalEvents})
                </button>
                <button
                  onClick={() => setActiveView('logs')}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    activeView === 'logs' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-500'
                  }`}
                >
                  Event Logs ({events.length})
                </button>
              </div>

              <button
                onClick={handleLock}
                className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 hover:text-stone-800"
              >
                <LogOut className="w-3.5 h-3.5" />
                Lock
              </button>
            </div>

            {activeView === 'trends' ? (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-700">
                  <BarChart3 className="w-4 h-4 text-[#D95D39]" />
                  Generational Breakdown
                </div>
                {Object.entries(summary.byAgeBracket).map(([bracket, info]) => (
                  <div
                    key={bracket}
                    className="flex items-center justify-between gap-2 rounded-2xl bg-stone-50 border border-stone-200 px-3 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-bold text-[#D95D39] w-12 shrink-0">
                        {bracket}
                      </span>
                      <span className="text-stone-600 truncate">
                        {info.topMaterials.length > 0
                          ? `${info.topMaterials.join(', ')} · ${info.topColors.join(', ')}`
                          : 'No events yet'}
                      </span>
                    </div>
                    <span className="font-mono font-semibold text-stone-800">{info.count}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {events.length === 0 ? (
                  <p className="text-xs text-stone-500 py-4 text-center">No events recorded yet.</p>
                ) : (
                  events.slice(0, 30).map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-2xl bg-stone-50 border border-stone-200 p-2.5 text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between font-semibold text-stone-800">
                        <span>{ev.type}</span>
                        <span className="text-stone-400 font-normal">
                          {new Date(ev.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <pre className="font-mono text-[10px] text-stone-600 overflow-x-auto">
                        {JSON.stringify(ev.payload)}
                      </pre>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-stone-100">
              <button
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 px-3.5 py-2 text-xs font-semibold text-stone-800"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D95D39] hover:bg-[#c54f2d] px-4 py-2 text-xs font-bold text-white"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
