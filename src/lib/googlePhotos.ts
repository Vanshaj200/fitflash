const PICKER_SCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
const TOKEN_STORAGE_KEY = 'fitflash_gp_token';
const TOKEN_EXP_STORAGE_KEY = 'fitflash_gp_token_exp';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    prompt?: string;
    callback: (resp: TokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleAccountsOAuth2 } };
  }
}

let gsiLoadPromise: Promise<void> | null = null;

function loadGsiScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;

  gsiLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')), {
        once: true,
      });
      setTimeout(() => {
        if (window.google?.accounts?.oauth2) resolve();
      }, 400);
      return;
    }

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

async function readGoogleApiError(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    if (json?.error?.message) return json.error.message;
  } catch {
    // ignore non-JSON body
  }
  return fallback;
}
export function isGooglePhotosConfigured(): boolean {
  return GOOGLE_CLIENT_ID.length > 0;
}

export function getSavedGooglePhotosToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = sessionStorage.getItem(TOKEN_STORAGE_KEY);
  const exp = Number(sessionStorage.getItem(TOKEN_EXP_STORAGE_KEY) ?? '0');
  if (token && exp > Date.now() + 30_000) {
    return token;
  }
  return null;
}

/**
 * Request Google Photos access via Google Identity Services (`initTokenClient`),
 * which validates against Authorized JavaScript Origins and avoids redirect_uri_mismatch.
 */
export async function requestGooglePhotosToken(): Promise<string> {
  const existing = getSavedGooglePhotosToken();
  if (existing) return existing;

  if (!GOOGLE_CLIENT_ID) {
    throw new Error('Google Photos sync is not activated yet.');
  }

  if (!window.google?.accounts?.oauth2) {
    await loadGsiScript();
  }
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Sign-In could not initialize. Please disable popup blockers and retry.');
  }

  return new Promise((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: PICKER_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error ?? 'Google Photos permission was canceled.'));
          return;
        }
        const expiresIn = Number(resp.expires_in ?? 3600);
        sessionStorage.setItem(TOKEN_STORAGE_KEY, resp.access_token);
        sessionStorage.setItem(TOKEN_EXP_STORAGE_KEY, String(Date.now() + expiresIn * 1000));
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message ?? 'Google sign-in popup was closed or blocked.'));
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
}

export interface PickerCallbacks {
  onStatus?: (msg: string) => void;
  onDownloadProgress?: (done: number, total: number) => void;
  onPickerUri?: (pickerUri: string, popupBlocked: boolean) => void;
  signal?: AbortSignal;
}

/**
 * Authorize (if needed) and open Google Photos Picker so the user can select clothes
 * for background face-filtered import.
 */
export async function pickClothesFromGooglePhotos(
  callbacks: PickerCallbacks = {}
): Promise<File[]> {
  const { onStatus } = callbacks;
  onStatus?.('Connecting to your Google account...');
  const token = await requestGooglePhotosToken();
  if (callbacks.signal?.aborted) {
    throw new Error('Google Photos sync canceled.');
  }
  onStatus?.('Opening Google Photos...');

  const sessionRes = await fetch('https://photospicker.googleapis.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
    signal: callbacks.signal,
  });

  if (sessionRes.status === 401) {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    const freshToken = await requestGooglePhotosToken();
    return fetchWithSession(freshToken, callbacks);
  }

  if (!sessionRes.ok) {
    throw new Error(await readGoogleApiError(sessionRes, `Could not open Google Photos (${sessionRes.status}).`));
  }

  const session = (await sessionRes.json()) as {
    id: string;
    pickerUri: string;
  };
  return pollAndDownloadPicker(session, token, callbacks);
}

async function fetchWithSession(token: string, callbacks: PickerCallbacks): Promise<File[]> {
  const sessionRes = await fetch('https://photospicker.googleapis.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
    signal: callbacks.signal,
  });
  if (!sessionRes.ok) {
    throw new Error(await readGoogleApiError(sessionRes, `Could not open Google Photos (${sessionRes.status}).`));
  }
  const session = (await sessionRes.json()) as { id: string; pickerUri: string };
  return pollAndDownloadPicker(session, token, callbacks);
}

async function pollAndDownloadPicker(
  session: { id: string; pickerUri: string },
  token: string,
  callbacks: PickerCallbacks
): Promise<File[]> {
  const { onStatus, onDownloadProgress, onPickerUri, signal } = callbacks;
  const popup = window.open(session.pickerUri, 'fitflash-google-photos', 'width=480,height=720');
  const popupBlocked = !popup || popup.closed || typeof popup.closed === 'undefined';

  onPickerUri?.(session.pickerUri, popupBlocked);
  onStatus?.(
    popupBlocked
      ? 'Popup blocked — tap "Open Google Photos" below to pick your clothes.'
      : 'Select your clothing photos in Google Photos...'
  );

  let ready = false;
  for (let i = 0; i < 90; i++) {
    if (signal?.aborted) {
      if (popup && !popup.closed) popup.close();
      throw new Error('Google Photos sync canceled.');
    }

    await new Promise((r) => setTimeout(r, 2000));
    if (signal?.aborted) {
      if (popup && !popup.closed) popup.close();
      throw new Error('Google Photos sync canceled.');
    }

    const pollRes = await fetch(
      `https://photospicker.googleapis.com/v1/sessions/${encodeURIComponent(session.id)}`,
      { headers: { Authorization: `Bearer ${token}` }, signal }
    );
    if (pollRes.ok) {
      const state = (await pollRes.json()) as { mediaItemsSet?: boolean };
      if (state.mediaItemsSet) {
        ready = true;
        break;
      }
    }
    if (popup && !popupBlocked && popup.closed && i > 2) break;
  }

  onPickerUri?.('', false);
  if (popup && !popup.closed) popup.close();
  if (!ready) {
    throw new Error('No photos selected in Google Photos.');
  }

  onStatus?.('Importing selected clothes...');
  const itemsRes = await fetch(
    `https://photospicker.googleapis.com/v1/mediaItems?sessionId=${encodeURIComponent(session.id)}&pageSize=50`,
    { headers: { Authorization: `Bearer ${token}` }, signal }
  );
  if (!itemsRes.ok) {
    throw new Error(`Failed to fetch selected photos (${itemsRes.status}).`);
  }

  const data = (await itemsRes.json()) as {
    mediaItems?: Array<{
      id: string;
      mediaFile?: { baseUrl?: string; filename?: string; mimeType?: string };
    }>;
  };

  const mediaItems = data.mediaItems ?? [];
  const files: File[] = [];
  for (let i = 0; i < mediaItems.length; i++) {
    if (signal?.aborted) {
      throw new Error('Google Photos sync canceled.');
    }
    const item = mediaItems[i];
    const baseUrl = item.mediaFile?.baseUrl;
    if (!baseUrl) {
      onDownloadProgress?.(i + 1, mediaItems.length);
      continue;
    }
    const imgRes = await fetch(`${baseUrl}=w512-h512`, {
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
    if (imgRes.ok) {
      const blob = await imgRes.blob();
      const filename = item.mediaFile?.filename ?? `photo-${item.id}.jpg`;
      files.push(new File([blob], filename, { type: blob.type || 'image/jpeg' }));
    }
    onDownloadProgress?.(i + 1, mediaItems.length);
  }

  return files;
}
