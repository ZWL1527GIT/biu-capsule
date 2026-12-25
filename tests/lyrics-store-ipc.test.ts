// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { registerStoreHandlers } from "../electron/ipc/store";
import { channel } from "../electron/ipc/channel";
import { StoreNameMap } from "@shared/store";
const fixture = vi.hoisted(() => ({ handlers: new Map<string, Function>(), set: vi.fn() }));
vi.mock("electron", () => ({ ipcMain: { handle: (name: string, fn: Function) => fixture.handlers.set(name, fn) } }));
vi.mock("electron-log", () => ({ default: { warn: vi.fn(), error: vi.fn() } }));
vi.mock("../electron/store", () => ({ lyricsCacheStore: { set: fixture.set }, appSettingsStore: {}, shortcutKeyStore: {}, userStore: {} }));
beforeEach(() => { fixture.handlers.clear(); registerStoreHandlers(); });
it("propagates lyric-cache write failure through the real IPC handler", async () => {
  fixture.set.mockImplementationOnce(() => { throw new Error("fixture disk failure"); });
  await expect(fixture.handlers.get(channel.store.set)!(undefined, StoreNameMap.LyricsCache, { "fixture-1": { offset: 100 } })).rejects.toThrow("Unable to save lyric preferences");
});
it("accepts an individual lyric patch without replacing other entries", async () => {
  const patch = { "fixture-1": { offset: 100 } };
  await expect(fixture.handlers.get(channel.store.set)!(undefined, StoreNameMap.LyricsCache, patch)).resolves.toBeUndefined();
  expect(fixture.set).toHaveBeenCalledWith(patch);
});