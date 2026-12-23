import { useEffect, useSyncExternalStore } from "react";
import { audio } from "@/store/play-list";
import { bindAudioOutput, getAudioOutput } from "./controller";

export default function AudioOutputSettings() {
  const controller = getAudioOutput() ?? bindAudioOutput(audio);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  useEffect(() => { void controller.refresh(); }, [controller]);
  return <section className="space-y-3 p-4" aria-label="Biu 音频输出">
    <h3 className="text-lg font-semibold">音频输出设备</h3>
    <p className="text-sm text-foreground-500">只更改 Biu 的播放输出，不影响系统或其他播放器。不申请麦克风权限；部分设备可能受浏览器权限限制而不显示。</p>
    {!state.supported ? <p role="status">当前运行环境不支持选择输出设备，将使用系统默认。</p> : <>
      <label className="flex flex-wrap items-center gap-3">输出到
        <select className="rounded-lg bg-content2 p-2" aria-label="音频输出设备" value={state.selected} disabled={state.busy} onChange={e => void controller.select(e.target.value)}>
          <option value="">系统默认</option>
          {state.devices.map(d => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}
        </select>
      </label>
      <button type="button" className="rounded-lg bg-content2 px-3 py-2" disabled={state.busy} onClick={() => void controller.refresh()}>{state.busy ? "处理中…" : "刷新设备"}</button>
      {state.devices.length === 0 && <p className="text-sm">当前仅能使用系统默认设备。</p>}
      {state.error && <p role="status" className="text-sm text-warning">{state.error}</p>}
    </>}
  </section>;
}
