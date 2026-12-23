// Share links for tracklist posters: /p/<albumId> (routed here by vercel.json).
//
// The app is a single-page React build, so every URL serves the same
// index.html and link previews (X, iMessage, Discord, Slack...) all look
// identical. This function answers /p/<albumId> with a tiny HTML page whose
// Open Graph / Twitter tags describe that album (title, artists, cover art),
// then sends people on to /tracklist-poster?album=<albumId>, which opens the
// poster. Crawlers don't run JS or follow meta refresh, so they keep the tags.
//
// The preview image is a 1200x630 render of the poster itself (api/og.js).
// If that render fails, api/og.js redirects to the album's Spotify cover.

const { getAppToken } = require("./spotify-token");

const ALBUM_ID_RE = /^[A-Za-z0-9]{22}$/;
const SITE_NAME = "Music Posters";

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function origin(req) {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "music-posters.vercel.app";
  const proto = req.headers["x-forwarded-proto"] || "https";
  return `${proto}://${host}`;
}

async function fetchAlbum(albumId) {
  const { access_token: token } = await getAppToken();
  const response = await fetch(`https://api.spotify.com/v1/albums/${albumId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) {
    throw new Error(`Spotify album lookup failed: ${response.status}`);
  }
  return response.json();
}

function renderPage({ title, description, image, pageUrl, target }) {
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const u = escapeHtml(pageUrl);
  const go = escapeHtml(target);
  const imageTags = image
    ? `
    <meta property="og:image" content="${escapeHtml(image.url)}" />
    <meta property="og:image:type" content="${escapeHtml(image.type || "image/jpeg")}" />
    <meta property="og:image:width" content="${image.width || 640}" />
    <meta property="og:image:height" content="${image.height || 640}" />
    <meta property="og:image:alt" content="${t}" />
    <meta name="twitter:image" content="${escapeHtml(image.url)}" />`
    : "";
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${t}</title>
    <meta name="description" content="${d}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:title" content="${t}" />
    <meta property="og:description" content="${d}" />
    <meta property="og:url" content="${u}" />
    <meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}" />
    <meta name="twitter:title" content="${t}" />
    <meta name="twitter:description" content="${d}" />${imageTags}
    <meta http-equiv="refresh" content="0; url=${go}" />
  </head>
  <body>
    <p><a href="${go}">Open the poster</a></p>
    <script>location.replace(${JSON.stringify(target).replace(/</g, "\\u003c")});</script>
  </body>
</html>`;
}

async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    return res.end("Method not allowed");
  }

  const base = origin(req);
  const albumId = String((req.query && req.query.album) || "");
  res.setHeader("Content-Type", "text/html; charset=utf-8");

  if (!ALBUM_ID_RE.test(albumId)) {
    res.statusCode = 404;
    return res.end(
      renderPage({
        title: `Tracklist poster · ${SITE_NAME}`,
        description: "Turn any album into a tracklist poster. No login needed.",
        image: null,
        pageUrl: `${base}/tracklist-poster`,
        target: "/tracklist-poster",
      }),
    );
  }

  const target = `/tracklist-poster?album=${albumId}`;
  const pageUrl = `${base}/p/${albumId}`;

  try {
    const album = await fetchAlbum(albumId);
    const artists = (album.artists || []).map((a) => a.name).join(", ");
    const year = (album.release_date || "").slice(0, 4);
    const trackCount = album.total_tracks || (album.tracks && album.tracks.total);
    const details = [year, trackCount ? `${trackCount} tracks` : null].filter(Boolean).join(" · ");
    const image = (album.images || []).length
      ? { url: `${base}/api/og?album=${albumId}`, width: 1200, height: 630, type: "image/png" }
      : null;

    // Album metadata changes rarely; let the CDN keep the page for a day.
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    res.statusCode = 200;
    return res.end(
      renderPage({
        title: `${album.name}${artists ? ` by ${artists}` : ""} · tracklist poster`,
        description: `A tracklist poster for ${album.name}${details ? ` (${details})` : ""}. Make your own, no login needed.`,
        image,
        pageUrl,
        target,
      }),
    );
  } catch (error) {
    // Still send people to the poster; only the preview is generic.
    console.error("share:", error.message);
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 200;
    return res.end(
      renderPage({
        title: `Tracklist poster · ${SITE_NAME}`,
        description: "Turn any album into a tracklist poster. No login needed.",
        image: null,
        pageUrl,
        target,
      }),
    );
  }
}

module.exports = handler;
module.exports.escapeHtml = escapeHtml;
module.exports.renderPage = renderPage;
