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
