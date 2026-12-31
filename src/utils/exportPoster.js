// Shared poster export: render a DOM element at print resolution and save it
// as a PDF whose page has the poster's own aspect ratio (so nothing is cropped).
//
// Before this, html2canvas ran at the default scale (devicePixelRatio, often 1),
// so a 300px-wide poster was stretched across an 8.5in page (~35 DPI), and the
// tracklist page was shorter than the poster, cutting off its bottom ~6%.

// Browsers refuse or blank canvases past these: iOS Safari caps a canvas at
// 16,777,216 px (4096²), and most browsers cap a side at 16,384 or 32,767.
export const MAX_CANVAS_AREA = 16777216;
export const MAX_CANVAS_SIDE = 8192;
export const TARGET_DPI = 300;
const MM_PER_INCH = 25.4;

// Scale factor for html2canvas so the poster prints at `dpi` when it fills
// `widthMm`, clamped to what a browser canvas can hold. Never below 2, so even
// a capped export is sharper than the old one.
export function exportScale(cssWidth, cssHeight, widthMm, dpi = TARGET_DPI) {
  if (!(cssWidth > 0) || !(cssHeight > 0)) return 2;
  const wanted = ((widthMm / MM_PER_INCH) * dpi) / cssWidth;
  const bySide = MAX_CANVAS_SIDE / Math.max(cssWidth, cssHeight);
  const byArea = Math.sqrt(MAX_CANVAS_AREA / (cssWidth * cssHeight));
  return Math.max(2, Math.min(wanted, bySide, byArea));
}

// PDF page [width, height] in mm: `widthMm` wide, as tall as the image's aspect.
export function pageSizeMm(pxWidth, pxHeight, widthMm) {
  return [widthMm, Math.round(((widthMm * pxHeight) / pxWidth) * 10) / 10];
}

export function waitForImages(element) {
  return Promise.all(
    Array.from(element.getElementsByTagName("img")).map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            img.onload = resolve;
            img.onerror = resolve; // a broken image shouldn't block the download forever
          }),
    ),
  );
}

// Render `element` and save it as `filename`, `widthMm` wide. The background
// must be opaque: JPEG has no alpha, so a transparent one would come out black.
export async function downloadPosterPdf(element, { widthMm, filename, backgroundColor = "#ffffff" }) {
  const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);
  await waitForImages(element);
  const rect = element.getBoundingClientRect();
  const canvas = await html2canvas(element, {
    useCORS: true,
    backgroundColor,
    scale: exportScale(rect.width, rect.height, widthMm),
  });
  const [w, h] = pageSizeMm(canvas.width, canvas.height, widthMm);
  const pdf = new jsPDF({ orientation: w > h ? "landscape" : "portrait", unit: "mm", format: [w, h] });
  // JPEG keeps a 300 DPI letter page to a few MB; PNG of the same canvas is ~10x larger.
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, w, h);
  pdf.save(filename);
  return { canvasWidth: canvas.width, canvasHeight: canvas.height, pageMm: [w, h] };
}

// ---- Saving a poster to the profile ----
// Saved posters travel as a data URL in one JSON request (Vercel caps a
// function's request body at 4.5 MB) and all live inside the user's MongoDB
// document (16 MB cap), which Profile loads in full. So the saved copy is a
// fixed-size JPEG preview, not a device-dependent PNG: before this, the size
// depended on the phone's pixel ratio and the PNG encoder.
export const SAVE_WIDTH_PX = 600;
export const SAVE_MAX_CHARS = 1_500_000; // ~1.1 MB of JPEG per saved poster

// html2canvas scale that renders `cssWidth` at `targetPx` pixels wide.
export function saveScale(cssWidth, targetPx = SAVE_WIDTH_PX) {
  if (!(cssWidth > 0)) return 1;
  return targetPx / cssWidth;
}

// Encode `canvas` as JPEG, lowering quality until it fits `maxChars`.
// Returns null if it can't (the caller tells the user instead of failing silently).
export function encodeForSaving(canvas, maxChars = SAVE_MAX_CHARS) {
  for (const q of [0.85, 0.7, 0.55, 0.4]) {
    const url = canvas.toDataURL("image/jpeg", q);
    if (url.length <= maxChars) return url;
  }
  return null;
}

// Render `element` as a profile-sized JPEG data URL.
export async function posterImageForSaving(element, { backgroundColor = "#000000" } = {}) {
  const { default: html2canvas } = await import("html2canvas");
  await waitForImages(element);
  const rect = element.getBoundingClientRect();
  const canvas = await html2canvas(element, {
    useCORS: true,
    backgroundColor,
    scale: saveScale(rect.width),
  });
  return encodeForSaving(canvas);
}
