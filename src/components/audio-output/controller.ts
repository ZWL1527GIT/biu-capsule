export type OutputDevice = { deviceId: string; label: string };
type Sink = { setSinkId?: (id: string) => Promise<void> };
type Devices = Pick<MediaDevices, "enumerateDevices" | "addEventListener" | "removeEventListener">;
export type OutputState = { devices: OutputDevice[]; selected: string; supported: boolean; busy: boolean; error: string };

/** Routes only Biu's audio element. Never requests capture permission. */
export function createAudioOutput(sink: Sink, media?: Devices) {
  let state: OutputState = { devices: [], selected: "", supported: Boolean(sink.setSinkId && media?.enumerateDevices), busy: false, error: "" };
  const listeners = new Set<() => void>();
  let queue = Promise.resolve();
  let disposed = false;
  const update = (patch: Partial<OutputState>) => { if (!disposed) { state = { ...state, ...patch }; listeners.forEach(fn => fn()); } };
  const serialize = (fn: () => Promise<void>) => { queue = queue.then(fn, fn); return queue; };
  const refresh = () => serialize(async () => {
    if (!state.supported || disposed) return;
    update({ busy: true, error: "" });
    try {
      const all = await media!.enumerateDevices();
      const devices = all.filter(d => d.kind === "audiooutput" && d.deviceId && d.deviceId !== "default")
        .map((d, i) => ({ deviceId: d.deviceId, label: d.label || `音频设备 ${i + 1}` }));
      update({ devices });
      if (state.selected && !devices.some(d => d.deviceId === state.selected)) {
        await sink.setSinkId!("");
        update({ selected: "", error: "原输出设备已不可用，已回到系统默认。" });
      }
    } catch { update({ error: "无法读取输出设备或切回默认设备，请检查系统设备后重试。" }); }
    finally { update({ busy: false }); }
  });
  const select = (id: string) => serialize(async () => {
    if (!state.supported || disposed) return;
    if (id && !state.devices.some(d => d.deviceId === id)) { update({ error: "设备已不可用，请刷新列表。" }); return; }
    update({ busy: true, error: "" });
    try { await sink.setSinkId!(id); update({ selected: id }); }
    catch { update({ error: "切换失败：设备可能未获授权或已断开，仍保留原输出设置。" }); }
    finally { update({ busy: false }); }
  });
  const change = () => { void refresh(); };
  if (state.supported) media!.addEventListener("devicechange", change);
  return { getSnapshot: () => state, subscribe: (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, refresh, select,
    dispose: () => { disposed = true; media?.removeEventListener("devicechange", change); listeners.clear(); } };
}
export type AudioOutputController = ReturnType<typeof createAudioOutput>;
let active: AudioOutputController | undefined;
export function bindAudioOutput(audio: HTMLAudioElement) {
  active?.dispose();
  active = createAudioOutput(audio, navigator.mediaDevices);
  return active;
}
export function getAudioOutput() { return active; }
