# FitFlash — Daily Outfit Helper (Mobile AI Wardrobe PWA)

**Live App:** [https://fitflash.vercel.app/](https://fitflash.vercel.app/)

FitFlash is a local-first, installable smartphone Progressive Web App (PWA) that catalogs your clothes on-device and recommends **strictly the Top 3 outfits** in milliseconds based on live weather, occasion, and personal vibe.

---

## The Problem

1. **Daily Wardrobe Decision Fatigue:** Standing in front of a closet with shirts, trousers, jackets, and shoes wastes time every morning—simple photo galleries do not know which tops, bottoms, and outerwear work together for today's temperature or occasion.
2. **Cloud-Heavy Wardrobe Apps Are Slow & Intrusive:** Many outfit apps require uploading personal photos to remote servers, add noticeable network wait times, or break offline on mobile browsers.
3. **Cold/Rain Layering & Feed Overload:** Simple shirt-and-pant randomizers ignore multi-layer needs (`winter` coats, `rainy` waterproof shells, `Men's` / `Women's` / `Everyone` profiles) or overwhelm users with dozens of weak combinations instead of a few decisive picks.
4. **Trend Visibility Without Surveillance:** Apparel teams want aggregate demographic style insights across age brackets, without collecting personal photos, names, emails, or GPS coordinates.

---

## Use Case

- **Everyday Mobile Users (Fast Personal Stylist):** Open the PWA on a phone, tap **Allow & Save to Phone** once, add clothes via Camera, Gallery, or optional Google Photos Picker sync, and ask *"Today's Looks"* to receive **at most 3 complete outfits** (`<10 ms` local scoring) tailored to live weather and your schedule.
- **Seasonal & Multi-Layer Dressing:** Automatically adjusts between warm-weather `Top + Bottom` / `One-Piece` looks and `Winter` / `Rainy` layering (`Top + Sweater/Jacket + Bottom + Shoes`).
- **Privacy-First Apparel Trend Research (10,000-User Scale):** Queues strictly anonymous, non-PII garment and outfit telemetry (`age_bracket`, `style_profile`, `material`, `color_family`, `occasion`, `weather_bucket`) locally in IndexedDB and exports aggregated generational insights in an email-gated Admin Dashboard (`CSV` / `JSON`).

---

## Architecture Highlights

- **PWA Shell (`vite-plugin-pwa`):** Offline-ready Workbox precaching, standalone install manifest, warm non-technical mobile UI (`#FAF8F5` surface, `#D95D39` accents, thumb-friendly bottom navigation).
- **On-Device Color & Vision Worker:**
  - `<5 ms` Canvas pixel sampling (`src/lib/color.ts`) with per-corner background rejection, center garment weighting, and WebP thumbnail compression (~320 px max dimension).
  - Quantized `Xenova/clip-vit-base-patch32` (`dtype: 'q8'`, `device: 'wasm'`) inside a Web Worker (`src/workers/tagger.worker.ts`) with instant local fallback and background auto-upgrade (`reclassifyGarmentWithAI`).
- **Deterministic Top-3 Outfit Engine (`src/lib/recommender.ts`):** Ranks valid combinations across season fit, occasion, vibe, color harmony, wear rotation (`Wear This`), and optional pinned anchor garment.
- **Silent Weather Sync (`src/lib/weather.ts`):** Open-Meteo background sync with a 20-minute stale-while-revalidate IndexedDB cache (plus quick corner weather icon to preview `winter`, `summer`, `rainy`, or `spring`).
- **Optional Google Photos Sync (`src/lib/googlePhotos.ts`, `src/lib/faceFilter.ts`):** Google Identity Services OAuth + **Google Photos Picker API** (`photospicker.mediaitems.readonly`), optional local reference selfie matching + `<5 ms` below-face outfit cropping, popup-blocker fallback link, Cancel Sync, and live `0%`–`100%` progress ring/bar.
- **Admin Dashboard (`src/components/AdminDashboardModal.tsx`, `worker/telemetry-worker.ts`):** Restricted to `vanshaj@outlook.in` with PII stripping and `CSV` / `JSON` export.

---

## Steps to Install

### Prerequisites
- [Node.js](https://nodejs.org/) 18+ and `npm`

### 1. Clone & Install Dependencies
```bash
git clone https://github.com/Vanshaj200/fitflash.git
cd fitflash
npm install
```

### 2. *(Optional)* Configure `.env.local`
Skip this step if you only want local photo uploads, sample wardrobe, and offline outfit recommendations. To enable optional Google Photos Picker sync or remote telemetry collection:
```bash
cp .env.example .env.local
```
Set inside `.env.local` (never commit `.env.local` or any Client Secret):
- `VITE_GOOGLE_CLIENT_ID` — Web Application OAuth Client ID from Google Cloud Console with the **Google Photos Picker API** enabled and your app origin (e.g. `http://localhost:4173` / `http://localhost:5173`) added under **Authorized JavaScript origins**.
- `VITE_TELEMETRY_URL` — Deployed Cloudflare Worker URL from `worker/telemetry-worker.ts`.

### 3. Run Locally
- **Development mode:**
  ```bash
  npm run dev
  ```
- **Run tests & production PWA build:**
  ```bash
  npm test
  npm run build
  npm run preview -- --port 4173 --host
  ```

### 4. Install as a Phone App (Mobile PWA)
1. Open **[https://fitflash.vercel.app/](https://fitflash.vercel.app/)** (or your local `--host` URL during testing) on your phone browser.
2. **Android (Chrome):** Tap **Allow & Save to Phone** in Quick Setup and accept the install prompt (or use Chrome menu → **Add to Home screen**).
3. **iPhone (Safari):** Tap **Share → Add to Home Screen**.

---

## Steps to Use

1. **One-Tap Quick Setup:**
   - Tap **Allow & Save to Phone** so local closet storage persists and the on-device CLIP AI model caches cleanly (the top bar switches to **AI Ready** when ready).
   - Select **Who are these clothes for?** (`Men's`, `Women's`, or `Everyone`) and your **age group**, and choose whether to share anonymous style trends.
2. **Add Clothes to Your Closet:**
   - Tap **+ Add Clothes** in the header, **+ Upload** in the bottom bar, or open **My Closet** and pick **Camera**, **Gallery**, or **+ Samples**.
   - *(Optional)* Tap **Photos** in the header to connect Google Photos, optionally upload a quick selfie so background sync keeps matching personal photos and crops below the face, and watch the live `0%`–`100%` progress ring/bar.
3. **Review or Adjust Tags (`My Closet`):**
   - Filter items by season (`all`, `summer`, `winter`, `spring`, `rainy`) or garment category (`All Items`, `Tops`, `Bottoms`, `Jackets`, `Shoes`).
   - Tap the edit button on any card to adjust its name, layer (`Top / Shirt`, `Sweater / Hoodie`, `Jacket / Coat`, `Pants / Skirt`, `Dress / One-Piece`, `Shoes`), fabric, color, or seasons.
4. **Pick From Your Top 3 Outfits (`Today's Looks`):**
   - Choose your occasion (**Everyday**, **Work / School**, **Going Out**, **Party**, **Formal**, **Workout**) and feel (**Surprise Me**, **Comfy**, **Neat & Sharp**, **Warm & Cozy**, **Colorful**).
   - Optionally type a preference (for example, `white shirt` or `warm jacket`) or tap an item chip to build around a specific garment.
   - Tap **Wear This** on any of the Top 3 recommendations to log it for rotation so tomorrow prioritizes fresh pieces.
   - Tap the subtle corner weather icon anytime to switch seasons (`winter`, `summer`, `rainy`, `spring`) and preview multi-layer jacket pairings.
5. **View Generational Trends *(Admin Only)*:**
   - Tap **Admin Dashboard** in the footer (or open `/?admin=1`) and unlock with the authorized admin email (`vanshaj@outlook.in`) to view Trends, Event Logs, and export `CSV`/`JSON`.

---

## Docs & Source Layout
- Architecture & Plan: [`instructions-and-plan.md`](./instructions-and-plan.md)
- Development & Decision Log: [`chats.md`](./chats.md)
- Core Modules: `src/workers/tagger.worker.ts`, `src/lib/tagger.ts`, `src/lib/color.ts`, `src/lib/recommender.ts`, `src/lib/weather.ts`, `src/lib/googlePhotos.ts`, `src/lib/faceFilter.ts`, `src/lib/telemetry.ts`, `worker/telemetry-worker.ts`
