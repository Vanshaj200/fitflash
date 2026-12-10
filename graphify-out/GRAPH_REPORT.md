# Graph Report - wardrobe-app  (2026-12-10)

## Corpus Check
- Corpus is ~16,553 words - fits in a single context window. You may not need a graph.

## Summary
- 213 nodes · 520 edges · 10 communities (9 shown, 1 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 11 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Top-3 Stylist & Outfit Engine
- Vite PWA Build Config
- App Shell & Google Photos Sync
- IndexedDB Store & Telemetry Queue
- On-Device Vision & Color Tagging
- TypeScript Compiler Settings
- Weather Sync & Sample Wardrobe
- Admin Telemetry & Edge Worker
- On-Device Face Filter

## God Nodes (most connected - your core abstractions)
1. `App()` - 33 edges
2. `compilerOptions` - 16 edges
3. `Garment` - 13 edges
4. `recommendTop3Outfits()` - 12 edges
5. `processAndTagPhoto()` - 12 edges
6. `getWeatherFast()` - 11 edges
7. `Season` - 10 edges
8. `Occasion` - 10 edges
9. `StyleProfile` - 9 edges
10. `WeatherSnapshot` - 9 edges

## Surprising Connections (you probably didn't know these)
- `Strict Top-3 Two-Tap Stylist Flow` --rationale_for--> `recommendTop3Outfits()`  [EXTRACTED]
  instructions-and-plan.md → src/lib/recommender.ts
- `FitFlash Terracotta Hanger App Icon` --conceptually_related_to--> `Warm Daylight UI & Subtle Corner Weather`  [INFERRED]
  public/icon.svg → chats.md
- `FitFlash Mobile AI Wardrobe PWA` --references--> `App()`  [EXTRACTED]
  README.md → src/App.tsx
- `App()` --references--> `FitFlash Terracotta Hanger App Icon`  [EXTRACTED]
  src/App.tsx → public/icon.svg
- `FitFlash Mobile AI Wardrobe PWA` --references--> `ADMIN_EMAIL`  [EXTRACTED]
  README.md → src/components/AdminDashboardModal.tsx

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **On-Device Garment Tagging Pipeline** — src_lib_tagger_processandtagphoto, src_lib_color_extractdominantcolorfromimagedata, src_lib_tagger_ondevicetaggerservice, src_workers_tagger_worker_ensureclassifier, src_lib_tagger_heuristicfromfileandshape [EXTRACTED 1.00]
- **Zero-Latency Generational Telemetry Pipeline** — src_lib_telemetry_trackgarmentcataloged, src_lib_telemetry_trackoutfitchosen, src_lib_db_enqueuetelemetryevent, src_lib_telemetry_flushtelemetryifconfigured, worker_telemetry_worker_fetch, src_components_admindashboardmodal_admindashboardmodal [EXTRACTED 1.00]
- **Google Photos OAuth & Face-Filtered Background Sync** — src_lib_googlephotos_redirecttogooglephotosauth, src_lib_googlephotos_consumegoogleoauthredirectcallback, src_lib_googlephotos_pickclothesfromgooglephotos, src_lib_facefilter_matchesuserfaceorfallback, src_components_googlephotosmodal_googlephotosmodal [EXTRACTED 1.00]

## Communities (10 total, 1 thin omitted)

### Community 0 - "Top-3 Stylist & Outfit Engine"
Cohesion: 0.13
Nodes (30): Gender & Weather-Aware Multi-Layer Outfit Engine, LAYERS, MATERIALS, Props, SEASONS, LAYER_LABELS, OCCASIONS, Props (+22 more)

### Community 1 - "Vite PWA Build Config"
Cohesion: 0.07
Nodes (36): Mobile Viewport & Apple PWA Shell, dependencies, @huggingface/transformers@^3.4.0, lucide-react@^0.475.0, react@^19.0.0, react-dom@^19.0.0, devDependencies, @tailwindcss/vite@^4.0.9 (+28 more)

### Community 2 - "App Shell & Google Photos Sync"
Cohesion: 0.15
Nodes (19): react, App(), BeforeInstallPromptEvent, compressSelfieToDataUrl(), Tab, AllowOnDeviceBanner(), ClosetView(), GooglePhotosIcon() (+11 more)

### Community 3 - "IndexedDB Store & Telemetry Queue"
Cohesion: 0.15
Nodes (24): AGE_BRACKETS, PROFILES, Props, clearAllGarments(), createDefaultPreferences(), deleteGarment(), enqueueTelemetryEvent(), getAllTelemetryEvents() (+16 more)

### Community 4 - "On-Device Vision & Color Tagging"
Cohesion: 0.15
Nodes (12): FitFlash Mobile AI Wardrobe PWA, classifyRgb(), COLOR_PALETTE, ColorRef, extractDominantColorFromImageData(), NEUTRAL_FAMILIES, scoreColorHarmony(), capitalize() (+4 more)

### Community 5 - "TypeScript Compiler Settings"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleDetection, moduleResolution (+9 more)

### Community 6 - "Weather Sync & Sample Wardrobe"
Cohesion: 0.25
Nodes (11): getCachedWeather(), buildSampleWardrobe(), makeGarmentSvg(), createFallbackWeather(), deriveSeasonFromWeather(), fetchOpenMeteoWeather(), geocodeCity(), getBrowserCoords() (+3 more)

### Community 7 - "Admin Telemetry & Edge Worker"
Cohesion: 0.20
Nodes (11): ADMIN_EMAIL, AdminDashboardModal(), Props, summarizeTelemetryByGeneration(), TelemetryEvent, ADMIN_EMAIL, CORS_HEADERS, Env (+3 more)

### Community 8 - "On-Device Face Filter"
Cohesion: 0.31
Nodes (9): cosineSimilarity(), DetectedFace, extractFaceSignature(), FaceSignature, isNativeFaceDetectorSupported(), matchesUserFaceOrFallback(), NativeFaceDetector, samplePatchVector() (+1 more)

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `lucide-react` connect `Vite PWA Build Config` to `Top-3 Stylist & Outfit Engine`, `App Shell & Google Photos Sync`, `IndexedDB Store & Telemetry Queue`, `Admin Telemetry & Edge Worker`?**
  _High betweenness centrality (0.082) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `processAndTagPhoto()` (e.g. with `compressSelfieToDataUrl()` and `buildSampleWardrobe()`) actually correct?**
  _`processAndTagPhoto()` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Should `Top-3 Stylist & Outfit Engine` be split into smaller, more focused modules?**
  _Cohesion score 0.1337126600284495 - nodes in this community are weakly interconnected._
- **Why does `react` connect `App Shell & Google Photos Sync` to `Top-3 Stylist & Outfit Engine`, `Vite PWA Build Config`, `Admin Telemetry & Edge Worker`?**
  _High betweenness centrality (0.073) - this node is a cross-community bridge._
- **Should `Vite PWA Build Config` be split into smaller, more focused modules?**
  _Cohesion score 0.07396870554765292 - nodes in this community are weakly interconnected._
- **Why does `App()` connect `App Shell & Google Photos Sync` to `Vite PWA Build Config`, `IndexedDB Store & Telemetry Queue`, `On-Device Vision & Color Tagging`, `Weather Sync & Sample Wardrobe`, `Admin Telemetry & Edge Worker`, `On-Device Face Filter`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Should `App Shell & Google Photos Sync` be split into smaller, more focused modules?**
  _Cohesion score 0.14942528735632185 - nodes in this community are weakly interconnected._