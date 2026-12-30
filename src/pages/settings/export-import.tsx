import React, { useRef, useState } from "react";
import { Button, addToast } from "@heroui/react";
import { useSettings } from "@/store/settings";
import { useCapsuleAppearance, useTaskbarMaterial } from "../taskbar-capsule/appearance";
import { exportSettings, parseSettings, type SettingsBackup } from "./safe-settings-backup";

export default function ImportExport() {
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<SettingsBackup | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const update = useSettings(s => s.update);
  const getSettings = useSettings(s => s.getSettings);
  const { appearance, fontSize, changeAppearance, changeFont } = useCapsuleAppearance();
  const { material, colour, options, changeOptions, changeMaterial, changeColour } = useTaskbarMaterial();
  const save = async () => {
    try {
      setError("");
      const width = await window.electron.capsuleBackupWidth();
      const data = exportSettings(getSettings(), {
        ...appearance, fontSize, width, material, taskbarColour: colour, taskbarLayout: options.layout, taskbarMotion: options.motion,
        taskbarWidth: options.width, taskbarCoverTint: options.coverTint,
        taskbarFontSize: options.size, taskbarSpectrum: options.spectrum,
      });
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url; a.download = "biu-safe-settings.json";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError("无法导出配置");
    }
  };
  const read: React.ChangeEventHandler<HTMLInputElement> = async event => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    setPending(null); setError("");
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 65536) throw new Error("配置文件超过 64 KB");
      setPending(parseSettings(await file.text()));
    } catch (e) { setError(e instanceof Error ? e.message : "无法读取配置"); }
    finally { setBusy(false); }
  };
  const apply = async () => {
    if (!pending || busy) return;
    setBusy(true); setError("");
    try {
      const { settings, capsule } = pending;
      if (capsule?.width !== undefined) await window.electron.capsuleBackupWidth(capsule.width);
      if (capsule) {
        const { background, foreground, opacity, fontSize: font, material: surface, taskbarColour } = capsule;
        if (background !== undefined || foreground !== undefined || opacity !== undefined)
          changeAppearance({ background: background ?? appearance.background, foreground: foreground ?? appearance.foreground, opacity: opacity ?? appearance.opacity });
        if (font !== undefined) changeFont(font);
        const taskbar: Partial<typeof options> = {};
        if (capsule.taskbarLayout !== undefined) taskbar.layout = capsule.taskbarLayout;
        if (capsule.taskbarCoverTint !== undefined) taskbar.coverTint = capsule.taskbarCoverTint;
        if (capsule.taskbarMotion !== undefined) taskbar.motion = capsule.taskbarMotion;
        if (capsule.taskbarWidth !== undefined) taskbar.width = capsule.taskbarWidth;
        if (capsule.taskbarFontSize !== undefined) taskbar.size = capsule.taskbarFontSize;
        if (capsule.taskbarSpectrum !== undefined) taskbar.spectrum = capsule.taskbarSpectrum;
        if (Object.keys(taskbar).length) changeOptions(taskbar);
        if (surface !== undefined) changeMaterial(surface);
        if (taskbarColour !== undefined) changeColour(taskbarColour);
      }
      if (Object.keys(settings).length) update(settings);
      setPending(null);
      addToast({ title: "安全配置已应用", color: "success" });
    } catch { setError("无法应用配置，请重试"); }
    finally { setBusy(false); }
  };
  return <section aria-label="配置导入导出" className="space-y-2">
    <p>备份基础显示偏好、浮动胶囊配色/透明度/字号/宽度及任务栏歌词外观。不会改变任务栏开关、鼠标穿透、窗口位置，也不包含登录、代理、设备、路径或歌单。</p>
    <input ref={input} type="file" accept=".json,application/json" hidden onChange={read} />
    <div className="settings-actions">
      <Button className="settings-button" size="sm" isDisabled={busy} onPress={save}>导出安全配置</Button>
      <Button className="settings-button" size="sm" isDisabled={busy} onPress={() => input.current?.click()}>导入配置</Button>
    </div>
    {error && <p role="alert">{error}</p>}
    {pending && <div role="region" aria-label="配置导入预览">
      <p>仅替换以下设置，其他设置不变：</p>
      <pre className="whitespace-pre-wrap">{JSON.stringify(pending, null, 2)}</pre>
      <div className="settings-actions">
        <Button className="settings-button" isDisabled={busy} onPress={apply}>确认应用配置</Button>
        <Button className="settings-button" isDisabled={busy} onPress={() => setPending(null)}>取消</Button>
      </div>
    </div>}
  </section>;
}
