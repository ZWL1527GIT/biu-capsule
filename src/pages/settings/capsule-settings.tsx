import {
  minTaskbarWidth, maxTaskbarWidth,
  taskbarMotionModes, taskbarControlModes, taskbarSkins, taskbarTextModes, type TaskbarLayout,
} from "@shared/taskbar-layout";
import { useEffect, useState } from "react";
import { toggleCompanionWindow } from "@/common/utils/mini-player";
import { usePlayList } from "@/store/play-list";
import { useCoverHue } from "../taskbar-capsule/cover-accent";
import { PanelPreview } from "./panel-preview";
import { useCapsuleAppearance, useCapsuleClickThrough, useTaskbarMaterial } from "../taskbar-capsule/appearance";
import "./capsule-settings.css";

export function CapsuleSettings() {
  const { appearance, fontSize, changeAppearance, changeFont, reset } = useCapsuleAppearance();
  const { material, changeMaterial, colour, changeColour, options, motion, changeOptions, resetTaskbar } = useTaskbarMaterial();
  const { layout } = options;
  const changeLayout = (patch: Partial<TaskbarLayout>) => changeOptions({ layout: { ...layout, ...patch } });
  const track = usePlayList(state => state.getPlayItem());
  const cover = track?.pageCover || track?.cover;
  const hue = useCoverHue(cover, options.coverTint, motion);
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
    <section aria-label="歌词胶囊设置" className="capsule-settings">
      <section className="capsule-card capsule-taskbar-card" aria-labelledby="taskbar-settings-title">
        <div className="capsule-card-header">
          <h2 id="taskbar-settings-title">任务栏歌词</h2>
          <div className="capsule-status" data-state={inline}>
            <p className="text-default-500 text-sm" role="status" aria-label="任务栏内歌词状态">{inlineMessage[inline] ?? inlineMessage.unavailable}</p>
            <button type="button" className="rounded-lg border px-3 py-1.5 text-sm"
              aria-pressed={inline !== "off"} onClick={() => void toggleCompanionWindow("taskbar-inline").then(readInline)}>
              {inline === "off" ? "开启任务栏内歌词（实验）" : "关闭任务栏内歌词"}
            </button>
          </div>
        </div>
        <div className="capsule-top-controls">
          <div className="capsule-style-row">
            <div role="group" aria-label="任务栏外观预设" className="bg-default-100 flex flex-wrap gap-1 rounded-xl p-1">
              {(Object.keys(taskbarSkins) as TaskbarLayout["skin"][]).map(skin => (
                <button key={skin} type="button" aria-pressed={layout.skin === skin}
                  className="text-default-600 aria-pressed:bg-content1 aria-pressed:text-foreground rounded-lg px-3 py-1.5 text-sm aria-pressed:shadow-sm"
                  onClick={() => changeLayout({ skin })}>{taskbarSkins[skin]}</button>
              ))}
            </div>
          </div>
          <div className="capsule-motion-row">
            <span>任务栏动效</span>
            <div role="group" aria-label="任务栏动效" className="bg-default-100 flex rounded-xl p-1">
              {(Object.keys(taskbarMotionModes) as (keyof typeof taskbarMotionModes)[]).map(motion => (
                <button key={motion} type="button" aria-pressed={options.motion === motion}
                  className="text-default-600 aria-pressed:bg-content1 aria-pressed:text-foreground rounded-lg px-3 py-1.5 aria-pressed:shadow-sm"
                  onClick={() => changeOptions({ motion })}>{taskbarMotionModes[motion]}</button>
              ))}
            </div>
            <span className="text-default-500 text-xs motion-reduce:hidden">
              {options.motion === "depth" ? "封面展开，歌词沿弧面换行" : options.motion === "soft" ? "平缓换行，关闭循环装饰动画" : "即时切换，暂停滚动和装饰动画"}
            </span>
            <span className="text-default-500 hidden text-xs motion-reduce:inline">系统已开启减少动态效果，当前使用静态显示。</span>
          </div>
        </div>
        <div className="capsule-preview-stage">
          <PanelPreview options={{ ...options, motion }} material={material} colour={colour}
            hue={cover ? hue : options.coverTint ? 187 : undefined} cover={cover} />
          <label className="capsule-width-row">
            期望宽度
            <input type="range" aria-label="任务栏胶囊宽度" min={minTaskbarWidth} max={maxTaskbarWidth}
              step={1} value={options.width} className="min-w-0 max-w-xs flex-1 accent-primary"
              onChange={event => changeOptions({ width: Number(event.currentTarget.value) })} />
            <output className="tabular-nums">{options.width} px</output>
          </label>
        </div>
        <div className="capsule-fields">
          <div className="capsule-select-row">
            <label className="flex items-center gap-2">文字
              <select aria-label="任务栏文字内容" value={layout.text}
                onChange={event => changeLayout({ text: event.currentTarget.value as TaskbarLayout["text"] })}>
                {Object.entries(taskbarTextModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2">播控
              <select aria-label="任务栏播控" value={layout.controls}
                onChange={event => changeLayout({ controls: event.currentTarget.value as TaskbarLayout["controls"] })}>
                {Object.entries(taskbarControlModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2">歌词字号
              <select aria-label="任务栏歌词字号" value={options.size} onChange={event => {
                const size = Number(event.currentTarget.value);
                if (size === 12 || size === 13 || size === 14) changeOptions({ size });
              }}>
                {[12, 13, 14].map(size => <option key={size} value={size}>{size}px</option>)}
              </select>
            </label>
          </div>
          <div className="capsule-toggle-row">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={layout.cover} onChange={event => changeLayout({ cover: event.currentTarget.checked })} />
              显示封面
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={layout.progress} onChange={event => changeLayout({ progress: event.currentTarget.checked })} />
              显示进度条
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={options.spectrum} disabled={motion === "still"}
                onChange={event => changeOptions({ spectrum: event.currentTarget.checked })} />
              显示频谱{motion === "still" && "（静态时隐藏）"}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={layout.scroll} disabled={layout.text === "title" || motion === "still"}
                onChange={event => changeLayout({ scroll: event.currentTarget.checked })} />
              长歌词滚动
            </label>
          </div>
          <div className="capsule-color-row">
            <label className="flex items-center gap-2">任务栏背景
              <select data-taskbar-material aria-label="任务栏背景" value={material}
                onChange={event => changeMaterial(event.currentTarget.value === "solid" ? "solid" : event.currentTarget.value === "translucent" ? "translucent" : "transparent")}>
                <option value="transparent">透明</option><option value="translucent">半透明</option><option value="solid">纯色</option>
              </select>
            </label>
            <div className="capsule-color-field-group">
              <label htmlFor="capsule-taskbar-color-mode">任务栏歌词颜色</label>
              <div className="capsule-color-select">
                <select id="capsule-taskbar-color-mode" aria-label="任务栏歌词颜色模式" value={colour === "auto" ? "auto" : "custom"}
                  onChange={event => changeColour(event.currentTarget.value === "auto" ? "auto" : "#268c80")}>
                  <option value="auto">自动跟随系统任务栏</option><option value="custom">自定义</option>
                </select>
                {colour !== "auto" && <input aria-label="任务栏歌词颜色" type="color" value={colour}
                  onChange={event => changeColour(event.currentTarget.value)} />}
              </div>
            </div>
            <label className="capsule-follow-cover flex items-center gap-2">
              <input type="checkbox" checked={options.coverTint} onChange={event => changeOptions({ coverTint: event.currentTarget.checked })} />
              跟随封面配色
            </label>
          </div>
        </div>
        <div className="capsule-notes">
          <p>桌面卡片和悬浮胶囊也使用这里的动效设置。卡片光场可跟随封面配色，立体模式下随播放流动，暂停时停留在当前位置。</p>
          {layout.controls === "always" && <p>空间不足时常驻播控只显示播放和暂停，仍可在展开面板切歌。</p>}
          {options.coverTint && !cover && <p>当前没有封面，预览使用示例海岸配色。实际播放时无法取色会使用默认青绿色。</p>}
          {material === "transparent" && (layout.skin === "frost" || layout.skin === "flow") && <p>透明背景会隐藏雾面与流光底色，选择半透明或纯色即可显示。</p>}
          {layout.skin === "vinyl" && !layout.cover && <p>开启显示封面后可看到黑胶效果。</p>}
          {(layout.text === "translated" || layout.text === "bilingual") && <p>仅显示时间戳匹配的已有译文，缺少译文时显示原文。</p>}
          <p>点击{layout.cover ? "封面" : "文字"}展开面板，点按歌词跳转到该句。滚轮调整 Biu 音量，Shift + 滚轮切歌。</p>
          <p>仅支持 Windows 11 主任务栏。空间不足时自动精简布局，无法确认空位时隐藏。</p>
        </div>
        <button type="button" className="capsule-reset" onClick={resetTaskbar}>恢复任务栏默认外观</button>
      </section>
      <section className="capsule-card capsule-floating-card" aria-labelledby="floating-settings-title">
        <h2 id="floating-settings-title">浮动歌词胶囊</h2>
        <p>下方外观只影响桌面浮窗，不影响任务栏歌词。</p>
        <div className="capsule-floating-grid">
          <div className="capsule-floating-controls">
            <label className="capsule-click-through">
              <input type="checkbox" checked={clickThrough}
                onChange={event => void window.electron.capsuleClickThrough(event.currentTarget.checked)} />
              鼠标穿透
            </label>
            <p>开启后，点击会穿过胶囊。可在这里关闭，或右键托盘图标选择「恢复歌词胶囊鼠标操作」。</p>
            <div className="capsule-floating-fields">
              <label>背景颜色
                <span className="capsule-color-field">
                  <input aria-label="胶囊背景颜色" type="color" value={appearance.background}
                    onChange={event => changeAppearance({ ...appearance, background: event.currentTarget.value })} />
                  <output>{appearance.background.toUpperCase()}</output>
                </span>
              </label>
              <label>背景不透明度
                <input aria-label="胶囊背景不透明度" type="range" min={20} max={100} value={appearance.opacity}
                  onChange={event => changeAppearance({ ...appearance, opacity: Number(event.currentTarget.value) })} />
                <output>{appearance.opacity}%</output>
              </label>
              <label>浮动胶囊歌词颜色
                <span className="capsule-color-field">
                  <input aria-label="胶囊歌词颜色" type="color" value={appearance.foreground}
                    onChange={event => changeAppearance({ ...appearance, foreground: event.currentTarget.value })} />
                  <output>{appearance.foreground.toUpperCase()}</output>
                </span>
              </label>
              <label>字号
                <select aria-label="胶囊歌词字号" value={fontSize}
                  onChange={event => changeFont(Number(event.currentTarget.value))}>
                  {[16, 18, 20, 22, 24, 26, 28].map(size => <option key={size} value={size}>{size}px</option>)}
                </select>
              </label>
            </div>
            <button type="button" className="capsule-reset" onClick={reset}>恢复浮动胶囊默认外观</button>
          </div>
          <div className="capsule-floating-preview">
            <p className="font-medium">浮动歌词胶囊实时预览</p>
            <div className="capsule-floating-stage">
              <div aria-label="浮动歌词胶囊实时预览" className="capsule-floating-sample"
                style={{ color: appearance.foreground, fontSize,
                  background: `color-mix(in srgb, ${appearance.background} ${appearance.opacity}%, transparent)` }}>
                一行歌词跟着音乐轻轻落在屏幕上
              </div>
            </div>
          </div>
        </div>
      </section>
    </section>
  );
}
