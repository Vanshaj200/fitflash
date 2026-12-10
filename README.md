# FitFlash — Instant Mobile AI Wardrobe PWA

A local-first, installable smartphone Progressive Web App (PWA) that catalogs your clothes on-device and recommends **strictly the Top 3 outfits** in milliseconds based on live weather, occasion, and style preference.

## Features
- **Instant Mobile PWA:** Precached shell via `vite-plugin-pwa`, standalone Home Screen install support, thumb-friendly bottom navigation.
- **One-Tap Allow & On-Device Vision:** Caches quantized `Xenova/mobilevit-small` in a background Web Worker (`@huggingface/transformers`) plus `<5 ms` Canvas color extraction and WebP thumbnail compression—with instant local fallback.
- **4-Season Multi-Layer Outfit Engine:** Handles menswear, womenswear, and unisex layering (`base_top`, `mid_layer`, `outerwear`, `bottom`, `one_piece`, `footwear`) across `summer`, `winter`, `spring`, and `rainy` conditions.
- **Background Weather Sync:** Stale-while-revalidate Open-Meteo integration cached in IndexedDB for 20 minutes (with optional city sync and season preview).
- **10,000-User Generational Telemetry:** Queues anonymized metadata (`age_bracket`, `style_profile`, `material`, `color_family`, `occasion`, `weather_bucket`) with zero photos or PII, paired with an edge ingestion worker (`worker/telemetry-worker.ts`) and JSON export.

## Local Development
```bash
npm install
npm run dev
```

## Test & Production Build
```bash
npm test
npm run build
```

## Optional Integrations (`.env.local`)
- **Google Photos Picker:** Enable the **Google Photos Picker API** in Google Cloud Console, create an OAuth Web Client ID, and set `VITE_GOOGLE_CLIENT_ID=<your-client-id>` in `.env.local` (uses `photospicker.mediaitems.readonly` since `photoslibrary.readonly` was deprecated by Google on March 31, 2025).
- **Telemetry Edge Endpoint:** Deploy `worker/telemetry-worker.ts` (Cloudflare Workers) and set `VITE_TELEMETRY_URL=<worker-url>` in `.env.local`. Admin reads (`GET /events`) are restricted to `vanshaj@outlook.in` (configure `ADMIN_TOKEN` / Cloudflare Access in production).

## Docs
- Architecture & Plan: `instructions-and-plan.md`
- Conversation Log: `chats.md`
