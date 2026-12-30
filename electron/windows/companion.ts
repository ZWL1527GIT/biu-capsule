import { defaultTaskbarWidth, taskbarPanelPlacement } from "../../shared/taskbar-layout";
import { taskbarGap } from "./taskbar-gap";
import { watchTaskbar } from "./taskbar-probe";
import { BrowserWindow, Menu, nativeTheme, screen } from "electron";
import isDev from "electron-is-dev";
import Store from "electron-store";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { getUserDataPath } from "../utils";
import { getCapsuleBounds, getCapsuleDetailBounds, CAPSULE_OPEN_HEIGHT, type CapsuleOptions } from "./capsule-position";

export type CompanionKind = "desktop-card" | "taskbar-capsule" | "taskbar-inline";

const directory = path.dirname(fileURLToPath(import.meta.url));
const windows = new Map<CompanionKind, BrowserWindow>();
let stateOfInline = "off";
let preferredWidth = defaultTaskbarWidth;
export function setTaskbarWidth(width: number) {
  // Apply only on the next verified taskbar snapshot. Never expand into an unchecked gap.
  preferredWidth = width;
}

type TaskbarPanel = {
  popup: BrowserWindow;
  anchor: BrowserWindow;
  bottom: boolean;
  outsideSince: number;
  scrubbing: boolean;
  closeId: number;
  deadline?: ReturnType<typeof setTimeout>;
};
let panel: TaskbarPanel | undefined;

export function setPanelScrubbing(sender: Electron.WebContents, active: boolean) {
  if (!panel || panel.deadline || panel.popup.isDestroyed() || sender !== panel.popup.webContents) return;
  panel.scrubbing = active;
  panel.outsideSince = 0;
}

// A reused popup can already be closing again when an earlier finish arrives.
export function panelCloseRequest(sender: Electron.WebContents, phase: unknown, closeId: unknown) {
  if (!panel || panel.popup.isDestroyed() || sender !== panel.popup.webContents) return;
  if (phase === "start") collapsePanel(panel);
  else if (phase === "finish" && panel.deadline && closeId === panel.closeId) panel.popup.destroy();
}

// Only user-initiated dismissals animate. Loss of a verified slot must hide immediately.
function collapsePanel(current: TaskbarPanel) {
  const { popup, anchor, bottom } = current;
  if (panel !== current || popup.isDestroyed() || current.deadline) return;
  if (!popup.isVisible() || popup.webContents.isDestroyed()) { popup.destroy(); return; }
  // The capsule's next click will reopen the panel as soon as the fold begins.
  current.scrubbing = false;
  const closeId = ++current.closeId;
  current.deadline = setTimeout(() => {
    if (current.deadline && current.closeId === closeId && !popup.isDestroyed()) popup.destroy();
  }, 300);
  popup.webContents.send("window:taskbar-panel-dismiss", true, closeId);
  notifyPanel(anchor, false, bottom);
}

function dismissPanel() {
  if (panel && !panel.popup.isDestroyed()) panel.popup.destroy();
  panel = undefined;
}

function notifyPanel(anchor: BrowserWindow, expanded: boolean, bottom: boolean) {
  if (!anchor.isDestroyed() && !anchor.webContents.isDestroyed()) {
    anchor.webContents.send("window:taskbar-panel-state", expanded, bottom ? "bottom" : "top");
  }
}

