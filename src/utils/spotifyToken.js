import { API_ENDPOINTS } from "../config/api";

const APP_TOKEN_KEY = "spotify_app_token";

// Token for catalog calls (search, albums). Prefers the logged-in user's
// token; otherwise fetches an app token from our API so the no-login tools
// work for everyone, including accounts Spotify's dev-mode allowlist blocks.
export async function getCatalogToken({ forceApp = false } = {}) {
  const userToken = window.localStorage.getItem("token");
  if (userToken && !forceApp) {
    return { token: userToken, isUser: true };
  }

  try {
    const cached = JSON.parse(window.sessionStorage.getItem(APP_TOKEN_KEY) || "null");
    if (cached && cached.expiresAt - Date.now() > 60 * 1000) {
      return { token: cached.token, isUser: false };
    }
  } catch (_) {
    // ignore unreadable cache
  }

  const response = await fetch(API_ENDPOINTS.SPOTIFY_TOKEN);
  if (!response.ok) {
    throw new Error(`Could not get a Spotify token (${response.status})`);
  }
  const data = await response.json();
  try {
    window.sessionStorage.setItem(
      APP_TOKEN_KEY,
      JSON.stringify({ token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 }),
    );
  } catch (_) {
    // storage unavailable; we just refetch next time
  }
  return { token: data.access_token, isUser: false };
}

// GET a Spotify catalog URL. If a user token is stale (401) or blocked by the
// dev-mode allowlist (403), drop it and
// retry once with the app token instead of bouncing the visitor to login.
export async function spotifyCatalogFetch(url) {
  let { token, isUser } = await getCatalogToken();
  let response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });

  if (response.status === 401 || (isUser && response.status === 403)) {
    if (isUser) {
      window.localStorage.removeItem("token");
    } else {
      window.sessionStorage.removeItem(APP_TOKEN_KEY);
    }
    ({ token } = await getCatalogToken({ forceApp: true }));
    response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  }

  if (!response.ok) {
    throw new Error(`Spotify API error: ${response.status}`);
  }
  return response.json();
}
