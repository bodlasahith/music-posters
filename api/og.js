// Link-preview image for share links: /api/og?album=<albumId> -> 1200x630 PNG.
//
// api/share.js points og:image / twitter:image here, so a shared /p/<albumId>
// link previews as the tracklist poster itself (cover, numbered tracklist,
// title block, double border) instead of the bare album cover. Rendered with
// @vercel/og (Satori + resvg) in the Node runtime; no browser involved.
//
// If rendering fails (Spotify down, render error) it redirects to the album
// cover when it has one, so the card still gets an image; otherwise 404.

const { getAppToken } = require("./spotify-token");

const ALBUM_ID_RE = /^[A-Za-z0-9]{22}$/;
const WIDTH = 1200;
const HEIGHT = 630;
const MAX_TRACKS = 24; // two columns of 12; the rest become "+ N more"

let ogModule = null;
async function loadOg() {
  // @vercel/og is ESM-only; this file is CommonJS.
  if (!ogModule) ogModule = await import("@vercel/og");
  return ogModule;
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

// Fetch the cover ourselves so a slow image host fails here (and falls back)
// instead of inside the renderer.
async function fetchCoverDataUrl(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`cover fetch failed: ${response.status}`);
  const type = response.headers.get("content-type") || "image/jpeg";
  const bytes = Buffer.from(await response.arrayBuffer());
  return `data:${type};base64,${bytes.toString("base64")}`;
}

function formatDuration(totalMs) {
  const totalMinutes = Math.round(totalMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours} hr ${minutes} min` : `${minutes} min`;
}

function truncate(text, max) {
  const value = String(text || "");
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

// Everything the card shows, pulled out of a Spotify album object. Pure, so
// it can be tested without the renderer.
function posterData(album) {
  const items = (album.tracks && album.tracks.items) || [];
  const totalTracks = album.total_tracks || items.length;
  const shown = items.slice(0, MAX_TRACKS).map((t) => t.name || "");
  const durationMs = items.reduce((sum, t) => sum + (t.duration_ms || 0), 0);
  const images = album.images || [];
  return {
    name: truncate(album.name, 60),
    artists: truncate((album.artists || []).map((a) => a.name).join(", "), 60),
    year: (album.release_date || "").slice(0, 4),
    duration: durationMs ? formatDuration(durationMs) : "",
    label: truncate(album.label || "", 48),
    tracks: shown,
    moreTracks: Math.max(0, totalTracks - shown.length),
    // ~300px is plenty for a 330px slot; fall back to the largest
    coverUrl: (images[1] || images[0] || {}).url || null,
  };
}

// Plain element objects (what JSX compiles to), so no build step is needed.
function h(type, style, children) {
  return { type, props: { style: { display: "flex", ...style }, children } };
}

// Proportions follow the in-app poster (.poster-content in Components.css):
// cover across the top, tiny numbered tracklist bottom-left, title block
// bottom-right, double black border.
// Satori sizes boxes as content-box: width/height exclude padding + border,
// so the poster's outer size is 320 + 2*34 + 2*6 = 400 x (478 + 80) = 558.
const POSTER = { width: 320, height: 478, padding: 34, border: 6, cover: 320 };
const LINE = 11; // px per track line (12 lines + "+ N more" fit in 148px)
const ROWS = 12; // track lines per column

function posterElement(data, coverSrc) {
  const columns = [data.tracks.slice(0, ROWS), data.tracks.slice(ROWS, ROWS * 2)].filter((c) => c.length);
  const trackColumn = (list, offset) =>
    h(
      "div",
      { flexDirection: "column", width: 92, marginRight: 6 },
      list.map((name, i) =>
        h(
          "div",
          { fontSize: 8, height: LINE, lineHeight: 1.4, color: "#191414", whiteSpace: "nowrap", overflow: "hidden" },
          truncate(`${offset + i + 1}. ${name}`, 23),
        ),
      ),
    );

  const meta = [data.duration, data.year].filter(Boolean).join(" / ");
  const titleBlock = h(
    "div",
    { flexDirection: "column", justifyContent: "flex-end", alignItems: "flex-end", flexGrow: 1, flexShrink: 1, width: 120 },
    [
      h("div", { fontSize: 14, color: "#191414", textAlign: "right", lineHeight: 1.1 }, truncate(data.name, 40)),
      h("div", { fontSize: 9, color: "#191414", marginTop: 3, textAlign: "right" }, truncate(data.artists, 40)),
      meta ? h("div", { fontSize: 7, color: "#696969", marginTop: 2 }, meta) : null,
      data.label ? h("div", { fontSize: 7, color: "#696969", textAlign: "right" }, truncate(data.label, 36)) : null,
    ].filter(Boolean),
  );

  const tracklistRows = [
    ...columns.map((c, i) => trackColumn(c, i * ROWS)),
  ];
  const tracklist = h("div", { flexDirection: "column", flexShrink: 0 }, [
    h("div", { flexDirection: "row" }, tracklistRows),
    data.moreTracks ? h("div", { fontSize: 7, color: "#696969", marginTop: 1 }, `+ ${data.moreTracks} more`) : null,
  ].filter(Boolean));

  const poster = h(
    "div",
    {
      flexDirection: "column",
      flexShrink: 0,
      width: POSTER.width,
      height: POSTER.height,
      padding: POSTER.padding,
      background: "#ffffff",
      border: `${POSTER.border}px double #191414`,
      boxShadow: "0 18px 40px rgba(0,0,0,0.25)",
    },
    [
      coverSrc
        ? { type: "img", props: { src: coverSrc, width: POSTER.cover, height: POSTER.cover, style: { width: POSTER.cover, height: POSTER.cover, objectFit: "cover" } } }
        : h("div", { width: POSTER.cover, height: POSTER.cover, background: "#e9e9e9" }, ""),
      h("div", { flexDirection: "row", marginTop: 10, height: POSTER.height - POSTER.cover - 10, overflow: "hidden" }, [tracklist, titleBlock]),
    ],
  );

  return h(
    "div",
    {
      // content-box again: 90 + 1000 + 110 = 1200
      width: WIDTH - 200,
      height: HEIGHT,
      alignItems: "center",
      justifyContent: "space-between",
      padding: "0 110px 0 90px",
      background: "linear-gradient(135deg, #f093fb 0%, #f5576c 100%)",
      fontFamily: "Geist",
    },
    [
      h("div", { flexDirection: "column", width: 540, flexShrink: 1, color: "#ffffff" }, [
        h("div", { fontSize: 24, opacity: 0.9, letterSpacing: 2 }, "TRACKLIST POSTER"),
        h("div", { fontSize: 56, lineHeight: 1.1, marginTop: 18 }, data.name),
        h("div", { fontSize: 30, marginTop: 14, opacity: 0.95 }, data.artists),
        h("div", { fontSize: 24, marginTop: 44, opacity: 0.9 }, "Make your own · no login needed"),
      ]),
      poster,
    ],
  );
}

