import { validTaskbarMotion, type TaskbarMotion, validTaskbarLayout, validTaskbarWidth, type TaskbarLayout } from "@shared/taskbar-layout";

type Rule = (value: unknown) => boolean;
const oneOf = (...values: unknown[]): Rule => value => values.includes(value);
const colour: Rule = value => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
const rules: Record<string, Rule> = {
  primaryColor: colour,
  backgroundColor: value => value === "" || colour(value),
  borderRadius: value => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 32,
  themeMode: oneOf("light", "dark", "system"),
  displayMode: oneOf("list", "card", "compact"),
  showSearchHistory: value => typeof value === "boolean",
  sideMenuCollapsed: value => typeof value === "boolean",
};
export function safeSettings(value: unknown): Partial<AppSettings> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("配置必须是对象");
  const result: Record<string, unknown> = {};
  for (const [key, valid] of Object.entries(rules)) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
    const next = (value as Record<string, unknown>)[key];
    if (!valid(next)) throw new Error("配置字段无效：" + key);
    result[key] = next;
  }
  return result;
}
export type CapsuleBackup = Partial<{
  background: string; foreground: string; opacity: number; fontSize: number;
  width: number; material: "transparent" | "translucent" | "solid"; taskbarColour: string;
  taskbarLayout: TaskbarLayout;
  taskbarMotion: TaskbarMotion;
  taskbarWidth: number;
  taskbarCoverTint: boolean;
  taskbarFontSize: 12 | 13 | 14; taskbarSpectrum: boolean;
}>;
export type SettingsBackup = { settings: Partial<AppSettings>; capsule?: CapsuleBackup };
const capsuleRules: Record<string, Rule> = {
  background: colour, foreground: colour,
  opacity: value => typeof value === "number" && Number.isFinite(value) && value >= 20 && value <= 100,
  fontSize: oneOf(16, 18, 20, 22, 24, 26, 28),
  width: value => typeof value === "number" && Number.isInteger(value) && value >= 340 && value <= 900,
  material: oneOf("transparent", "translucent", "solid"),
  taskbarLayout: validTaskbarLayout,
  taskbarMotion: validTaskbarMotion,
  taskbarWidth: validTaskbarWidth,
  taskbarCoverTint: value => typeof value === "boolean",
  taskbarFontSize: oneOf(12, 13, 14),
  taskbarSpectrum: value => typeof value === "boolean",
  taskbarColour: value => value === "auto" || colour(value),
};
function safeCapsule(value: unknown): CapsuleBackup {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("胶囊配置必须是对象");
  const result: Record<string, unknown> = {};
  for (const [key, valid] of Object.entries(capsuleRules)) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) continue;
    const next = (value as Record<string, unknown>)[key];
    if (!valid(next)) throw new Error("胶囊配置字段无效：" + key);
    result[key] = next;
  }
  return result;
}
export function exportSettings(settings: unknown, capsule?: CapsuleBackup) {
  return { format: "biu-safe-settings", version: 2, settings: safeSettings(settings), capsule: capsule && safeCapsule(capsule) };
}
export function parseSettings(text: string) {
  if (text.length > 65536) throw new Error("配置文件超过 64 KB");
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("配置必须是对象");
  const value = parsed as Record<string, unknown>;
  if (value?.format !== "biu-safe-settings" || (value.version !== 1 && value.version !== 2)) throw new Error("不支持的配置版本");
  const patch = safeSettings(value.settings);
  const capsule = value.version === 2 && value.capsule !== undefined ? safeCapsule(value.capsule) : undefined;
  if (!Object.keys(patch).length && !Object.keys(capsule ?? {}).length) throw new Error("没有可导入的安全配置");
  return { settings: patch, capsule } satisfies SettingsBackup;
}
