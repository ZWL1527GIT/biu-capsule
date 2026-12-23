import { describe, expect, it } from "vitest";
import { getCapsuleBounds, getCapsuleDetailBounds } from "../electron/windows/capsule-position";

describe("capsule work-area placement (DIP)", () => {
  it("defaults above a bottom taskbar, not on it", () => {
    expect(getCapsuleBounds({ x: 0, y: 0, width: 1920, height: 1040 })).toEqual({
      x: 780,
      y: 976,
      width: 360,
      height: 56,
    });
  });
  it("supports negative-coordinate secondary displays", () => {
    expect(getCapsuleBounds({ x: -1920, y: -1080, width: 1920, height: 1040 })).toEqual({
      x: -1140,
      y: -104,
      width: 360,
      height: 56,
    });
  });
  it.each(["top", "bottom", "left", "right"] as const)("keeps %s placement inside work area", edge => {
    const area = { x: 48, y: 40, width: 1280, height: 720 };
    const rect = getCapsuleBounds(area, { edge });
    expect(rect.x).toBeGreaterThanOrEqual(area.x + 8);
    expect(rect.y).toBeGreaterThanOrEqual(area.y + 8);
    expect(rect.x + rect.width).toBeLessThanOrEqual(area.x + area.width - 8);
    expect(rect.y + rect.height).toBeLessThanOrEqual(area.y + area.height - 8);
  });
  it("shrinks to a tiny display rather than escaping it", () => {
    expect(getCapsuleBounds({ x: -2, y: 3, width: 1, height: 1 })).toEqual({ x: -2, y: 3, width: 1, height: 1 });
  });
  it("sanitizes invalid preferences", () => {
    expect(
      getCapsuleBounds({ x: 0, y: 0, width: 400, height: 100 }, { width: NaN, height: -2, margin: Infinity }),
    ).toEqual({ x: 20, y: 36, width: 360, height: 56 });
  });
  it("restores a dragged position and clamps unplugged-screen coordinates", () => {
    const area = { x: 0, y: 0, width: 800, height: 600 };
    expect(getCapsuleBounds(area, { x: 100, y: 120 })).toMatchObject({ x: 100, y: 120 });
    expect(getCapsuleBounds(area, { x: -1920, y: 2000 })).toMatchObject({ x: 0, y: 544 });
  });
  it("rejects invalid screen data", () => {
    expect(() => getCapsuleBounds({ x: NaN, y: 0, width: 400, height: 100 })).toThrow(RangeError);
    expect(() => getCapsuleBounds({ x: 0, y: 0, width: 0, height: 100 })).toThrow(RangeError);
  });
  it("keeps the bottom edge fixed through native details expansion and collapse", () => {
    const area = { x: -1920, y: 0, width: 1920, height: 1040 };
    const open = getCapsuleBounds(area, { height: 100 });
    const closed = getCapsuleBounds(area, { height: 48 });
    expect(open.y + open.height).toBe(closed.y + closed.height);
    expect(open.width).toBe(360);
    expect(open.x).toBe(closed.x);
  });

});

describe("fixed lyric anchor", () => {
  it.each(["top","bottom","left","right","free"] as const)("preserves screen anchor when %s", mode => {
    const area = { x: -1920, y: 103, width: 1920, height: 1040 };
    const options = mode === "free" ? { x: -1260, y: 390 } : { edge: mode };
    const open = getCapsuleDetailBounds(area, options, true);
    const closed = getCapsuleDetailBounds(area, options, false);
    expect(closed.x).toBe(open.x);
    expect(closed.y + closed.height).toBe(open.y + open.height);
    expect(closed.y).toBeGreaterThanOrEqual(area.y);
    expect(closed.y + closed.height).toBeLessThanOrEqual(area.y + area.height);
  });
});
