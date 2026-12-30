import { BrowserWindow, ipcMain } from "electron";

import { createMiniPlayer, destroyMiniPlayer, miniPlayer } from "../mini-player";
import { lyricsCacheStore } from "../store";
import { validTaskbarWidth } from "../../shared/taskbar-layout";
import { panelCloseRequest, setPanelScrubbing, setTaskbarWidth, toggleTaskbarPanel, getCompanion, toggleCompanion, setCapsuleDetails, dragCapsule, capsuleClickThrough, capsuleBackupWidth, taskbarInlineStatus } from "../windows/companion";
import { channel } from "./channel";
import type { IpcHandlerProps } from "./types";

export function registerWindowHandlers({ getMainWindow }: IpcHandlerProps) {
  ipcMain.on(channel.window.minimize, event => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.minimize();
  });

  ipcMain.on(channel.window.toggleMaximize, event => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) {
      if (win.isMaximized()) {
        win.unmaximize();
      } else {
        win.maximize();
      }
    }
  });

  ipcMain.on(channel.window.close, event => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.close();
  });

  ipcMain.handle(channel.window.isMaximized, event => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return win?.isMaximized() ?? false;
  });

  ipcMain.handle(channel.window.isFullScreen, event => {
    const win = BrowserWindow.fromWebContents(event.sender);
    return win?.isFullScreen() ?? false;
  });

  ipcMain.handle(channel.window.toggleMini, () => {
    const mainWindow = getMainWindow?.();
    if (miniPlayer && !miniPlayer.isDestroyed()) {
      destroyMiniPlayer();
      mainWindow?.show();
    } else {
      mainWindow?.hide();
      createMiniPlayer();
    }
  });

  ipcMain.handle(channel.window.toggleCompanion, (event, kind: unknown) => {
    const mainWindow = getMainWindow();
    if (!mainWindow) return;
    if (event.sender !== mainWindow.webContents) return;
    if (kind !== "desktop-card" && kind !== "taskbar-capsule" && kind !== "taskbar-inline") return;
    if ((kind === "taskbar-capsule" || kind === "taskbar-inline") && process.platform !== "win32") return;
    toggleCompanion(kind, mainWindow);
  });

  ipcMain.handle(channel.window.taskbarWidth, (event, width: unknown) => {
    if (event.sender !== getCompanion("taskbar-inline")?.webContents || event.senderFrame !== event.sender.mainFrame) return;
    if (validTaskbarWidth(width)) setTaskbarWidth(width);
  });
  ipcMain.on(channel.window.taskbarPanelClose, (event, phase: unknown, closeId: unknown) => {
    if (event.senderFrame === event.sender.mainFrame) panelCloseRequest(event.sender, phase, closeId);
  });
  ipcMain.on(channel.window.taskbarPanelScrubbing, (event, active: unknown) => {
    if (event.senderFrame === event.sender.mainFrame && typeof active === "boolean") setPanelScrubbing(event.sender, active);
  });
  ipcMain.handle(channel.window.toggleTaskbarPanel, event => {
    const anchor = getCompanion("taskbar-inline");
    if (!anchor || event.sender !== anchor.webContents || event.senderFrame !== event.sender.mainFrame) return;
    toggleTaskbarPanel(anchor);
  });
  ipcMain.handle(channel.window.taskbarInlineStatus, event => event.sender === getMainWindow()?.webContents ? taskbarInlineStatus() : "off");
  ipcMain.handle(channel.window.capsuleBackupWidth, (event, width?: unknown) => {
    if (event.sender !== getMainWindow()?.webContents || event.senderFrame !== event.sender.mainFrame)
      throw new Error("Only the main settings window can access the capsule width");
    if (width === undefined) return capsuleBackupWidth();
    if (typeof width !== "number" || !Number.isInteger(width) || width < 340 || width > 900)
      throw new Error("Invalid capsule width");
    return capsuleBackupWidth(width);
  });
  ipcMain.handle(channel.window.capsuleClickThrough, (event, next?: unknown) => {
    if (event.sender !== getMainWindow()?.webContents &&
      (next !== undefined || event.sender !== getCompanion("taskbar-capsule")?.webContents)) return false;
    return capsuleClickThrough(typeof next === "boolean" ? next : undefined);
  });
  ipcMain.on(channel.window.capsuleDrag, (event, phase: unknown, dx: unknown, dy: unknown, resize?: unknown) => {
    const capsule = getCompanion("taskbar-capsule");
    if (!capsule || event.sender !== capsule.webContents) return;
    if (phase !== "start" && phase !== "move" && phase !== "end") return;
    if (typeof dx !== "number" || typeof dy !== "number" || !Number.isFinite(dx) || !Number.isFinite(dy) ||
      Math.abs(dx) > 100000 || Math.abs(dy) > 100000) return;
    dragCapsule(phase, dx, dy, resize === true);
  });

  ipcMain.handle(channel.window.capsuleDetails, (event, expanded: unknown) => {
    const capsule = getCompanion("taskbar-capsule");
    if (capsule && event.sender === capsule.webContents && typeof expanded === "boolean") setCapsuleDetails(expanded);
  });

  ipcMain.handle(channel.window.cardPinned, (event, next?: unknown) => {
    const card = getCompanion("desktop-card");
    if (!card || event.sender !== card.webContents) return false;
    if (typeof next === "boolean") card.setAlwaysOnTop(next);
    return card.isAlwaysOnTop();
  });

  ipcMain.handle(channel.window.importCardLyrics, (event, key: unknown, lyrics: unknown) => {
    const card = getCompanion("desktop-card");
    if (!card || event.sender !== card.webContents) return false;
    if (typeof key !== "string" || !/^BV[A-Za-z0-9]+-\d+$/.test(key)) return false;
    if (typeof lyrics !== "string" || !lyrics.trim() || lyrics.length > 256 * 1024) return false;
    const previous = lyricsCacheStore.get(key);
    lyricsCacheStore.set(key, { ...previous, tLyrics: undefined, lyrics });
    return true;
  });

  ipcMain.on(channel.window.toggleDevTools, event => {
    const win = BrowserWindow.fromWebContents(event.sender);
    win?.webContents.toggleDevTools();
  });
}
