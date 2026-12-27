import { exportScale, pageSizeMm, MAX_CANVAS_AREA, MAX_CANVAS_SIDE } from "./exportPoster";

describe("exportScale", () => {
  test("tracklist poster (300x410 css px) on a letter-width page reaches ~300 DPI", () => {
    const s = exportScale(300, 410, 215.9);
    expect(Math.round(300 * s)).toBe(2550); // 8.5in * 300 DPI
    expect(300 * s * 410 * s).toBeLessThanOrEqual(MAX_CANVAS_AREA);
  });

  test("big print sizes are capped to what a canvas can hold", () => {
    // Compilation poster, 27in x 40in, rendered at 300 css px wide
    const s = exportScale(314, 477, 685.8);
    expect(477 * s).toBeLessThanOrEqual(MAX_CANVAS_SIDE);
    expect(314 * s * 477 * s).toBeLessThanOrEqual(MAX_CANVAS_AREA + 1);
    expect(s).toBeGreaterThanOrEqual(2);
  });

  test("never below 2, and safe on a zero-size element", () => {
    expect(exportScale(5000, 5000, 10)).toBe(2);
    expect(exportScale(0, 0, 215.9)).toBe(2);
  });
});

describe("pageSizeMm", () => {
  test("page keeps the poster's aspect ratio, so nothing is cropped", () => {
    expect(pageSizeMm(2550, 3485, 215.9)).toEqual([215.9, 295.1]);
    // The old fixed 215.9 x 278.5 page was ~16mm shorter than this poster.
  });
});
