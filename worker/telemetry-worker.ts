/**
 * Lightweight Cloudflare Worker / Edge endpoint for 10,000-user anonymous telemetry.
 * Receives batched `item_cataloged` and `outfit_chosen` metadata events (<500B each)
 * with zero photos or PII, and persists to D1/R2/KV or Analytics Engine.
 */
export interface Env {
  TELEMETRY_BUCKET?: {
    put: (key: string, value: string, opts?: Record<string, unknown>) => Promise<void>;
  };
}

interface IncomingBatch {
  events?: Array<{
    id: string;
    type: 'item_cataloged' | 'outfit_chosen';
    timestamp: number;
    payload: Record<string, unknown>;
  }>;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: CORS_HEADERS });
    }

    try {
      const body = (await request.json()) as IncomingBatch;
      const events = Array.isArray(body.events) ? body.events.slice(0, 100) : [];
      if (events.length === 0) {
        return Response.json({ accepted: 0 }, { status: 200, headers: CORS_HEADERS });
      }

      // Strip any accidental PII keys defensively
      const sanitized = events.map((ev) => ({
        id: String(ev.id).slice(0, 64),
        type: ev.type,
        timestamp: Number(ev.timestamp) || Date.now(),
        payload: {
          anon_id: ev.payload.anon_id,
          age_bracket: ev.payload.age_bracket,
          style_profile: ev.payload.style_profile,
          category: ev.payload.category,
          layer_slot: ev.payload.layer_slot,
          material: ev.payload.material,
          color_family: ev.payload.color_family,
          seasons: ev.payload.seasons,
          occasion: ev.payload.occasion,
          weather_bucket: ev.payload.weather_bucket,
          temp_c: ev.payload.temp_c,
          chosen_rank: ev.payload.chosen_rank,
          items: ev.payload.items,
        },
      }));

      if (env.TELEMETRY_BUCKET) {
        const key = `telemetry/${new Date().toISOString().slice(0, 13)}/${crypto.randomUUID()}.json`;
        await env.TELEMETRY_BUCKET.put(key, JSON.stringify(sanitized));
      }

      return Response.json({ accepted: sanitized.length }, { status: 202, headers: CORS_HEADERS });
    } catch {
      return Response.json({ error: 'Invalid payload' }, { status: 400, headers: CORS_HEADERS });
    }
  },
};
