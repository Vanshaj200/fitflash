# Wardrobe AI — Instructions & Architecture Plan

## 1. Product Vision & Performance Targets
Build a **mobile-browser-friendly, installable Progressive Web App (PWA)** that acts as an instant, zero-wait personal stylist:
- **App Open / Cold Boot:** ~30–80 ms from cached PWA shell + Service Worker + IndexedDB (zero server boot wait).
- **Photo Upload & Auto-Tagging:** ~50–200 ms per photo on WebGPU phones (~150–400 ms on WASM CPU fallback) completely on-device inside a Web Worker.
- **Outfit Recommendations ("What should I wear today?"):** **2–10 ms** local deterministic scoring returning **strictly the Top 3 outfits only**.
- **Live Weather Context:** Background **Open-Meteo** sync (<10 ms server response, ~60–160 ms mobile RTT) cached for 15–30 minutes (stale-while-revalidate) so query-time weather lookup is **0 ms** (never polling every 1–3 seconds).

---

## 2. Core Functional Requirements
1. **Wardrobe Upload, Google Photos & AI Recognition:**
   - Mobile-first photo upload (camera `capture="environment"` + multi-photo gallery picker) plus **Google Photos Picker API** (`src/lib/googlePhotos.ts`, scope `photospicker.mediaitems.readonly`) so users authorize once and batch-import selected outfits without uploading their entire library manually.
   - Client-side Canvas downscaling to lightweight WebP thumbnails (~40–80 KB) before storage.
   - Automatic naming and tagging:
     - **Name** (e.g., *"Navy Cotton Oxford Shirt"*, *"Charcoal Wool Jacket"*)
     - **Color** (dominant + secondary hex & color family via Canvas pixel sampling in <5 ms)
     - **Material & Weight** (cotton, wool, fleece, linen, denim, waterproof/synthetic)
     - **Layer Slot** (`base_top`, `mid_layer`, `outerwear`, `bottom`, `one_piece`, `footwear`, `accessory`)
     - **Seasons** (`summer`, `winter`, `spring`, `rainy`)
     - **Formality & Style Profile** (`menswear`, `womenswear`, `unisex`; `casual`, `smart_casual`, `work`, `formal`, `active`, `party`)
   - One-tap manual tag editing so users can refine any auto-tagged garment.

2. **One-Tap "Allow" PWA + On-Device AI Caching:**
   - First-visit onboarding card with a single **Allow & Enable On-Device AI** action:
     - Downloads and caches the compact on-device vision classifier weights (`ONNX Runtime Web` / `Transformers.js`, INT8 quantized) into **OPFS / Cache Storage** once with a live progress bar.
     - On Android Chrome, triggers `beforeinstallprompt` for 1-tap Home Screen installation; on iOS Safari, guides the user through *Share → Add to Home Screen* and requests `navigator.storage.persist()`.
   - Because mobile OSes freeze closed tabs, weights stay cached on disk permanently and warm up silently in a Web Worker on app open, while deterministic <10 ms outfit scoring works immediately even before warm-up completes.
   - Heavy segmentation cutouts (`BiRefNet-ONNX`) remain optional so batch uploads stay fast.

3. **Gender & Weather-Aware Multi-Layer Outfit Engine:**
   - Handles both **menswear** and **womenswear** outfit templates (including `one_piece` dresses/jumpsuits as well as multi-layer `base_top` + `mid_layer` + `outerwear` + `bottom` + `footwear`).
   - Example winter flow: cold temperature triggers base top + jacket/outerwear + thick lower. Rainy weather prioritizes water-resistant outerwear and dark/quick-dry bottoms.

4. **"What Should I Wear Today?" Flow (Strictly Top 3):**
   - Automatically checks cached live weather (temperature, precipitation, wind, humidity) and maps it to season/layer requirements.
   - Two quick-tap inputs (zero typing required):
     1. **Occasion:** Casual, Work, Date, Party, Formal, Gym/Active.
     2. **Vibe / Preference:** Relaxed, Sharp, Cozy, Bold, or anchor around a specific item.
   - Ranks valid combinations across weather fit, occasion match, color harmony, material suitability, and recent wear rotation, displaying **only the Top 3 complete outfits** with a concise 1-line reason each.

5. **10,000-User Generational Telemetry Pipeline (Zero-Latency & Privacy-First):**
   - **Never transmit raw photos, names, emails, or exact GPS.**
   - Store a random anonymous `anon_id`, coarse **age bracket** (`0–17`/`13–17` with explicit consent guardrail, `18–24`, `25–34`, `35–44`, `45–54`, `55+`), `style_profile`, and coarse city/climate band.
   - Emit two lightweight metadata events (<500 bytes JSON):
     - `item_cataloged`: `{ anon_id, age_bracket, style_profile, category, layer_slot, material, color_family, seasons, formality }`
     - `outfit_chosen`: `{ anon_id, age_bracket, style_profile, occasion, weather_bucket, chosen_rank, items[] }`
   - Queue events locally in IndexedDB and flush asynchronously via `navigator.sendBeacon()` / `fetch(..., { keepalive: true })` (0 ms UI blocking) to an edge ingestion endpoint + analytics backend.

---

## 3. Tech Stack & Project Structure
- **Frontend PWA:** Vite + React + TypeScript + Tailwind CSS + `vite-plugin-pwa`
- **Local Storage:** IndexedDB (`idb`) + OPFS/Cache Storage for model weights & telemetry queue
- **On-Device AI:** Canvas pixel color analyzer + Web Worker ONNX Runtime Web / Transformers.js classifier (with fast local heuristic/WebGPU fallback so the app runs seamlessly on all devices even offline or before model download)
- **Weather:** Open-Meteo Forecast API (`https://api.open-meteo.com/v1/forecast`) with 15–30 min background stale-while-revalidate cache
- **Telemetry Backend & Admin Dashboard:** Lightweight ingestion handler (`worker/telemetry-worker.ts`) + `vanshaj@outlook.in`-gated Admin Dashboard (`src/components/AdminDashboardModal.tsx`) for generational trend and log analysis (completely hidden from normal users).

### Build Milestones
1. Scaffold Vite + React + TypeScript + Tailwind PWA (`manifest`, icons, Service Worker).
2. Implement IndexedDB wardrobe store, sample starter wardrobe option (for instant testing), and telemetry queue.
3. Implement Canvas image compressor, dominant color extractor, and Web Worker garment classifier (`ONNX` / fast fallback).
4. Implement Open-Meteo background weather sync + deterministic Top-3 multi-layer outfit scoring engine.
5. Build thumb-friendly mobile UI: Onboarding ("Allow & Install"), Wardrobe Upload/Grid, "What Should I Wear Today?" Top-3 Stylist, and Generational Insights / Telemetry Preview.
6. Verify build, unit tests (scoring engine, color/layer rules, weather mapping), and responsive mobile UX.
