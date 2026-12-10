const PICKER_SCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

interface TokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    prompt?: string;
    callback: (resp: TokenResponse) => void;
  }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } };
  }
}

let gsiLoadPromise: Promise<void> | null = null;
let cachedAccessToken: string | null = null;

function loadGsiScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In'));
    document.head.appendChild(script);
  });
  return gsiLoadPromise;
}

export function isGooglePhotosConfigured(): boolean {
  return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_ID.trim().length > 0);
}

/**
 * Request Google Photos Picker OAuth permission once (or reuse token silently).
 */
export async function authorizeGooglePhotos(interactive = true): Promise<string> {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error('VITE_GOOGLE_CLIENT_ID is not configured yet.');
  }
  if (cachedAccessToken) return cachedAccessToken;

  await loadGsiScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw new Error('Google OAuth client unavailable');

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: PICKER_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error ?? 'Google Photos permission was not granted'));
          return;
        }
        cachedAccessToken = resp.access_token;
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: interactive ? 'consent' : '' });
  });
}

/**
 * Launch Google Photos Picker session so the user can batch-select clothing photos
 * and download them straight into the on-device wardrobe tagger.
 */
export async function pickClothesFromGooglePhotos(
  onStatus?: (msg: string) => void
): Promise<File[]> {
  const token = await authorizeGooglePhotos(true);
  onStatus?.('Opening Google Photos Picker...');

  const sessionRes = await fetch('https://photospicker.googleapis.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  if (!sessionRes.ok) {
    throw new Error(`Google Photos Picker error (${sessionRes.status})`);
  }

  const session = (await sessionRes.json()) as {
    id: string;
    pickerUri: string;
  };

  const popup = window.open(session.pickerUri, 'fitflash-google-photos', 'width=480,height=720');
  onStatus?.('Select your clothing photos in Google Photos...');

  // Poll picker session until the user confirms selection (up to 3 minutes)
  let ready = false;
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const pollRes = await fetch(
      `https://photospicker.googleapis.com/v1/sessions/${encodeURIComponent(session.id)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (pollRes.ok) {
      const state = (await pollRes.json()) as { mediaItemsSet?: boolean };
      if (state.mediaItemsSet) {
        ready = true;
        break;
      }
    }
    if (popup && popup.closed && i > 2) break;
  }

  if (popup && !popup.closed) popup.close();
  if (!ready) {
    throw new Error('No photos selected in Google Photos.');
  }

  onStatus?.('Importing selected clothes...');
  const itemsRes = await fetch(
    `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${encodeURIComponent(session.id)}&pageSize=50`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!itemsRes.ok) {
    throw new Error(`Failed to fetch selected items (${itemsRes.status})`);
  }

  const data = (await itemsRes.json()) as {
    mediaItems?: Array<{
      id: string;
      mediaFile?: { baseUrl?: string; filename?: string; mimeType?: string };
    }>;
  };

  const files: File[] = [];
  for (const item of data.mediaItems ?? []) {
    const baseUrl = item.mediaFile?.baseUrl;
    if (!baseUrl) continue;
    const imgRes = await fetch(`${baseUrl}=w512-h512`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!imgRes.ok) continue;
    const blob = await imgRes.blob();
    const filename = item.mediaFile?.filename ?? `photo-${item.id}.jpg`;
    files.push(new File([blob], filename, { type: blob.type || 'image/jpeg' }));
  }

  return files;
}