async function renderPng(data, coverSrc) {
  const { ImageResponse } = await loadOg();
  const image = new ImageResponse(posterElement(data, coverSrc), { width: WIDTH, height: HEIGHT });
  return Buffer.from(await image.arrayBuffer());
}

function notFound(res) {
  res.statusCode = 404;
  res.setHeader("Cache-Control", "no-store");
  return res.end("Not found");
}

function redirect(res, location) {
  res.statusCode = 302;
  res.setHeader("Location", location);
  res.setHeader("Cache-Control", "no-store");
  return res.end();
}

async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.statusCode = 405;
    return res.end("Method not allowed");
  }

  const albumId = String((req.query && req.query.album) || "");
  if (!ALBUM_ID_RE.test(albumId)) {
    return notFound(res);
  }

  let data = null;
  try {
    data = posterData(await fetchAlbum(albumId));
    const coverSrc = data.coverUrl ? await fetchCoverDataUrl(data.coverUrl) : null;
    const png = await renderPng(data, coverSrc);
    res.statusCode = 200;
    res.setHeader("Content-Type", "image/png");
    // Same lifetime as the share page: albums rarely change.
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    return res.end(req.method === "HEAD" ? undefined : png);
  } catch (error) {
    console.error("og:", error.message);
    return data && data.coverUrl ? redirect(res, data.coverUrl) : notFound(res);
  }
}

module.exports = handler;
module.exports.posterData = posterData;
module.exports.posterElement = posterElement;
module.exports.renderPng = renderPng;
