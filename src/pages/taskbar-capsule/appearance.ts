import { defaultTaskbarLayout, defaultTaskbarWidth, validTaskbarLayout, validTaskbarWidth } from "@shared/taskbar-layout";
import { useEffect, useRef, useState } from "react";

const defaultAppearance = { background: "#202127", foreground: "#f5f5f7", opacity: 100 };
const appearanceKey = "biu-capsule-appearance";
function readAppearance() {
  try {
    const saved = JSON.parse(localStorage.getItem(appearanceKey) ?? "{}");
    if (!saved || typeof saved !== "object") return defaultAppearance;
    const opacity = "opacity" in saved ? saved.opacity : undefined;
    const color = (value: unknown, fallback: string) =>
      typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
    return {
      background: color("background" in saved ? saved.background : undefined, defaultAppearance.background),
      foreground: color("foreground" in saved ? saved.foreground : undefined, defaultAppearance.foreground),
      opacity: typeof opacity === "number" && Number.isFinite(opacity) ? Math.max(20, Math.min(100, opacity)) : 100,
    };
  } catch { return defaultAppearance; }
}

const readFont = () => {
  try { const value = Number(localStorage.getItem("biu-capsule-font-size")); return [16,18,20,22,24,26,28].includes(value) ? value : 18; } catch { return 18; }
};
export function useCapsuleAppearance() {
  const channel = useRef<BroadcastChannel | null>(null);
  const [fontSize,setFontSize] = useState(readFont);
  const changeFont = (value: number) => {
    setFontSize(value);
    try { localStorage.setItem("biu-capsule-font-size", String(value)); channel.current?.postMessage(null); } catch { /* Keep usable without storage. */ }
  };
  const [appearance, setAppearance] = useState(readAppearance);
  const changeAppearance = (value: typeof defaultAppearance) => {
    setAppearance(value);
    try { localStorage.setItem(appearanceKey, JSON.stringify(value)); channel.current?.postMessage(null); } catch { /* Storage may be unavailable. */ }
  };
  useEffect(() => {
    const reload = () => { setAppearance(readAppearance()); setFontSize(readFont()); };
    window.addEventListener("storage", reload);
    const bus = typeof BroadcastChannel === "function" ? new BroadcastChannel("biu-capsule-appearance") : null;
    channel.current = bus;
    bus?.addEventListener("message", reload);
    return () => { window.removeEventListener("storage", reload); bus?.close(); channel.current = null; };
  }, []);
  return { appearance, fontSize, changeAppearance, changeFont,
    reset: () => { changeAppearance(defaultAppearance); changeFont(18); } };
}

export type TaskbarMaterial = "transparent" | "translucent" | "solid";
const materialKey = "biu-taskbar-material";
const taskbarColourKey = "biu-taskbar-lyric-colour";
const isTaskbarColour = (value: string | null) => /^#[0-9a-f]{6}$/i.test(value ?? "");
const readTaskbarColour = () => {
  try { const value = localStorage.getItem(taskbarColourKey); return value && isTaskbarColour(value) ? value : "auto"; }
  catch { return "auto"; }
};
const readMaterial = (): TaskbarMaterial => {
  try { const saved = localStorage.getItem(materialKey); return saved === "solid" || saved === "transparent" ? saved : "translucent"; }
  catch { return "transparent"; }
};
export type TaskbarSize = 12 | 13 | 14;
const layoutKey = "biu-taskbar-layout";
function readLayout() {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(layoutKey) ?? "null");
    if (validTaskbarLayout(value)) return value;
  } catch { /* A bad layout must not reset the user's other appearance settings. */ }
  return defaultTaskbarLayout;
}

function readTaskbarOptions() {
  try {
    const width = Number(localStorage.getItem("biu-taskbar-width"));
    const size = Number(localStorage.getItem("biu-taskbar-font-size"));
    return {
      layout: readLayout(),
      width: validTaskbarWidth(width) ? width : defaultTaskbarWidth,
      size: (size === 12 || size === 14 ? size : 13) as TaskbarSize,
      coverTint: localStorage.getItem("biu-taskbar-cover-tint") !== "false",
      spectrum: localStorage.getItem("biu-taskbar-spectrum-visible") !== "false",
    };
  } catch { return { layout: defaultTaskbarLayout, width: defaultTaskbarWidth, size: 13 as TaskbarSize, spectrum: true, coverTint: true }; }
}

export function useTaskbarMaterial() {
  const [options, setOptions] = useState(readTaskbarOptions);
  const [material, setMaterial] = useState(readMaterial);
  const [colour, setColour] = useState(readTaskbarColour);
  const bus = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    const reload = () => { setMaterial(readMaterial()); setColour(readTaskbarColour()); setOptions(readTaskbarOptions()); };
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel(materialKey) : null;
    bus.current = channel;
    channel?.addEventListener("message", reload);
    window.addEventListener("storage", reload);
    return () => {
      window.removeEventListener("storage", reload);
      channel?.close();
      bus.current = null;
    };
  }, []);
  const changeColour = (next: string) => {
    if (next !== "auto" && !isTaskbarColour(next)) return;
    setColour(next);
    try { localStorage.setItem(taskbarColourKey, next); bus.current?.postMessage(null); } catch { /* Storage unavailable. */ }
  };
  const changeOptions = (patch: Partial<typeof options>) => {
    setOptions(previous => ({ ...previous, ...patch }));
    try {
      if (validTaskbarLayout(patch.layout)) localStorage.setItem(layoutKey, JSON.stringify(patch.layout));
      if (validTaskbarWidth(patch.width)) localStorage.setItem("biu-taskbar-width", String(patch.width));
      if (patch.size !== undefined) localStorage.setItem("biu-taskbar-font-size", String(patch.size));
      if (patch.coverTint !== undefined) localStorage.setItem("biu-taskbar-cover-tint", String(patch.coverTint));
      if (patch.spectrum !== undefined) localStorage.setItem("biu-taskbar-spectrum-visible", String(patch.spectrum));
      bus.current?.postMessage(null);
    } catch { /* Keep this window usable without storage. */ }
  };
  return { material, colour, options, changeOptions, changeColour, changeMaterial: (next: TaskbarMaterial) => {
    setMaterial(next);
    try { localStorage.setItem(materialKey, next); bus.current?.postMessage(null); }
    catch { /* Do not prevent the current session's selection. */ }
  } };
}

export function useCapsuleClickThrough() {
  const [value,setValue] = useState(false);
  useEffect(() => {
    const electron=window.electron;
    if (!electron?.capsuleClickThrough) return;
    let active = true;
    void electron.capsuleClickThrough().then(next => { if (active) setValue(next); }).catch(() => {});
    const off=electron.onCapsuleClickThrough(next => { if (active) setValue(next); });
    return () => { active=false; off(); };
  }, []);
  return value;
}
