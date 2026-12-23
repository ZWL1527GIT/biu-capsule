export interface WorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CapsuleOptions {
  width?: number;
  height?: number;
  margin?: number;
  x?: number;
  y?: number;
  edge?: "top" | "bottom" | "left" | "right";
}

/** Coordinates are Electron screen DIP, not physical pixels. Stays inside workArea. */
export function getCapsuleBounds(area: WorkArea, options: CapsuleOptions = {}): WorkArea {
  if (![area.x, area.y, area.width, area.height].every(Number.isFinite) || area.width < 1 || area.height < 1) {
    throw new RangeError("A finite, non-empty work area is required");
  }
  const positive = (value: number | undefined, fallback: number) =>
    value !== undefined && Number.isFinite(value) && value > 0 ? Math.round(value) || 1 : fallback;
  const areaWidth = Math.floor(area.width);
  const areaHeight = Math.floor(area.height);
  const margin =
    options.margin !== undefined && Number.isFinite(options.margin) ? Math.max(0, Math.round(options.margin)) : 8;
  const mx = Math.min(margin, Math.floor((areaWidth - 1) / 2));
  const my = Math.min(margin, Math.floor((areaHeight - 1) / 2));
  const width = Math.min(positive(options.width, 360), areaWidth - mx * 2);
  const height = Math.min(positive(options.height, 56), areaHeight - my * 2);
  const left = Math.ceil(area.x);
  const top = Math.ceil(area.y);
  const right = Math.floor(area.x + area.width - width);
  const bottom = Math.floor(area.y + area.height - height);
  let x = Math.round(area.x + (area.width - width) / 2);
  let y = Math.round(area.y + (area.height - height) / 2);
  switch (options.edge ?? "bottom") {
    case "top":
      y = top + my;
      break;
    case "left":
      x = left + mx;
      break;
    case "right":
      x = right - mx;
      break;
    default:
      y = bottom - my;
  }
  if (Number.isFinite(options.x)) x = Math.round(options.x!);
  if (Number.isFinite(options.y)) y = Math.round(options.y!);
  return { x: Math.max(left, Math.min(right, x)), y: Math.max(top, Math.min(bottom, y)), width, height };
}

export const CAPSULE_OPEN_HEIGHT = 122;

/** Keep the lyric at the same screen position while removing/adding the upper rows. */
export function getCapsuleDetailBounds(area: WorkArea, options: CapsuleOptions, expanded: boolean): WorkArea {
  const full = getCapsuleBounds(area, { ...options, height: CAPSULE_OPEN_HEIGHT });
  if (expanded) return full;
  const height = Math.min(48, full.height);
  return { ...full, height, y: full.y + full.height - height };
}
