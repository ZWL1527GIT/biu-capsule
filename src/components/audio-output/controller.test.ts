import { describe, it, expect, vi } from "vitest";
import { createAudioOutput } from "./controller";
function setup() {
  let devices = [{ kind: "audiooutput", deviceId: "speaker", label: "Speaker" }] as MediaDeviceInfo[];
  let changed: () => void = () => {};
  const media = { enumerateDevices: vi.fn(async () => devices), addEventListener: vi.fn((_type, fn) => { changed = fn; }), removeEventListener: vi.fn() };
  const sink = { setSinkId: vi.fn(async (_id: string) => {}) };
  const controller = createAudioOutput(sink, media as unknown as MediaDevices);
  return { controller, sink, media, change: (next: MediaDeviceInfo[]) => { devices = next; changed(); } };
}
describe("Biu audio output", () => {
  it("enumerates only output and switches the supplied Biu element", async () => {
    const x = setup(); await x.controller.refresh(); await x.controller.select("speaker");
    expect(x.sink.setSinkId).toHaveBeenCalledWith("speaker"); expect(x.controller.getSnapshot().selected).toBe("speaker");
  });
  it("falls back to system default when selected device disappears", async () => {
    const x = setup(); await x.controller.refresh(); await x.controller.select("speaker"); x.change([]); await x.controller.refresh();
    expect(x.sink.setSinkId).toHaveBeenLastCalledWith(""); expect(x.controller.getSnapshot().selected).toBe("");
  });
  it("keeps previous selection on denied permission", async () => {
    const x = setup(); await x.controller.refresh(); x.sink.setSinkId.mockRejectedValueOnce(new Error("NotAllowedError")); await x.controller.select("speaker");
    expect(x.controller.getSnapshot().selected).toBe(""); expect(x.controller.getSnapshot().error).not.toBe("");
  });
  it("does not enumerate or request permission when unsupported", async () => {
    const media = { enumerateDevices: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), getUserMedia: vi.fn() };
    const c = createAudioOutput({}, media as unknown as MediaDevices); await c.refresh(); await c.select("");
    expect(c.getSnapshot().supported).toBe(false); expect(media.enumerateDevices).not.toHaveBeenCalled(); expect(media.getUserMedia).not.toHaveBeenCalled();
  });
  it("rejects stale IDs and removes devicechange listener", async () => {
    const x = setup(); await x.controller.refresh(); await x.controller.select("missing"); expect(x.sink.setSinkId).not.toHaveBeenCalled(); x.controller.dispose(); expect(x.media.removeEventListener).toHaveBeenCalledWith("devicechange", expect.any(Function));
  });
  it("serializes switches to prevent late promises overwriting newer choice", async () => {
    const x = setup(); await x.controller.refresh(); await Promise.all([x.controller.select("speaker"), x.controller.select("")]);
    expect(x.sink.setSinkId.mock.calls.map(c => c[0])).toEqual(["speaker", ""]); expect(x.controller.getSnapshot().selected).toBe("");
  });
});
