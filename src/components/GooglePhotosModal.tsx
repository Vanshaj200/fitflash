import { useRef } from 'react';
import {
  UserCheck,
  X,
  CheckCircle2,
  Info,
  Loader2,
  AlertCircle,
  FolderSearch,
  ExternalLink,
} from 'lucide-react';
import { isNativeFaceDetectorSupported } from '../lib/faceFilter';
import { GooglePhotosIcon } from './GooglePhotosIcon';

export interface SyncStatus {
  running: boolean;
  percent: number;
  processed: number;
  total: number;
  imported: number;
  skipped: number;
  message: string;
  pickerUri?: string;
  popupBlocked?: boolean;
  isError?: boolean;
}

export function ProgressRing({
  percent,
  size = 18,
  strokeWidth = 2.5,
}: {
  percent: number;
  size?: number;
  strokeWidth?: number;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90 shrink-0">
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.2"
        strokeWidth={strokeWidth}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="#D95D39"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        className="transition-all duration-200"
      />
    </svg>
  );
}

interface Props {
  googlePhotosConnected: boolean;
  faceReferenceDataUrl?: string;
  syncStatus: SyncStatus;
  onClose: () => void;
  onSetFaceReference: (file: File) => void;
  onClearFaceReference: () => void;
  onStartGooglePhotosSync: () => void;
  onCancelSync: () => void;
  onTestBackgroundFilter: (files: FileList) => void;
}

export function GooglePhotosModal({
  googlePhotosConnected,
  faceReferenceDataUrl,
  syncStatus,
  onClose,
  onSetFaceReference,
  onClearFaceReference,
  onStartGooglePhotosSync,
  onCancelSync,
  onTestBackgroundFilter,
}: Props) {
  const selfieRef = useRef<HTMLInputElement>(null);
  const testBatchRef = useRef<HTMLInputElement>(null);
  const faceSupported = isNativeFaceDetectorSupported();
  const showProgress = syncStatus.running || syncStatus.total > 0 || syncStatus.message !== 'Idle';

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-5 space-y-3.5 shadow-xl max-h-[88vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-stone-100">
              <GooglePhotosIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">Google Photos</h3>
              <p className="text-xs text-stone-500">Connect your account to import clothes</p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Google Photos sync"
            className="p-1.5 rounded-full text-stone-400 hover:bg-stone-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Optional Face Reference */}
        <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-800">
              <UserCheck className="w-4 h-4 text-[#D95D39]" />
              Only Import My Own Photos
            </div>
            {faceReferenceDataUrl && (
              <button
                onClick={onClearFaceReference}
                className="text-[11px] font-semibold text-stone-500 hover:text-stone-800"
              >
                Remove
              </button>
            )}
          </div>

          <p className="text-xs text-stone-600 leading-relaxed">
            Add one selfie stored privately on your phone so syncing focuses on photos with your face and main clothes.
          </p>

          <div className="flex items-center gap-3">
            {faceReferenceDataUrl && (
              <img
                src={faceReferenceDataUrl}
                alt="Your face reference"
                className="w-11 h-11 rounded-full object-cover border-2 border-[#D95D39]"
              />
            )}
            <button
              onClick={() => selfieRef.current?.click()}
              className="rounded-xl bg-white border border-stone-200 hover:bg-stone-100 px-3.5 py-2 text-xs font-semibold text-stone-800"
            >
              {faceReferenceDataUrl ? 'Change Selfie' : 'Add Reference Selfie'}
            </button>
          </div>

          {!faceSupported && (
            <p className="text-[11px] text-stone-500 flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-stone-400" />
              Face matching runs on supported mobile Chrome browsers; other browsers automatically filter by clothing items.
            </p>
          )}

          <input
            ref={selfieRef}
            type="file"
            accept="image/*"
            capture="user"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onSetFaceReference(f);
              e.target.value = '';
            }}
          />
        </div>

        {/* Live 0-100% Progress Bar + Circular Ring + Direct Picker Link */}
        {showProgress && (
          <div
            className={`rounded-2xl border p-3.5 space-y-2.5 ${
              syncStatus.isError
                ? 'border-amber-200 bg-amber-50 text-amber-900'
                : 'border-stone-200 bg-stone-50 text-stone-800'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-2 min-w-0">
                {syncStatus.running ? (
                  <ProgressRing percent={syncStatus.percent} size={20} strokeWidth={2.5} />
                ) : syncStatus.isError ? (
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span className="truncate">{syncStatus.message}</span>
              </span>
              {(syncStatus.running || syncStatus.total > 0) && (
                <span className="font-mono font-bold text-[#D95D39] shrink-0">
                  {Math.round(syncStatus.percent)}%
                </span>
              )}
            </div>

            {syncStatus.pickerUri && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <a
                  href={syncStatus.pickerUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#D95D39] hover:bg-[#c54f2d] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Open Google Photos
                </a>
                {syncStatus.popupBlocked && (
                  <span className="text-[11px] text-amber-800">
                    Tap here to choose your photos, then return to this tab.
                  </span>
                )}
              </div>
            )}

            {(syncStatus.running || syncStatus.total > 0) && (
              <div className="space-y-1.5">
                <div className="h-2.5 w-full rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D95D39] to-amber-500 transition-all duration-200"
                    style={{ width: `${Math.max(syncStatus.running ? 3 : 0, Math.min(100, syncStatus.percent))}%` }}
                  />
                </div>
                {syncStatus.total > 0 && (
                  <div className="flex items-center justify-between text-[11px] text-stone-500">
                    <span>
                      Imported {syncStatus.imported} · Skipped {syncStatus.skipped}
                    </span>
                    <span className="font-mono">
                      {syncStatus.processed}/{syncStatus.total} photos
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Primary Connect CTA + Cancel / Device Batch Picker */}
        <div className="space-y-2">
          {syncStatus.running ? (
            <button
              type="button"
              onClick={onCancelSync}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-stone-900 hover:bg-stone-800 py-3.5 px-4 text-sm font-bold text-white shadow-sm transition"
            >
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              Cancel Sync ({Math.round(syncStatus.percent)}%)
            </button>
          ) : (
            <button
              onClick={onStartGooglePhotosSync}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[#D95D39] hover:bg-[#c54f2d] active:scale-[0.99] py-3.5 px-4 text-sm font-bold text-white shadow-sm transition"
            >
              <GooglePhotosIcon className="w-4 h-4 shrink-0 bg-white rounded-full p-0.5" />
              {googlePhotosConnected ? 'Sync Clothes from Google Photos' : 'Connect Google Photos'}
            </button>
          )}

          <button
            type="button"
            onClick={() => testBatchRef.current?.click()}
            disabled={syncStatus.running}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-2xl bg-stone-100 hover:bg-stone-200 border border-stone-200 py-2.5 px-4 text-xs font-semibold text-stone-800 transition"
          >
            <FolderSearch className="w-3.5 h-3.5 text-[#D95D39]" />
            Pick Multiple Photos from Device
          </button>

          <input
            ref={testBatchRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onTestBackgroundFilter(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </div>
  );
}