export function toggleTaskbarPanel(anchor: BrowserWindow) {
  if (panel && !panel.popup.isDestroyed()) {
    if (!panel.deadline) { collapsePanel(panel); return; }
    const { popup, bottom } = panel;
    if (panel.anchor === anchor && stateOfInline === "active" && anchor.isVisible() && popup.isVisible() && !popup.webContents.isDestroyed()) {
      clearTimeout(panel.deadline);
      panel.deadline = undefined;
      panel.outsideSince = 0;
      popup.webContents.send("window:taskbar-panel-dismiss", false, panel.closeId);
      notifyPanel(anchor, true, bottom);
      return;
    }
    dismissPanel();
  }
  if (stateOfInline !== "active" || !anchor.isVisible()) return;
  const slot = anchor.getBounds();
  const area = screen.getDisplayMatching(slot).workArea;
  const placement = taskbarPanelPlacement(area.width, slot.x + 2 - area.x, slot.width - 4);
  const { width, anchor: origin, slotCenter, slotWidth } = placement;
  const height = Math.min(332, area.height - 16);
  if (width < 300 || height < 264) return;
  const x = area.x + placement.left;
  const bottom = slot.y >= area.y + area.height / 2;
  const y = bottom ? area.y + area.height - height - 8 : area.y + 8;

  const popup = new BrowserWindow({
    title: "Biu · 正在播放", parent: anchor, x, y, width, height,
    frame: false, resizable: false, show: false, focusable: false, skipTaskbar: true,
    transparent: true, backgroundColor: "#00000000", thickFrame: false, hasShadow: false,
    webPreferences: {
      preload: path.join(directory, "preload.cjs"), webSecurity: true,
      contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: isDev,
    },
  });
  const current: TaskbarPanel = { popup, anchor, bottom, outsideSince: 0, scrubbing: false, closeId: 0 };
  panel = current;
  // A reload or renderer failure can interrupt a drag before its cleanup runs.
  popup.webContents.on("did-start-loading", () => { current.scrubbing = false; });
  popup.webContents.once("render-process-gone", () => { if (!popup.isDestroyed()) popup.destroy(); });
  popup.setAlwaysOnTop(true, "pop-up-menu");
  popup.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  popup.webContents.on("will-navigate", event => event.preventDefault());
  const syncTheme = () => {
    if (!popup.isDestroyed()) popup.webContents.send("window:taskbar-theme", nativeTheme.shouldUseDarkColorsForSystemIntegratedUI);
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  popup.once("ready-to-show", () => {
    if (panel !== current || anchor.isDestroyed() || !anchor.isVisible() || stateOfInline !== "active") {
      popup.destroy();
      return;
    }
    syncTheme();
    popup.showInactive();
    notifyPanel(anchor, true, bottom);
    // Allow the pointer to cross the gap between the taskbar and the panel.
    timer = setInterval(() => {
      if (anchor.isDestroyed() || !anchor.isVisible()) { popup.destroy(); return; }
      // Pointer capture keeps the seek gesture alive beyond the window bounds.
      if (current.scrubbing || current.deadline) return;
      const pointer = screen.getCursorScreenPoint();
      const over = [anchor.getBounds(), popup.getBounds()].some(rect =>
        pointer.x >= rect.x && pointer.x < rect.x + rect.width && pointer.y >= rect.y && pointer.y < rect.y + rect.height);
      if (over) current.outsideSince = 0;
      else if (!current.outsideSince) current.outsideSince = Date.now();
      else if (Date.now() - current.outsideSince > 1100) collapsePanel(current);
    }, 180);
  });
  nativeTheme.on("updated", syncTheme);
  popup.once("closed", () => {
    clearInterval(timer);
    clearTimeout(current.deadline);
    nativeTheme.removeListener("updated", syncTheme);
    if (panel === current) {
      panel = undefined;
      if (!current.deadline) notifyPanel(anchor, false, bottom);
    }
  });
  void popup.loadFile(path.resolve(directory, "../dist/web/index.html"), {
    query: {
      panel: "1", edge: bottom ? "bottom" : "top", anchor: String(origin),
      slotCenter: String(slotCenter), slotWidth: String(slotWidth),
      taskbarDark: String(nativeTheme.shouldUseDarkColorsForSystemIntegratedUI),
    },
    hash: "taskbar-capsule",
  }).catch(() => { if (!popup.isDestroyed()) popup.destroy(); });
}
export const taskbarInlineStatus = () => stateOfInline;
type CapsulePlacement = { edge?: CapsuleOptions["edge"]; width?: number; compact?: boolean; displayId?: number; x?: number; y?: number; bottom?: number; clickThrough?: boolean };
const settings = new Store<{ desktopCard?: { x: number; y: number; pinned: boolean }; capsule?: CapsulePlacement; taskbarInlineEnabled?: boolean }>({
  name: "companion-windows",
  cwd: getUserDataPath(),
});

export function getCompanion(kind: CompanionKind) {
  const window = windows.get(kind);
  return window && !window.isDestroyed() ? window : undefined;
}

let capsuleExpanded = true;
let runtimeClickThrough: boolean | undefined;
export function capsuleClickThrough(next?: boolean) {
  const placement = settings.get("capsule");
  if (typeof next === "boolean") {
    runtimeClickThrough = next;
    try { settings.set("capsule", {...placement, clickThrough: next}); }
    catch { /* Restore mouse control even if the settings file cannot be written. */ }
    getCompanion("taskbar-capsule")?.setIgnoreMouseEvents(next);
    for (const window of BrowserWindow.getAllWindows())
      window.webContents.send("window:capsule-click-through-state", next);
    if (next) setCapsuleDetails(false);
  }
  return runtimeClickThrough ?? placement?.clickThrough ?? false;
}
export function capsuleBackupWidth(width?: number) {
  const placement = settings.get("capsule");
  if (width === undefined) {
    const saved = placement?.width ?? 360;
    return Number.isInteger(saved) && saved >= 340 && saved <= 900 ? saved : 360;
  }
  settings.set("capsule", { ...placement, width });
  const window = getCompanion("taskbar-capsule");
  if (window) window.setBounds(capsuleBounds(capsuleDisplay(screen.getDisplayMatching(window.getBounds()))));
  return width;
}
let dragOrigin: Electron.Rectangle | undefined;

export function dragCapsule(phase: "start" | "move" | "end", dx: number, dy: number, resize = false) {
  const window = getCompanion("taskbar-capsule");
  if (!window || capsuleClickThrough()) return;
  if (phase === "start") { dragOrigin = window.getBounds(); return; }
  if (!dragOrigin) return;
  const origin = dragOrigin;
  if (phase === "end") {
    dragOrigin = undefined;
    const bounds = window.getBounds();
    if (bounds.width === origin.width && bounds.x === origin.x && bounds.y + bounds.height === origin.y + origin.height) return;
    try {
      settings.set("capsule", { ...settings.get("capsule"), displayId: screen.getDisplayMatching(bounds).id,
        x: bounds.x, y: undefined, bottom: bounds.y + bounds.height, ...(resize ? {width: bounds.width} : {}) });
    } catch { /* Drag still works if storage is unavailable. */ }
    return;
  }
  const target = resize ? { ...origin, width: Math.max(340, Math.min(900, origin.width + dx)) } : { ...origin, x: origin.x + dx, y: origin.y + dy };
  const display = screen.getDisplayMatching(target);
  const previous = settings.get("capsule");
  window.setBounds(capsuleBounds(display, { ...previous, displayId: display.id, x: target.x,
    y: undefined, bottom: target.y + target.height, ...(resize ? {width: target.width} : {}) }));
}
export function setCapsuleDetails(expanded: boolean) {
  capsuleExpanded = expanded && !capsuleClickThrough();
  const window = getCompanion("taskbar-capsule");
  if (window) window.setBounds(capsuleBounds(capsuleDisplay(screen.getDisplayMatching(window.getBounds()))));
}

function capsuleBounds(display: Electron.Display, placement = settings.get("capsule")) {
  const { bounds, workArea } = display;
  const edges: [CapsuleOptions["edge"], number][] = [
    ["bottom", bounds.y + bounds.height - workArea.y - workArea.height],
    ["top", workArea.y - bounds.y],
    ["left", workArea.x - bounds.x],
    ["right", bounds.x + bounds.width - workArea.x - workArea.width],
  ];
  edges.sort((a, b) => b[1] - a[1]);
  const height = placement?.compact ? 56 : CAPSULE_OPEN_HEIGHT;
  const bottom = placement?.bottom;
  const y = bottom === undefined ? placement?.y : bottom - height;
  const options = { edge: placement?.edge ?? edges[0][0], width: placement?.compact ? 80 : placement?.width, height, x: placement?.x, y };
  return placement?.compact ? getCapsuleBounds(workArea, options) : getCapsuleDetailBounds(workArea, options, capsuleExpanded);
}

function capsuleDisplay(fallback: Electron.Display) {
  const placement = settings.get("capsule");
  const preferred = screen.getAllDisplays().find(display => display.id === placement?.displayId);
  if (preferred) return preferred;
  if (Number.isFinite(placement?.x) && Number.isFinite(placement?.y)) {
    return screen.getDisplayMatching({ x: placement!.x!, y: placement!.y!, width: 1, height: 1 });
  }
  return fallback;
}

function openCapsuleMenu(window: BrowserWindow, mainWindow: BrowserWindow) {
  const apply = (change: CapsulePlacement) => {
    const placement = { ...settings.get("capsule"), ...change };
    settings.set("capsule", placement);
    window.setBounds(capsuleBounds(capsuleDisplay(screen.getDisplayMatching(window.getBounds()))));
  };
  const placement = settings.get("capsule");
  const edges = [["自动跟随任务栏", undefined], ["上", "top"], ["下", "bottom"], ["左", "left"], ["右", "right"]] as const;
  Menu.buildFromTemplate([
    { label: "打开桌面歌词卡片", click: () => {
      const card = getCompanion("desktop-card");
      if (card) { card.show(); card.focus(); }
      else if (!mainWindow.isDestroyed()) toggleCompanion("desktop-card", mainWindow);
    } },
    { type: "separator" },
    { label: "\u5c01\u9762\u6a21\u5f0f", type: "checkbox", checked: !!placement?.compact,
      click: () => apply({ compact: !placement?.compact, x: placement?.x, y: placement?.y }) },
    { label: "自由放置（拖动歌词左侧手柄）", type: "radio", checked: placement?.bottom !== undefined,
      click: () => { const bounds = window.getBounds(); apply({ x: bounds.x, y: undefined, bottom: bounds.y + bounds.height,
        displayId: screen.getDisplayMatching(bounds).id }); } },
    { label: "停靠位置", submenu: edges.map(([label, edge]) => ({
      label, type: "radio", checked: placement?.bottom === undefined && placement?.edge === edge, click: () => apply({ edge, x: undefined, y: undefined, bottom: undefined }),
    })) },
    { label: "胶囊宽度", submenu: [360, 450, 560].map(width => ({
      label: width + " 像素", type: "radio", checked: !placement?.compact && (placement?.width ?? 360) === width, click: () => apply({ width, compact: false }),
    })) },
    { label: "放置屏幕", submenu: [
      {label: "跟随当前屏幕", type: "radio", checked: placement?.displayId === undefined, click: () => apply({ displayId: undefined, x: undefined, y: undefined, bottom: undefined })},
      ...screen.getAllDisplays().map((display, index) => ({
        label: display.label || "屏幕 " + (index + 1), type: "radio" as const, checked: placement?.displayId === display.id,
        click: () => apply({ displayId: display.id, x: undefined, y: undefined, bottom: undefined }),
      })),
    ] },
  ]).popup({ window });
}

function openDesktopCardMenu(window: BrowserWindow) {
  Menu.buildFromTemplate([{ label: "移动卡片到显示器", submenu: screen.getAllDisplays().map((display, index) => ({
    label: display.label || "屏幕 " + (index + 1),
    enabled: !window.isFullScreen(),
    click: () => {
      const area = display.workArea;
      const current = window.getBounds();
      const width = Math.min(current.width, area.width);
      const height = Math.min(current.height, area.height);
      window.setBounds({ width, height, x: area.x + Math.round((area.width - width) / 2),
        y: area.y + Math.round((area.height - height) / 2) });
    },
  })) }]).popup({ window });
}

export function restoreTaskbarInline(mainWindow: BrowserWindow) {
  if (process.platform === "win32" && settings.get("taskbarInlineEnabled", true) && !getCompanion("taskbar-inline"))
    toggleCompanion("taskbar-inline", mainWindow);
}

export function toggleCompanion(kind: CompanionKind, mainWindow: BrowserWindow) {
  const current = getCompanion(kind);
  if (kind === "taskbar-inline" && process.platform === "win32") {
    try { settings.set("taskbarInlineEnabled", !current); } catch { /* Honor the toggle in this session. */ }
  }
  if (current) {
    current.close();
    return;
  }

  const isInline = kind === "taskbar-inline";
  if (isInline && process.platform !== "win32") return;
  const isCard = kind === "desktop-card";
  if (!isCard && !isInline) capsuleExpanded = !capsuleClickThrough();
  const saved = isCard ? settings.get("desktopCard") : undefined;
  const display = saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)
    ? screen.getDisplayMatching({ x: saved.x, y: saved.y, width: 370, height: 192 })
    : screen.getDisplayMatching(mainWindow.getBounds());
  const area = display.workArea;
  const width = Math.min(370, area.width);
  const height = Math.min(192, area.height);
  const x = Math.max(area.x, Math.min(saved?.x ?? area.x + area.width - width - 16, area.x + area.width - width));
  const y = Math.max(area.y, Math.min(saved?.y ?? area.y + area.height - height - 16, area.y + area.height - height));
  const window = new BrowserWindow({
    title: isInline ? "Biu Taskbar Inline" : isCard ? "Biu Desktop Card" : "Biu Taskbar Capsule",
    focusable: !isInline,
    ...(isInline ? { thickFrame: false, hasShadow: false, backgroundColor: "#00000000" } : {}),
    ...(isCard ? { width, height, x, y } : capsuleBounds(capsuleDisplay(display))),
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    skipTaskbar: true,
    alwaysOnTop: saved?.pinned ?? true,
    webPreferences: {
      preload: path.join(directory, "preload.cjs"),
      webSecurity: true,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: isDev,
    },
  });
  windows.set(kind, window);
  if (!isInline && !isCard && capsuleClickThrough()) window.setIgnoreMouseEvents(true);
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", event => event.preventDefault());
  if (isInline) {
    window.setAlwaysOnTop(true, "pop-up-menu");
    stateOfInline = "checking";
    let ready = false;
    let validAt = 0;
    let previous = "";
    const hide = () => { dismissPanel(); if (!window.isDestroyed()) window.hide(); previous = ""; };
    const stop = watchTaskbar((snapshot, reason) => {
      if (window.isDestroyed()) return;
      const primary = screen.getPrimaryDisplay();
      const gap = taskbarGap(snapshot, primary.scaleFactor, preferredWidth);
      if (!gap || !ready) { stateOfInline = !ready ? "checking" : snapshot ? "no-gap" : reason ?? "unavailable"; hide(); return; }
      const near = screen.screenToDipPoint({x:gap.x,y:gap.y});
      const far = screen.screenToDipPoint({x:gap.x+gap.width,y:gap.y+gap.height});
      const b = primary.bounds;
      const bounds={x:near.x,y:near.y,width:far.x-near.x,height:far.y-near.y};
      if (bounds.width<138 || near.x<b.x || near.y<b.y || far.x>b.x+b.width || far.y>b.y+b.height) {
        stateOfInline = "bounds";
        hide();
        return;
      }
      if (process.argv.includes("--biu-offline-smoke")) (globalThis as typeof globalThis & { __biuTaskbarEvidence?: unknown }).__biuTaskbarEvidence = { snapshot, gap, bounds };
      validAt=Date.now();
      const key=JSON.stringify(bounds);
      if (key!==previous) {
        hide();
        window.setBounds(bounds);
        notifyPanel(window, false, bounds.y >= primary.workArea.y + primary.workArea.height / 2);
        previous=key;
      }
      // Windows can round or clamp window dimensions differently from the requested DIP rectangle.
      // Never reveal the actual window if that causes it to touch icons or leave the taskbar.
      const actual = window.getBounds();
      const start = screen.dipToScreenPoint({x:actual.x,y:actual.y});
      const end = screen.dipToScreenPoint({x:actual.x+actual.width,y:actual.y+actual.height});
      const bar = snapshot!.bar;
      if (actual.height < 36 || start.x < bar.x || start.y < bar.y || end.x > bar.x+bar.width ||
        end.y > bar.y+bar.height || snapshot!.occupied.some(r=>
          end.x > r.x-6 && start.x < r.x+r.width+6 && end.y > r.y && start.y < r.y+r.height)) {
        stateOfInline = "bounds";
        hide();
        return;
      }
      if (!window.isVisible()) window.showInactive();
      window.moveTop(); // Keep the verified gap window above the taskbar after native taskbar activation.
      stateOfInline = window.isVisible() || process.argv.includes("--biu-offline-smoke") ? "active" : "not-visible";
    });
    const stale=setInterval(()=>{if(previous && Date.now()-validAt>2000){stateOfInline="timeout";hide();}},250);
    screen.on("display-added", hide);
    screen.on("display-removed", hide);
    screen.on("display-metrics-changed", hide);
    const notifyTheme = () => window.webContents.send("window:taskbar-theme", nativeTheme.shouldUseDarkColorsForSystemIntegratedUI);
      nativeTheme.on("updated", notifyTheme);
      window.once("ready-to-show",() => { ready=true; notifyTheme(); });
    window.once("closed",() => {
      dismissPanel();
      stateOfInline = "off"; stop();clearInterval(stale);
      nativeTheme.removeListener("updated", notifyTheme);
      screen.removeListener("display-added", hide);
      screen.removeListener("display-removed", hide);
      screen.removeListener("display-metrics-changed", hide);
      windows.delete(kind);
    });
    void window.loadFile(path.resolve(directory, "../dist/web/index.html"), { query:{inline:"1", taskbarDark:String(nativeTheme.shouldUseDarkColorsForSystemIntegratedUI)},hash:"taskbar-capsule" })
      .catch(()=>{if(!window.isDestroyed())window.close();});
    return;
  }
  window.once("ready-to-show", () => window.showInactive());
  if (isCard) {
    window.webContents.on("context-menu", () => openDesktopCardMenu(window));
    window.on("close", () => {
      const { x, y } = window.getBounds();
      try {
        settings.set("desktopCard", { x, y, pinned: window.isAlwaysOnTop() });
      } catch {
        // A persistence failure should not prevent the window from closing.
      }
    });
  }
  const anchorCapsule = () => {
    if (!window.isDestroyed()) window.setBounds(capsuleBounds(capsuleDisplay(screen.getDisplayMatching(window.getBounds()))));
  };
  if (!isCard) {
    window.webContents.on("context-menu", () => openCapsuleMenu(window, mainWindow));
    // Electron emits will-move only for a manual move, not setBounds reanchoring.
    let dragging = false;
    window.on("will-move", () => { dragging = true; });
    window.on("moved", () => {
      if (!dragging || window.isDestroyed()) return;
      dragging = false;
      const bounds = window.getBounds();
      const { x, y } = bounds;
      const placement = settings.get("capsule");
      const displayId = placement?.displayId === undefined ? undefined : screen.getDisplayMatching(bounds).id;
      try { settings.set("capsule", { ...placement, displayId, x, y, bottom: undefined }); } catch { /* Keep playback usable if storage fails. */ }
      anchorCapsule();
    });
    screen.on("display-added", anchorCapsule);
    screen.on("display-metrics-changed", anchorCapsule);
    screen.on("display-removed", anchorCapsule);
  }
  window.once("closed", () => {
    windows.delete(kind);
    if (!isCard) dragOrigin = undefined;
    if (!isCard) {
      screen.removeListener("display-added", anchorCapsule);
      screen.removeListener("display-metrics-changed", anchorCapsule);
      screen.removeListener("display-removed", anchorCapsule);
    }
  });
  void window.loadFile(path.resolve(directory, "../dist/web/index.html"), { hash: kind }).catch(() => {
    if (!window.isDestroyed()) window.close();
  });
}

export function closeCompanions() {
  for (const window of windows.values()) {
    if (!window.isDestroyed()) window.close();
  }
}
