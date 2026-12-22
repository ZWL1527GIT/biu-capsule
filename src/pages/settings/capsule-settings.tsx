import { useEffect, useState } from "react";
import { toggleCompanionWindow } from "@/common/utils/mini-player";
import { useCapsuleAppearance, useCapsuleClickThrough, useTaskbarMaterial } from "../taskbar-capsule/appearance";

export function CapsuleSettings() {
  const { appearance, fontSize, changeAppearance, changeFont, reset } = useCapsuleAppearance();
  const { material, changeMaterial, colour, changeColour } = useTaskbarMaterial();
  const clickThrough = useCapsuleClickThrough();
  const [inline,setInline]=useState("off");
  const readInline=()=>window.electron.taskbarInlineStatus().then(setInline).catch(()=>setInline("probe-failed"));
  useEffect(()=>{
    void readInline();
    const timer=setInterval(readInline,600);
    return ()=>clearInterval(timer);
  },[]);
  const inlineMessage: Record<string,string> = {
    off:"已关闭",
    checking:"正在检查任务栏空位…",
    active:"已开启：找到任务栏空位",
    "no-gap":"等待空位：空间不足，歌词暂不显示",
    autohide:"等待：系统任务栏设为自动隐藏",
    fullscreen:"等待：前台全屏覆盖任务栏",
    bounds:"等待：显示器坐标暂不能安全确认",
    unavailable:"等待：系统未提供可验证的任务栏图标位置",
    "not-visible":"找到空位，但 Windows 没有显示歌词窗口",
    timeout:"等待：任务栏探测暂无响应",
    "probe-failed":"当前无法读取任务栏；普通浮窗仍可使用"
  };
  return (
    <section aria-label="歌词胶囊设置" className="space-y-4 py-2">
      <fieldset className="min-w-0 space-y-3 rounded-lg border p-4">
        <legend className="px-2 font-semibold">任务栏歌词</legend>
      <button type="button" className="rounded-lg border px-3 py-1"
        aria-pressed={inline !== "off"} onClick={() => void toggleCompanionWindow("taskbar-inline").then(readInline)}>
        {inline==="off" ? "开启任务栏内歌词（实验）" : "关闭任务栏内歌词"}
      </button>
      <label className="flex items-center gap-2">
        任务栏背景
        <select data-taskbar-material aria-label="任务栏背景" value={material}
          onChange={event => changeMaterial(event.currentTarget.value === "solid" ? "solid" : event.currentTarget.value === "translucent" ? "translucent" : "transparent")}>
          <option value="transparent">透明（Melos 默认）</option><option value="translucent">半透明</option>
          <option value="solid">纯色</option>
        </select>
      </label>
      <label className="flex items-center gap-2">任务栏歌词颜色
        <select aria-label="任务栏歌词颜色模式" value={colour === "auto" ? "auto" : "custom"}
          onChange={event => changeColour(event.currentTarget.value === "auto" ? "auto" : "#181818")}>
          <option value="auto">自动跟随系统任务栏</option>
          <option value="custom">自定义</option>
        </select>
        {colour !== "auto" && <input aria-label="任务栏歌词颜色" type="color" value={colour}
          onChange={event => changeColour(event.currentTarget.value)} />}
      </label>
      <p role="status" aria-label="任务栏内歌词状态">{inlineMessage[inline] ?? inlineMessage.unavailable}</p>
      <p>仅 Windows 11 主任务栏。识别不到图标或空位不足时不会显示；点击歌词不会穿透任务栏。原胶囊不受影响。</p>
      <p>选择「自定义」后会出现选色器。此处只影响 Windows 任务栏。</p>
      </fieldset>
      <fieldset className="min-w-0 space-y-3 rounded-lg border p-4">
        <legend className="px-2 font-semibold">浮动歌词胶囊</legend>
        <p>下方外观只影响桌面浮窗，不影响任务栏歌词。</p>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={clickThrough} onChange={event => void window.electron.capsuleClickThrough(event.currentTarget.checked)} />
        鼠标穿透
      </label>
      <p>开启后，点击会穿过胶囊。可在这里关闭，或右键托盘图标选择「恢复歌词胶囊鼠标操作」。</p>
      <div className="flex flex-wrap items-center gap-4">
        <label>背景颜色 <input aria-label="胶囊背景颜色" type="color" value={appearance.background}
          onChange={event => changeAppearance({...appearance,background:event.currentTarget.value})} /></label>
        <label>背景不透明度 <input aria-label="胶囊背景不透明度" type="range" min={20} max={100} value={appearance.opacity}
          onChange={event => changeAppearance({...appearance,opacity:Number(event.currentTarget.value)})} /> {appearance.opacity}%</label>
        <label>浮动胶囊歌词颜色 <input aria-label="胶囊歌词颜色" type="color" value={appearance.foreground}
          onChange={event => changeAppearance({...appearance,foreground:event.currentTarget.value})}/></label>
        <label>字号 <select aria-label="胶囊歌词字号" value={fontSize} onChange={event => changeFont(Number(event.currentTarget.value))}>
          {[16,18,20,22,24,26,28].map(size => <option key={size} value={size}>{size}px</option>)}
        </select></label>
      </div>
      <p className="font-medium">浮动歌词胶囊实时预览</p>
      <div aria-label="浮动歌词胶囊实时预览" className="rounded-lg border p-5 text-center"
        style={{color:appearance.foreground,fontSize,background:`color-mix(in srgb, ${appearance.background} ${appearance.opacity}%, transparent)`}}>
        一行歌词跟着音乐轻轻落在屏幕上
      </div>
      <button type="button" className="rounded-lg border px-3 py-1" onClick={reset}>恢复浮动胶囊默认外观</button>
      </fieldset>
    </section>
  );
}
