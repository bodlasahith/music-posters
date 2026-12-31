# Music Posters

**Turn any album, or your own Spotify listening, into a printable poster.** Album-grid "topsters", tracklist posters with colors pulled from the cover art, and top-artist compilations sized for real prints.

**Live:** https://music-posters.vercel.app

https://github.com/user-attachments/assets/b08b7f71-b2f1-402a-80a0-3e18c7eb87c1

## Try it (no login needed)

- **Tracklist poster:** search any album, and the poster picks its colors from the cover art. Tweak gradient, border and font, then download a print-ready PDF, or hit **Copy Share Link** for a `/p/<album>` link whose preview card is the poster itself.
- **Topster:** build a 3×3 to 5×5 grid of album covers, add a title, download it.

These two use the Spotify catalog through an app token, so they work for everyone.

### Why most visitors can't log in (yet)

The login-only tools (your top artists and albums, compilation posters, taste profile, saved posters) need Spotify's user API. Spotify keeps new apps in **development mode**, which only lets a short allowlist of accounts sign in, and lifting that limit (extended quota) isn't open to small hobby apps. So login works for allowlisted friends, and everyone else gets the no-login tools above.

## What's technically interesting

- **Two token paths.** Logged-in users use Spotify's PKCE flow entirely in the browser (no client secret on the client). Everyone else gets a short-lived Client Credentials token from a small serverless function (`api/spotify-token.js`) that keeps the secret on the server and caches the token until it expires.
- **Link previews for a single-page app.** Every route of a React SPA serves the same `index.html`, so shared links all preview the same. `/p/<albumId>` is instead a serverless function (`api/share.js`) that looks the album up and returns Open Graph / Twitter tags for it (crawlers read those), plus a redirect that sends people to `/tracklist-poster?album=<id>`, which rebuilds the poster. The card image is `api/og.js`: a 1200×630 PNG of the poster (cover, numbered tracklist, title block) laid out as plain element objects and rendered by `@vercel/og` (Satori + resvg) in a Node function, with no headless browser. If the render fails it redirects to the album cover.
- **Color extraction.** ColorThief samples the album art and the tracklist poster builds its gradient and text colors from the palette, with manual overrides.
- **Print-sized export.** Posters render as DOM at screen size (~300px wide), then html2canvas re-renders them at the scale that gives 300 DPI at the chosen print width (Letter, Ledger, 18×24", 24×36", 27×40"), capped at 8192px a side / 16.7 MP so iOS Safari can still allocate the canvas (so the biggest prints land nearer 120 DPI). The PDF page takes the poster's own aspect ratio, so nothing is cropped (`src/utils/exportPoster.js`).

## Features

### 🎨 **Topster Creator**

**No login needed.** Create custom grid-based album collages in various sizes (3x3, 4x4, 5x5, etc.). Search for any album on Spotify and drag them into your perfect arrangement. Add custom titles and download your topster as an image.

### 📊 **Compilation Posters**

Generate stunning posters of your top artists or albums with:

- **Time Range Options**: Short-term (4 weeks), Medium-term (6 months), or Long-term (12 months)
- **Multiple Poster Sizes**: Letter, Ledger, Medium (18x24"), Concert (24x36"), Movie (27x40")
- **Customizable Layout**: Choose how many items to display
- **Download Options**: Export as PNG image or PDF

### 🎵 **Album Tracklist Posters**

**No login needed.** Transform any album into a beautiful tracklist poster with advanced customization:

- Search any album from Spotify's catalog
- **Color Extraction**: Automatically extract colors from album artwork
- **Custom Styling**: Choose gradient backgrounds (linear/radial), solid colors, border styles, and fonts
- **Manual Overrides**: Fine-tune colors, text, and layout to perfection
- Dynamic sizing and overflow handling

### 🧬 **Taste Profile Analyzer**

Discover your unique music personality based on your listening habits:

- Rule-based scoring of your top artists, top tracks and recently played (no AI model involved)
- Get categorized into music personality types (e.g., "Eclectic Explorer", "Genre Purist")
- Visual breakdown of your music taste dimensions
- Shareable personality posters

### 👤 **Profile Dashboard**

Comprehensive view of your Spotify statistics:

- **Top Artists**: View your most-listened artists across all time ranges
- **Top Tracks**: See your favorite songs from the past 4 weeks, 6 months, or all-time
- **Top Genres**: Discover which genres dominate your listening
- **Saved Posters**: Access and manage all your previously created posters
- **Account Information**: View your Spotify profile details

### 🏠 **Home Dashboard**

- Scrolling carousel of your top artists
- Visual grid of your top albums
- Real-time currently playing track display
- Quick navigation to all poster creation tools

### 📥 **Export & Share**

- Download posters as high-quality PNG images
- Export as PDF for printing
- Native share functionality for social media
- Save posters to your profile for later access

### 🎧 **Now Playing Widget**

- See what you're currently listening to on Spotify
- Dynamic background colors extracted from album art
- Direct link to play on Spotify

## Tech Stack

### Frontend

- **React** - UI framework with React Router for navigation
- **HTML2Canvas** - Convert posters to downloadable images
- **jsPDF** - Generate PDF exports
- **ColorThief** - Extract dominant colors from album artwork
- **Axios** - HTTP client for API requests
- **React Bootstrap Icons** - UI icons

### Backend

- **Node.js** - Runtime environment
- **Express** - Web server framework
- **MongoDB** - Database for storing user data and saved posters
- **CORS** - Cross-origin resource sharing

### APIs & Authentication

- **Spotify Web API** - Access user's music library and listening data
- **OAuth 2.0** - Secure Spotify authentication

### Deployment

- **Vercel** - Hosting and serverless functions

## Run it locally

```bash
git clone https://github.com/bodlasahith/music-posters.git
cd music-posters
npm install
```

Create a `.env` file in the project root:

```bash
REACT_APP_SPOTIFY_CLIENT_ID=your_spotify_client_id   # used by the browser for login (PKCE)
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret     # server only: app token for no-login search
MONGODB_URI=your_mongodb_connection_string           # saved posters / user records
```

Get the Spotify values from an app at https://developer.spotify.com/dashboard and add `http://127.0.0.1:3000/callback` as a redirect URI (and switch `REDIRECT_URI` in `src/Components/Landing.js` to it while developing).

Then run the API and the app in two terminals:

```bash
node src/server.js   # API on http://localhost:3001
npm start            # app on http://localhost:3000
```

On Vercel, the same three variables go in Project → Settings → Environment Variables; `api/*.js` are deployed as serverless functions.

### Free MongoDB cluster

1. Sign up at [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) and create a free-tier cluster.
2. Click **Connect** → **Connect your application** and copy the connection string.
3. Put it in `.env` as `MONGODB_URI`.
