import {
  defaultTaskbarWidth, minTaskbarWidth, maxTaskbarWidth, defaultTaskbarLayout,
  taskbarControlModes, taskbarSkins, taskbarTextModes, type TaskbarLayout,
} from "@shared/taskbar-layout";
import { TaskbarLine } from "@/components/current-lyric/taskbar-line";
import { useEffect, useState } from "react";
import { toggleCompanionWindow } from "@/common/utils/mini-player";
import { usePlayList } from "@/store/play-list";
import Image from "@/components/image";
import { useCoverHue } from "../taskbar-capsule/cover-accent";
import { TaskbarSurface } from "../taskbar-capsule/inline";
import { useCapsuleAppearance, useCapsuleClickThrough, useTaskbarMaterial } from "../taskbar-capsule/appearance";

export function CapsuleSettings() {
  const { appearance, fontSize, changeAppearance, changeFont, reset } = useCapsuleAppearance();
  const { material, changeMaterial, colour, changeColour, options, changeOptions } = useTaskbarMaterial();
  const { layout } = options;
  const changeLayout = (patch: Partial<TaskbarLayout>) => changeOptions({ layout: { ...layout, ...patch } });
  const [longPreview, setLongPreview] = useState(false);
  const [sampleTime, setSampleTime] = useState(0);
  const track = usePlayList(state => state.getPlayItem());
  const cover = track?.pageCover || track?.cover;
  const hue = useCoverHue(cover, options.coverTint);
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
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="rounded-lg border px-3 py-1.5 text-sm"
            aria-pressed={inline !== "off"} onClick={() => void toggleCompanionWindow("taskbar-inline").then(readInline)}>
            {inline === "off" ? "开启任务栏内歌词（实验）" : "关闭任务栏内歌词"}
          </button>
          <p className="text-default-500 text-sm" role="status" aria-label="任务栏内歌词状态">{inlineMessage[inline] ?? inlineMessage.unavailable}</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="任务栏外观预设" className="bg-default-100 flex flex-wrap gap-1 rounded-xl p-1">
            {(Object.keys(taskbarSkins) as TaskbarLayout["skin"][]).map(skin => (
              <button key={skin} type="button" aria-pressed={layout.skin === skin}
                className="text-default-600 aria-pressed:bg-content1 aria-pressed:text-foreground rounded-lg px-3 py-1.5 text-sm aria-pressed:shadow-sm"
                onClick={() => changeLayout({ skin })}>{taskbarSkins[skin]}</button>
            ))}
          </div>
          <button type="button" className="text-primary text-sm" hidden={layout.text === "title"} aria-pressed={longPreview}
            onClick={() => { setLongPreview(!longPreview); setSampleTime(0); }}>
            {longPreview ? "返回短句预览" : "预览长句"}
          </button>
        </div>
        <div aria-label="任务栏歌词实时预览" className="flex flex-wrap gap-2">
          {[true, false].map(dark => (
            <div key={String(dark)} className="min-w-0 flex-1 rounded-xl px-3 py-4"
              style={{ flexBasis: options.width + 24, background: dark ? "#303742" : "#d9e1ec" }}>
              <div className="mx-auto" style={{ maxWidth: options.width }}>
                <TaskbarSurface preview playing dark={dark} hue={cover ? hue : options.coverTint ? 217 : undefined}
                  cover={cover && <Image key={cover} alt="" src={cover} width={28} height={28} removeWrapper />}
                  material={material} colour={colour} options={options}
                  title={track?.pageTitle || track?.title || "潮汐手记"}
                  lyric={<TaskbarLine
                    line={{ time: 0, text: longPreview ? "沿着海岸慢慢走，远处的白帆穿过灯塔和浅蓝色的海湾，向着天边驶去" : "耳边是风，眼前是海" }}
                    translation={longPreview ? "A white sail passes the lighthouse and crosses the pale blue bay toward the horizon." : "Wind in my ears, sea in sight"}
                    mode={layout.text} scroll={layout.scroll} now={sampleTime} end={1000} />}
                  fraction={longPreview && layout.text !== "title" ? sampleTime / 1000 : 0.42} bands={[.32,.65,.94,.48,.76,.36]} />
              </div>
            </div>
          ))}
        </div>
        {longPreview && layout.text !== "title" && (
          <label className="flex items-center gap-3 text-sm">
            拖动预览歌词进度
            <input className="min-w-0 flex-1 accent-primary" type="range" min={0} max={1000} value={sampleTime}
              onChange={event => setSampleTime(Number(event.currentTarget.value))} />
          </label>
        )}
        <div className="grid gap-4 text-sm">
          <label className="flex items-center gap-3">
            期望宽度
            <input type="range" aria-label="任务栏胶囊宽度" min={minTaskbarWidth} max={maxTaskbarWidth}
              step={1} value={options.width} className="min-w-0 max-w-xs flex-1 accent-primary"
              onChange={event => changeOptions({ width: Number(event.currentTarget.value) })} />
            <output className="tabular-nums">{options.width} px</output>
          </label>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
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
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={layout.cover} onChange={event => changeLayout({ cover: event.currentTarget.checked })} />
              显示封面
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={layout.progress} onChange={event => changeLayout({ progress: event.currentTarget.checked })} />
              显示进度条
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={options.spectrum} onChange={event => changeOptions({ spectrum: event.currentTarget.checked })} />
              显示频谱
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={layout.scroll} disabled={layout.text === "title"}
                onChange={event => changeLayout({ scroll: event.currentTarget.checked })} />
              长歌词滚动
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex items-center gap-2">任务栏背景
              <select data-taskbar-material aria-label="任务栏背景" value={material}
                onChange={event => changeMaterial(event.currentTarget.value === "solid" ? "solid" : event.currentTarget.value === "translucent" ? "translucent" : "transparent")}>
                <option value="transparent">透明</option><option value="translucent">半透明</option><option value="solid">纯色</option>
              </select>
            </label>
            <label className="flex items-center gap-2">任务栏歌词颜色
              <select aria-label="任务栏歌词颜色模式" value={colour === "auto" ? "auto" : "custom"}
                onChange={event => changeColour(event.currentTarget.value === "auto" ? "auto" : "#268c80")}>
                <option value="auto">自动跟随系统任务栏</option><option value="custom">自定义</option>
              </select>
              {colour !== "auto" && <input aria-label="任务栏歌词颜色" type="color" value={colour}
                onChange={event => changeColour(event.currentTarget.value)} />}
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={options.coverTint} onChange={event => changeOptions({ coverTint: event.currentTarget.checked })} />
              跟随封面配色
            </label>
          </div>
        </div>
        <div className="text-default-500 space-y-1 text-sm">
          {layout.controls === "always" && <p>空间不足时常驻播控只显示播放和暂停，仍可在展开面板切歌。</p>}
          {options.coverTint && !cover && <p>当前没有封面，预览使用示例蓝色。实际播放时无法取色会使用默认青绿色。</p>}
          {material === "transparent" && (layout.skin === "frost" || layout.skin === "flow") && <p>透明背景会隐藏雾面与流光底色，选择半透明或纯色即可显示。</p>}
          {layout.skin === "vinyl" && !layout.cover && <p>开启显示封面后可看到黑胶效果。</p>}
          {(layout.text === "translated" || layout.text === "bilingual") && <p>仅显示时间戳匹配的已有译文，缺少译文时显示原文。</p>}
          <p>点击{layout.cover ? "封面" : "文字"}展开面板。滚轮调整 Biu 音量，Shift + 滚轮切歌。</p>
          <p>仅支持 Windows 11 主任务栏。空间不足时自动精简布局，无法确认空位时隐藏。</p>
        </div>
        <button type="button" className="text-primary text-sm" onClick={() => {
          changeMaterial("translucent");
          changeColour("auto");
          changeOptions({ layout: defaultTaskbarLayout, size: 13, spectrum: true, coverTint: true, width: defaultTaskbarWidth });
        }}>恢复任务栏默认外观</button>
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
