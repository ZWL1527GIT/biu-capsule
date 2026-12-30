// Visible DIP width. The native window adds two transparent pixels on either side.
export const defaultTaskbarWidth = 300;
export const minTaskbarWidth = 160;
export const maxTaskbarWidth = 420;

// Coordinates are relative to the work area. The slot excludes the transparent
// window padding, so the artwork center is 4 px of inset plus half its 28 px size.
export function taskbarPanelPlacement(areaWidth: number, slotLeft: number, slotWidth: number) {
  // At 420 DIP a centered 364 DIP popup would put the cover center 10 DIP
  // outside the window. Grow only with the verified slot, not the saved width.
  const desired = Math.min(maxTaskbarWidth, Math.max(364, slotWidth));
  const width = Math.min(desired, Math.max(0, areaWidth - 16));
  const center = slotLeft + slotWidth / 2;
  const left = Math.max(8, Math.min(Math.round(center - width / 2), areaWidth - width - 8));
  const right = Math.max(0, areaWidth - left - width);
  const inset = Math.min(18, width / 2);
  const coverCenter = Math.max(inset, Math.min(width - inset, slotLeft + 18 - left));
  return { width, left, right, anchor: coverCenter * 100 / Math.max(1, width), slotCenter: center - left, slotWidth };
}

export function validTaskbarWidth(width: unknown): width is number {
  return typeof width === "number" && Number.isInteger(width) && width >= minTaskbarWidth && width <= maxTaskbarWidth;
}

export const taskbarSkins = { classic: "经典", minimal: "极简", frost: "雾面", vinyl: "黑胶", flow: "流光" };
export const taskbarTextModes = { original: "原文", bilingual: "双语", translated: "译文优先", title: "仅曲名" };
export const taskbarControlModes = { hover: "悬停显示", always: "常驻", off: "隐藏" };

// Separate from layout so older v2 backups with strict layout keys still round-trip.
export const taskbarMotionModes = { depth: "立体", soft: "轻柔", still: "静态" };
export type TaskbarMotion = keyof typeof taskbarMotionModes;
export const defaultTaskbarMotion: TaskbarMotion = "depth";
export function validTaskbarMotion(value: unknown): value is TaskbarMotion {
  return typeof value === "string" && Object.hasOwn(taskbarMotionModes, value);
}

export interface TaskbarLayout {
  skin: keyof typeof taskbarSkins;
  text: keyof typeof taskbarTextModes;
  controls: keyof typeof taskbarControlModes;
  cover: boolean;
  progress: boolean;
  scroll: boolean;
}

export const defaultTaskbarLayout: TaskbarLayout = {
  skin: "classic", text: "original", controls: "always", cover: true, progress: true, scroll: true,
};

export function validTaskbarLayout(input: unknown): input is TaskbarLayout {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const row = input as Record<string, unknown>;
  const keys = Object.keys(defaultTaskbarLayout);
  return Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key)) &&
    typeof row.skin === "string" && Object.hasOwn(taskbarSkins, row.skin) &&
    typeof row.controls === "string" && Object.hasOwn(taskbarControlModes, row.controls) &&
    typeof row.text === "string" && Object.hasOwn(taskbarTextModes, row.text) &&
    typeof row.cover === "boolean" && typeof row.progress === "boolean" && typeof row.scroll === "boolean";
}

// New/missing settings and the explicit appearance reset share one preset.
export const defaultTaskbarMaterial = "transparent" as const;
export const defaultTaskbarColour = "#5f2e76";
export const defaultTaskbarOptions = {
  layout: defaultTaskbarLayout, motion: defaultTaskbarMotion, width: defaultTaskbarWidth,
  size: 14 as const, spectrum: false, coverTint: true,
};
