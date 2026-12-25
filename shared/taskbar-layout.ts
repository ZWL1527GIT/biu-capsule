// Visible DIP width. The native window adds two transparent pixels on either side.
export const defaultTaskbarWidth = 300;
export const minTaskbarWidth = 160;
export const maxTaskbarWidth = 420;

export function validTaskbarWidth(width: unknown): width is number {
  return typeof width === "number" && Number.isInteger(width) && width >= minTaskbarWidth && width <= maxTaskbarWidth;
}

export const taskbarSkins = { classic: "经典", minimal: "极简", frost: "雾面", vinyl: "黑胶", flow: "流光" };
export const taskbarTextModes = { original: "原文", bilingual: "双语", translated: "译文优先", title: "仅曲名" };
export const taskbarControlModes = { hover: "悬停显示", always: "常驻", off: "隐藏" };

export interface TaskbarLayout {
  skin: keyof typeof taskbarSkins;
  text: keyof typeof taskbarTextModes;
  controls: keyof typeof taskbarControlModes;
  cover: boolean;
  progress: boolean;
  scroll: boolean;
}

export const defaultTaskbarLayout: TaskbarLayout = {
  skin: "classic", text: "original", controls: "hover", cover: true, progress: true, scroll: true,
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
