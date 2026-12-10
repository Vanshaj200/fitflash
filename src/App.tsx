import { useEffect, useRef, useState } from 'react';
import { Sparkles, Shirt, BarChart3, Zap } from 'lucide-react';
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
import { createFallbackWeather, geocodeCity, fetchOpenMeteoWeather, getWeatherFast } from './lib/weather';
import { buildSampleWardrobe } from './lib/sampleWardrobe';
import { processAndTagPhoto, taggerService, type ModelStatus } from './lib/tagger';
import { trackGarmentCataloged, trackOutfitChosen } from './lib/telemetry';
import { AllowOnDeviceBanner } from './components/AllowOnDeviceBanner';
import { StylistView } from './components/StylistView';
import { ClosetView } from './components/ClosetView';
import { InsightsView } from './components/InsightsView';

type Tab = 'today' | 'closet' | 'insights';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function App() {
  const bootStartRef = useRef(performance.now());
  const [bootMs, setBootMs] = useState(0);
  const [tab, setTab] = useState<Tab>('today');
  const [garments, setGarments] = useState<Garment[]>([]);
  const [prefs, setPrefs] = useState<UserPreferences>(createDefaultPreferences);
  const [weather, setWeather] = useState<WeatherSnapshot>(() => createFallbackWeather('spring'));
  const [modelStatus, setModelStatus] = useState<ModelStatus>({ state: 'idle', progress: 0 });
  const [events, setEvents] = useState<TelemetryEvent[]>([]);
  const [isTagging, setIsTagging] = useState(false);
  const [lastTagMs, setLastTagMs] = useState<number | null>(null);
  const [deferredInstall, setDeferredInstall] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const unsub = taggerService.subscribe(setModelStatus);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstall(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    (async () => {
      const [loadedGarments, loadedPrefs, loadedEvents] = await Promise.all([
        getAllGarments(),
        getPreferences(),
        getAllTelemetryEvents(),
      ]);

      setGarments(loadedGarments);
      setPrefs(loadedPrefs);
      setEvents(loadedEvents);
      setBootMs(Math.max(1, Math.round(performance.now() - bootStartRef.current)));

      // Silently warm up cached model in worker if previously allowed
      if (loadedPrefs.modelAllowed) {
        taggerService.initModel();
      }

      // Fast stale-while-revalidate weather lookup
      const w = await getWeatherFast(loadedPrefs.cityQuery, (fresh) => {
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
  };

  const handleRefreshWeather = async () => {
    const fresh = await getWeatherFast(prefs.cityQuery, setWeather);
    setWeather(fresh);
  };

  const handleSetCity = async (city: string) => {
    handleUpdatePrefs({ cityQuery: city });
    const geo = await geocodeCity(city);
    if (geo) {
      const fresh = await fetchOpenMeteoWeather(geo.latitude, geo.longitude, geo.label);
      setWeather(fresh);
    }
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

  const handleUploadFiles = async (files: FileList) => {
    setIsTagging(true);
    try {
      const created: Garment[] = [];
      for (const file of Array.from(files)) {
        const garment = await processAndTagPhoto(file, prefs.styleProfile);
        await saveGarment(garment);
        created.push(garment);
        trackGarmentCataloged(garment, prefs);
        if (typeof garment.tagLatencyMs === 'number') {
          setLastTagMs(garment.tagLatencyMs);
        }
      }
      setGarments((prev) => [...created.reverse(), ...prev]);
      setEvents(await getAllTelemetryEvents());
    } finally {
      setIsTagging(false);
    }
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

  return (
    <div className="min-h-screen bg-slate-950 text-slate-50 pb-24">
      {/* Compact Sticky Header */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-slate-950/85 border-b border-slate-800/80">
        <div className="max-w-xl mx-auto px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="FitFlash" className="w-7 h-7 rounded-lg" />
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white leading-none">FitFlash</h1>
              <span className="text-[10px] text-slate-400">Instant AI Wardrobe</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 border border-slate-800 px-2.5 py-1 text-[11px] font-mono text-emerald-300">
              <Zap className="w-3 h-3" />
              {bootMs} ms
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-xl mx-auto px-3.5 py-4 space-y-4">
        <AllowOnDeviceBanner
          prefs={prefs}
          modelStatus={modelStatus}
          canInstallPwa={Boolean(deferredInstall)}
          onAllowAndInstall={handleAllowAndInstall}
          onUpdatePrefs={handleUpdatePrefs}
        />

        {tab === 'today' && (
          <StylistView
            garments={garments}
            weather={weather}
            styleProfile={prefs.styleProfile}
            cityQuery={prefs.cityQuery}
            onSetCity={handleSetCity}
            onRefreshWeather={handleRefreshWeather}
            onOverrideSeason={handleOverrideSeason}
            onSelectOutfit={handleSelectOutfit}
            onGoToCloset={() => setTab('closet')}
            onLoadSample={handleLoadSample}
          />
        )}

        {tab === 'closet' && (
          <ClosetView
            garments={garments}
            styleProfile={prefs.styleProfile}
            isTagging={isTagging}
            onUploadFiles={handleUploadFiles}
            onUpdateGarment={handleUpdateGarment}
            onDeleteGarment={handleDeleteGarment}
            onLoadSample={handleLoadSample}
          />
        )}

        {tab === 'insights' && (
          <InsightsView
            bootMs={bootMs}
            lastWeatherMs={weather.fetchLatencyMs}
            lastTagMs={lastTagMs}
            events={events}
            prefs={prefs}
          />
        )}
      </main>

      {/* Thumb-Zone Bottom Navigation */}
      <nav className="fixed bottom-0 inset-x-0 z-40 bg-slate-950/95 backdrop-blur-md border-t border-slate-800 safe-bottom">
        <div className="max-w-xl mx-auto grid grid-cols-3 px-2 pt-1.5">
          <button
            onClick={() => setTab('today')}
            className={`flex flex-col items-center gap-0.5 py-1.5 rounded-xl text-xs font-medium transition ${
              tab === 'today' ? 'text-indigo-400' : 'text-slate-400'
            }`}
          >
            <Sparkles className="w-5 h-5" />
            Today
          </button>

          <button
            onClick={() => setTab('closet')}
            className={`flex flex-col items-center gap-0.5 py-1.5 rounded-xl text-xs font-medium transition ${
              tab === 'closet' ? 'text-indigo-400' : 'text-slate-400'
            }`}
          >
            <Shirt className="w-5 h-5" />
            Closet ({garments.length})
          </button>

          <button
            onClick={() => setTab('insights')}
            className={`flex flex-col items-center gap-0.5 py-1.5 rounded-xl text-xs font-medium transition ${
              tab === 'insights' ? 'text-indigo-400' : 'text-slate-400'
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            Insights
          </button>
        </div>
      </nav>
    </div>
  );
}

export default App;
