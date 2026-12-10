import { useEffect, useRef, useState } from 'react';
import { Sparkles, Shirt, Plus, Lock, Loader2 } from 'lucide-react';
import { GooglePhotosIcon } from './components/GooglePhotosIcon';
import type {
  Garment,
  Occasion,
  OutfitRecommendation,
  Season,
  TelemetryEvent,
  UserPreferences,
  WeatherSnapshot,
} from './types';
import {
  createDefaultPreferences,
  deleteGarment,
  getAllGarments,
  getAllTelemetryEvents,
  getPreferences,
  saveGarment,
  saveGarmentsBatch,
  savePreferences,
} from './lib/db';
import { createFallbackWeather, getWeatherFast } from './lib/weather';
import { buildSampleWardrobe } from './lib/sampleWardrobe';
import { processAndTagPhoto, taggerService, type ModelStatus } from './lib/tagger';
import {
  consumeGoogleOAuthRedirectCallback,
  getSavedGooglePhotosToken,
  isGooglePhotosConfigured,
  pickClothesFromGooglePhotos,
  redirectToGooglePhotosAuth,
} from './lib/googlePhotos';
import { matchesUserFaceOrFallback } from './lib/faceFilter';
import { trackGarmentCataloged, trackOutfitChosen } from './lib/telemetry';
import { AllowOnDeviceBanner } from './components/AllowOnDeviceBanner';
import { StylistView } from './components/StylistView';
import { ClosetView } from './components/ClosetView';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { GooglePhotosModal, type SyncStatus } from './components/GooglePhotosModal';

type Tab = 'today' | 'closet';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

async function compressSelfieToDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 240 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return canvas.toDataURL('image/webp', 0.8);
}

