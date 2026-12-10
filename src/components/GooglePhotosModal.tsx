import { useRef } from 'react';
import { UserCheck, X, CheckCircle2, Info, Loader2 } from 'lucide-react';
import { GooglePhotosIcon } from './GooglePhotosIcon';
import { isNativeFaceDetectorSupported } from '../lib/faceFilter';

export interface SyncStatus {
  running: boolean;
  processed: number;
  total: number;
  imported: number;
  skipped: number;
  message: string;
}

interface Props {
  googlePhotosConnected: boolean;
  faceReferenceDataUrl?: string;
  syncStatus: SyncStatus;
  onClose: () => void;
  onSetFaceReference: (file: File) => void;
  onClearFaceReference: () => void;
  onStartGooglePhotosSync: () => void;
}

export function GooglePhotosModal({
  googlePhotosConnected,
  faceReferenceDataUrl,
  syncStatus,
  onClose,
  onSetFaceReference,
  onClearFaceReference,
  onStartGooglePhotosSync,
}: Props) {
  const selfieRef = useRef<HTMLInputElement>(null);
  const faceSupported = isNativeFaceDetectorSupported();

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-3">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-5 space-y-4 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-2xl bg-stone-100">
              <GooglePhotosIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-stone-900">Google Photos Sync</h3>
              <p className="text-xs text-stone-500">Optional · Runs quietly in background</p>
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

        {/* Step 1: Optional Face Reference so only user's own photos get imported */}
        <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-stone-800">
              <UserCheck className="w-4 h-4 text-[#D95D39]" />
              Only Sync My Photos (Optional Face Filter)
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
            Add one selfie stored privately on your phone so background sync focuses on photos with your face and main clothes.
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
              Face detection runs on supported mobile Chrome browsers; other browsers automatically filter by clothing items.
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

        {/* Sync Progress */}
        {(syncStatus.running || syncStatus.total > 0) && (
          <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold text-stone-800">
              <span className="inline-flex items-center gap-1.5">
                {syncStatus.running ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D95D39]" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                )}
                {syncStatus.message}
              </span>
              {syncStatus.total > 0 && (
                <span className="font-mono text-stone-500">
                  {syncStatus.processed}/{syncStatus.total}
                </span>
              )}
            </div>
            {syncStatus.total > 0 && (
              <p className="text-[11px] text-stone-500">
                Imported {syncStatus.imported} clothes · Skipped {syncStatus.skipped} non-matching photos
              </p>
            )}
          </div>
        )}

        <div className="rounded-2xl bg-orange-50/70 border border-orange-200/80 p-3 text-[11px] text-stone-700 leading-relaxed">
          Google Photos uses Google&apos;s secure Picker permission (one-time sign-in). Selected clothing photos are scanned quietly in the background while you keep using the app.
        </div>

        <button
          onClick={onStartGooglePhotosSync}
          disabled={syncStatus.running}
          className="w-full rounded-2xl bg-[#D95D39] hover:bg-[#c54f2d] active:scale-[0.99] disabled:opacity-60 py-3.5 px-4 text-sm font-bold text-white shadow-sm transition"
        >
          {syncStatus.running
            ? 'Syncing in Background...'
            : googlePhotosConnected
            ? 'Pick & Sync Clothes from Google Photos'
            : 'Connect Google Photos'}
        </button>
      </div>
    </div>
  );
}
