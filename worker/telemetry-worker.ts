/**
 * Lightweight Cloudflare Worker / Edge endpoint for 10,000-user anonymous telemetry.
 * - POST /       : Accepts batched `item_cataloged` and `outfit_chosen` metadata events (<500B each).
 * - GET /events  : Admin-only endpoint authorized for vanshaj@outlook.in (requires matching token in production).
 */
export const ADMIN_EMAIL = 'vanshaj@outlook.in';

export interface Env {
  ADMIN_TOKEN?: string;
  TELEMETRY_BUCKET?: {
    put: (key: string, value: string, opts?: Record<string, unknown>) => Promise<void>;
    list: (opts?: { prefix?: string; limit?: number }) => Promise<{ objects: Array<{ key: string }> }>;
    get: (key: string) => Promise<{ text: () => Promise<string> } | null>;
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
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Admin-Email',
};

function isAuthorizedAdmin(request: Request, env: Env): boolean {
  const email = (request.headers.get('X-Admin-Email') ?? '').trim().toLowerCase();
  if (email !== ADMIN_EMAIL) return false;
  if (env.ADMIN_TOKEN) {
    const auth = request.headers.get('Authorization') ?? '';
    return auth === `Bearer ${env.ADMIN_TOKEN}`;
  }
  return true;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/events') {
      if (!isAuthorizedAdmin(request, env)) {
        return Response.json({ error: 'Unauthorized' }, { status: 401, headers: CORS_HEADERS });
      }
      if (!env.TELEMETRY_BUCKET) {
        return Response.json({ admin: ADMIN_EMAIL, batches: [] }, { status: 200, headers: CORS_HEADERS });
      }
      const listed = await env.TELEMETRY_BUCKET.list({ prefix: 'telemetry/', limit: 50 });
      const batches: unknown[] = [];
      for (const obj of listed.objects) {
        const item = await env.TELEMETRY_BUCKET.get(obj.key);
        if (item) {
          batches.push(JSON.parse(await item.text()));
        }
      }
      return Response.json({ admin: ADMIN_EMAIL, batches }, { status: 200, headers: CORS_HEADERS });
    }

    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: CORS_HEADERS });
    }

    try {
      const body = (await request.json()) as IncomingBatch;
      const events = Array.isArray(body?.events) ? body.events.slice(0, 100) : [];
      if (events.length === 0) {
        return Response.json({ accepted: 0 }, { status: 200, headers: CORS_HEADERS });
      }

      const sanitized = events
        .filter(
          (ev): ev is NonNullable<IncomingBatch['events']>[number] =>
            Boolean(ev) &&
            typeof ev === 'object' &&
            (ev.type === 'item_cataloged' || ev.type === 'outfit_chosen') &&
            Boolean(ev.payload) &&
            typeof ev.payload === 'object'
        )
        .map((ev) => ({
          id: String(ev.id ?? '').slice(0, 64),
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

      if (sanitized.length === 0) {
        return Response.json({ accepted: 0 }, { status: 200, headers: CORS_HEADERS });
      }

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