export function App() {
  const globalUploadRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<Tab>('today');
  const [garments, setGarments] = useState<Garment[]>([]);
  const [prefs, setPrefs] = useState<UserPreferences>(createDefaultPreferences);
  const [weather, setWeather] = useState<WeatherSnapshot>(() => createFallbackWeather('spring'));
  const [modelStatus, setModelStatus] = useState<ModelStatus>({ state: 'idle', progress: 0 });
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const [isTagging, setIsTagging] = useState(false);
  const [deferredInstall, setDeferredInstall] = useState<BeforeInstallPromptEvent | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [showPhotosModal, setShowPhotosModal] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    running: false,
    processed: 0,
    total: 0,
    imported: 0,
    skipped: 0,
    message: 'Idle',
  });
  const [showAdminModal, setShowAdminModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('admin') === '1';
  });

  useEffect(() => {
    const unsub = taggerService.subscribe(setModelStatus);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstall(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    (async () => {
      const oauthCallback = consumeGoogleOAuthRedirectCallback();

      const [loadedGarments, loadedPrefs, loadedEvents] = await Promise.all([
        getAllGarments(),
        getPreferences(),
        getAllTelemetryEvents(),
      ]);

      let nextPrefs = loadedPrefs;
      if (oauthCallback.connected && !loadedPrefs.googlePhotosConnected) {
        nextPrefs = { ...loadedPrefs, googlePhotosConnected: true };
        void savePreferences(nextPrefs);
      }

      setGarments(loadedGarments);
      setPrefs(nextPrefs);
      setEvents(loadedEvents);
      setSetupOpen(!nextPrefs.modelAllowed);

      if (oauthCallback.connected) {
        setShowPhotosModal(true);
        setSyncStatus({
          running: false,
          processed: 0,
          total: 0,
          imported: 0,
          skipped: 0,
          message: 'Google Photos connected! Tap Sync Clothes to import.',
        });
      } else if (oauthCallback.error) {
        setShowPhotosModal(true);
        setSyncStatus({
          running: false,
          processed: 0,
          total: 0,
          imported: 0,
          skipped: 0,
          isError: true,
          message: oauthCallback.error,
        });
      }

      if (nextPrefs.modelAllowed) {
        taggerService.initModel();
      }

      const w = await getWeatherFast(nextPrefs.cityQuery, (fresh) => {
        setWeather(fresh);
      });
      setWeather(w);
    })();

    return () => {
      unsub();
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, []);

  const handleUpdatePrefs = (patch: Partial<UserPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void savePreferences(next);
      return next;
    });
  };

  const handleAllowAndInstall = async () => {
    if ('storage' in navigator && 'persist' in navigator.storage) {
      void navigator.storage.persist();
    }
    handleUpdatePrefs({ modelAllowed: true });
    taggerService.initModel();

    if (deferredInstall) {
      await deferredInstall.prompt();
      await deferredInstall.userChoice;
      setDeferredInstall(null);
    }
    setSetupOpen(false);
  };

  const handleOverrideSeason = (season: Season) => {
    setWeather(createFallbackWeather(season));
  };

  const handleLoadSample = async () => {
    const samples = buildSampleWardrobe();
    await saveGarmentsBatch(samples);
    const updated = await getAllGarments();
    setGarments(updated);
    for (const s of samples.slice(0, 4)) {
      trackGarmentCataloged(s, prefs);
    }
    setEvents(await getAllTelemetryEvents());
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    setIsTagging(true);
    try {
      const created: Garment[] = [];
      for (const file of Array.from(files)) {
        const garment = await processAndTagPhoto(file, prefs.styleProfile);
        await saveGarment(garment);
        created.push(garment);
        trackGarmentCataloged(garment, prefs);
      }
      setGarments((prev) => [...created.reverse(), ...prev]);
      setTab('closet');
      setEvents(await getAllTelemetryEvents());
    } finally {
      setIsTagging(false);
    }
  };

  const runBackgroundGoogleSync = async (files: File[]) => {
    setSyncStatus({
      running: true,
      processed: 0,
      total: files.length,
      imported: 0,
      skipped: 0,
      message: 'Filtering & tagging in background...',
    });

    let imported = 0;
    let skipped = 0;
    let processed = 0;

    for (const file of files) {
      const faceCheck = await matchesUserFaceOrFallback(file, prefs.faceReferenceDataUrl);
      if (!faceCheck.accepted) {
        skipped++;
        processed++;
        setSyncStatus({
          running: true,
          processed,
          total: files.length,
          imported,
          skipped,
          message: 'Scanning photos in background...',
        });
        continue;
      }

      const garment = await processAndTagPhoto(file, prefs.styleProfile);
      await saveGarment(garment);
      trackGarmentCataloged(garment, prefs);
      imported++;
      processed++;
      setGarments((prev) => [garment, ...prev]);

      setSyncStatus({
        running: true,
        processed,
        total: files.length,
        imported,
        skipped,
        message: 'Scanning photos in background...',
      });
      // Yield back to browser frame so scrolling/tapping stays instant
      await new Promise((r) => setTimeout(r, 0));
    }

    setEvents(await getAllTelemetryEvents());
    setSyncStatus({
      running: false,
      processed,
      total: files.length,
      imported,
      skipped,
      message: 'Background sync complete',
    });
  };

  const handleStartGooglePhotosSync = async () => {
    if (!isGooglePhotosConfigured()) {
      setSyncStatus({
        running: false,
        processed: 0,
        total: 0,
        imported: 0,
        skipped: 0,
        isError: true,
        message:
          'Google Photos sign-in needs the app owner to set VITE_GOOGLE_CLIENT_ID in .env.local. Use "Pick Multiple Photos from Device" below for now.',
      });
      return;
    }

    if (!getSavedGooglePhotosToken()) {
      setSyncStatus((prev) => ({
        ...prev,
        running: true,
        isError: false,
        message: 'Redirecting to Google sign-in...',
      }));
      redirectToGooglePhotosAuth();
      return;
    }

    try {
      setSyncStatus((prev) => ({
        ...prev,
        running: true,
        isError: false,
        message: 'Opening Google Photos...',
      }));
      const files = await pickClothesFromGooglePhotos((msg) => {
        setSyncStatus((prev) => ({ ...prev, running: true, isError: false, message: msg }));
      });
      handleUpdatePrefs({ googlePhotosConnected: true });
      if (files.length === 0) {
        setSyncStatus((prev) => ({
          ...prev,
          running: false,
          isError: false,
          message: 'No photos selected.',
        }));
        return;
      }
      void runBackgroundGoogleSync(files);
    } catch (err) {
      setSyncStatus((prev) => ({
        ...prev,
        running: false,
        isError: true,
        message: err instanceof Error ? err.message : 'Google Photos sync canceled.',
      }));
    }
  };

  const handleSetFaceReference = async (file: File) => {
    const dataUrl = await compressSelfieToDataUrl(file);
    handleUpdatePrefs({ faceReferenceDataUrl: dataUrl });
  };

  const handleUpdateGarment = async (garment: Garment) => {
    await saveGarment(garment);
    setGarments((prev) => prev.map((g) => (g.id === garment.id ? garment : g)));
  };

  const handleDeleteGarment = async (id: string) => {
    await deleteGarment(id);
    setGarments((prev) => prev.filter((g) => g.id !== id));
  };

  const handleSelectOutfit = async (outfit: OutfitRecommendation, occasion: Occasion) => {
    const now = Date.now();
    const updatedItems = outfit.items.map((item) => ({
      ...item,
      wearCount: item.wearCount + 1,
      lastWornAt: now,
    }));
    await saveGarmentsBatch(updatedItems);
    const map = new Map(updatedItems.map((i) => [i.id, i]));
    setGarments((prev) => prev.map((g) => map.get(g.id) ?? g));
    trackOutfitChosen(outfit, occasion, weather, prefs);
    setEvents(await getAllTelemetryEvents());
  };

  const refreshAdminEvents = async () => {
    setEvents(await getAllTelemetryEvents());
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-stone-900 pb-28">
      {/* Hidden Global Photo Picker */}
      <input
        ref={globalUploadRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleUploadFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Friendly Daylight Header with Optional Google Photos Icon + Add Clothes */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#FAF8F5]/90 border-b border-stone-200/80">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <img src="/icon.svg" alt="FitFlash" className="w-8 h-8 rounded-xl shadow-xs" />
            <div>
              <h1 className="text-base font-bold tracking-tight text-stone-900 leading-none">
                FitFlash
              </h1>
              <span className="text-[11px] text-stone-500">Your daily outfit helper</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowPhotosModal(true)}
              aria-label="Connect Google Photos"
              title="Optional: Connect Google Photos"
              className="relative inline-flex items-center gap-1.5 rounded-full bg-white border border-stone-200 hover:bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 active:scale-95 transition shadow-2xs"
            >
              {syncStatus.running ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#D95D39]" />
              ) : (
                <GooglePhotosIcon className="w-4 h-4 shrink-0" />
              )}
              <span>Photos</span>
              {prefs.googlePhotosConnected && !syncStatus.running && (
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
              )}
            </button>

            <button
              onClick={() => globalUploadRef.current?.click()}
              disabled={isTagging}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#D95D39] hover:bg-[#c54f2d] active:scale-95 disabled:opacity-60 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition"
            >
              <Plus className="w-4 h-4" />
              {isTagging ? 'Saving...' : 'Add Clothes'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-xl mx-auto px-3.5 py-4 space-y-4">
        <AllowOnDeviceBanner
          prefs={prefs}
          modelStatus={modelStatus}
          canInstallPwa={Boolean(deferredInstall)}
          isOpen={setupOpen}
          onToggleOpen={setSetupOpen}
          onAllowAndInstall={handleAllowAndInstall}
          onConnectGooglePhotos={() => setShowPhotosModal(true)}
          onUpdatePrefs={handleUpdatePrefs}
        />

        {tab === 'today' && (
          <StylistView
            garments={garments}
            weather={weather}
            styleProfile={prefs.styleProfile}
            onOverrideSeason={handleOverrideSeason}
            onSelectOutfit={handleSelectOutfit}
            onOpenUpload={() => globalUploadRef.current?.click()}
            onLoadSample={handleLoadSample}
          />
        )}

        {tab === 'closet' && (
          <ClosetView
            garments={garments}
            styleProfile={prefs.styleProfile}
            isTagging={isTagging}
            onUploadFiles={handleUploadFiles}
            onSyncGooglePhotos={() => setShowPhotosModal(true)}
            onUpdateGarment={handleUpdateGarment}
            onDeleteGarment={handleDeleteGarment}
            onLoadSample={handleLoadSample}
          />
        )}

        {/* Discreet Admin Trigger in Footer (Protected by vanshaj@outlook.in) */}
        <footer className="pt-4 pb-2 flex justify-center">
          <button
            onClick={() => setShowAdminModal(true)}
            className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-stone-600 transition"
          >
            <Lock className="w-3 h-3" />
            Admin Dashboard
          </button>
        </footer>
      </main>

      {showPhotosModal && (
        <GooglePhotosModal
          googlePhotosConnected={prefs.googlePhotosConnected}
          faceReferenceDataUrl={prefs.faceReferenceDataUrl}
          syncStatus={syncStatus}
          onClose={() => setShowPhotosModal(false)}
          onSetFaceReference={handleSetFaceReference}
          onClearFaceReference={() => handleUpdatePrefs({ faceReferenceDataUrl: undefined })}
          onStartGooglePhotosSync={handleStartGooglePhotosSync}
          onTestBackgroundFilter={(files) => void runBackgroundGoogleSync(Array.from(files))}
        />
      )}

      {showAdminModal && (
        <AdminDashboardModal
          events={events}
          onClose={() => setShowAdminModal(false)}
          onRefreshEvents={refreshAdminEvents}
        />
      )}

      {/* Friendly Thumb-Zone Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-stone-200 safe-bottom">
        <div className="max-w-xl mx-auto grid grid-cols-3 items-center px-3 pt-2">
          <button
            onClick={() => setTab('today')}
            className={`flex flex-col items-center gap-0.5 py-1.5 rounded-2xl text-xs font-semibold transition ${
              tab === 'today' ? 'text-[#D95D39]' : 'text-stone-500'
            }`}
          >
            <Sparkles className="w-5 h-5" />
            Today&apos;s Looks
          </button>

          <button
            onClick={() => globalUploadRef.current?.click()}
            disabled={isTagging}
            className="mx-auto flex items-center gap-1.5 rounded-full bg-[#D95D39] hover:bg-[#c54f2d] active:scale-95 disabled:opacity-60 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            {isTagging ? 'Saving...' : 'Upload'}
          </button>

          <button
            onClick={() => setTab('closet')}
            className={`flex flex-col items-center gap-0.5 py-1.5 rounded-2xl text-xs font-semibold transition ${
              tab === 'closet' ? 'text-[#D95D39]' : 'text-stone-500'
            }`}
          >
            <Shirt className="w-5 h-5" />
            My Closet ({garments.length})
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
