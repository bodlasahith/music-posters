// Returns a Spotify app token (Client Credentials flow) so visitors who are
// not logged in can still search albums and load tracklists.
//
// Why: while the Spotify app is in development mode, only allowlisted
// accounts can log in. Search and album lookups don't need a user, so the
// no-login tools (Topster, tracklist poster) use this app token instead.
//
// Needs two env vars on the server (Vercel → Settings → Environment Variables):
//   SPOTIFY_CLIENT_ID      (falls back to REACT_APP_SPOTIFY_CLIENT_ID)
//   SPOTIFY_CLIENT_SECRET  (never expose this to the browser)

let cached = null; // { access_token, expiresAt }

async function getAppToken() {
  if (cached && cached.expiresAt - Date.now() > 60 * 1000) {
    return cached;
  }

  const clientId = process.env.SPOTIFY_CLIENT_ID || process.env.REACT_APP_SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    const error = new Error("SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET are not set");
    error.status = 503;
    throw error;
  }

  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic " + Buffer.from(`${clientId}:${clientSecret}`).toString("base64"),
    },
    body: new URLSearchParams({ grant_type: "client_credentials" }).toString(),
  });

  if (!response.ok) {
    const error = new Error(`Spotify token request failed: ${response.status}`);
    error.status = 502;
    throw error;
  }

  const data = await response.json();
  cached = {
    access_token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return cached;
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const token = await getAppToken();
    return res.status(200).json({
      access_token: token.access_token,
      expires_in: Math.floor((token.expiresAt - Date.now()) / 1000),
    });
  } catch (error) {
    console.error("spotify-token:", error.message);
    return res.status(error.status || 500).json({ error: "Spotify search is unavailable right now" });
  }
}

module.exports = handler;
module.exports.getAppToken = getAppToken;
