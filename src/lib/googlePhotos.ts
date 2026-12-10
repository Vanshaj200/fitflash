const PICKER_SCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
const TOKEN_STORAGE_KEY = 'fitflash_gp_token';
const TOKEN_EXP_STORAGE_KEY = 'fitflash_gp_token_exp';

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
 * Parse OAuth 2.0 redirect callback hash (`#access_token=...&state=google_photos_oauth`)
 * when Google redirects the user back after clicking Allow.
 */
export function consumeGoogleOAuthRedirectCallback(): {
  connected: boolean;
  error?: string;
} {
  if (typeof window === 'undefined' || !window.location.hash) {
    return { connected: false };
  }

  const params = new URLSearchParams(window.location.hash.slice(1));
  if (params.get('state') !== 'google_photos_oauth') {
    return { connected: false };
  }

  // Clean token fragment from address bar
  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  const err = params.get('error');
  if (err) {
    return { connected: false, error: 'Google Photos permission was canceled.' };
  }

  const token = params.get('access_token');
  const expiresIn = Number(params.get('expires_in') ?? '3600');
  if (!token) {
    return { connected: false };
  }

  sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
  sessionStorage.setItem(TOKEN_EXP_STORAGE_KEY, String(Date.now() + expiresIn * 1000));
  return { connected: true };
}

/**
 * Standard OAuth 2.0 browser redirect to Google's consent screen.
 * User picks their Google account -> clicks Allow -> redirects right back to this app.
 */
export function redirectToGooglePhotosAuth(): void {
  if (!GOOGLE_CLIENT_ID) {
    throw new Error('Google Photos sign-in is not configured on this preview yet.');
  }

  const redirectUri = `${window.location.origin}/`;
  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', GOOGLE_CLIENT_ID);
  authUrl.searchParams.set('redirect_uri', redirectUri);
  authUrl.searchParams.set('response_type', 'token');
  authUrl.searchParams.set('scope', PICKER_SCOPE);
  authUrl.searchParams.set('include_granted_scopes', 'true');
  authUrl.searchParams.set('state', 'google_photos_oauth');
  authUrl.searchParams.set('prompt', 'select_account');

  window.location.assign(authUrl.toString());
}

/**
 * Launch Google Photos Picker session using the granted OAuth access token
 * so the user can select their clothes and import them in the background.
 */
export async function pickClothesFromGooglePhotos(
  onStatus?: (msg: string) => void
): Promise<File[]> {
  const token = getSavedGooglePhotosToken();
  if (!token) {
    redirectToGooglePhotosAuth();
    return [];
  }

  onStatus?.('Opening Google Photos...');

  const sessionRes = await fetch('https://photospicker.googleapis.com/v1/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });

  if (sessionRes.status === 401) {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    redirectToGooglePhotosAuth();
    return [];
  }

  if (!sessionRes.ok) {
    throw new Error(`Could not open Google Photos (${sessionRes.status}).`);
  }

  const session = (await sessionRes.json()) as {
    id: string;
    pickerUri: string;
  };

  const popup = window.open(session.pickerUri, 'fitflash-google-photos', 'width=480,height=720');
  onStatus?.('Select your clothing photos in Google Photos...');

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
    throw new Error(`Failed to fetch selected photos (${itemsRes.status}).`);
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
