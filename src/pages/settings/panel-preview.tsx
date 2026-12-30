import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { taskbarPanelPlacement } from "@shared/taskbar-layout";
import { TaskbarSurface, type SurfaceProps } from "../taskbar-capsule/inline";
import { TaskbarArtwork } from "../taskbar-capsule/artwork";
import { CapsuleSeek } from "../taskbar-capsule/seek";
import { TaskbarLine } from "@/components/current-lyric/taskbar-line";
import { getPlayModeList } from "@/common/constants/audio";
import { PanelLines } from "@/components/current-lyric/panel-lines";
import { cueIndexAt, type TimedLyricLine } from "@/components/timed-lyrics-3d/timing";
import { PanelFrame } from "../taskbar-capsule/panel";

const samples: [time: number, original: string, translation: string][] = [
  [0, "远处的灯塔亮了起来", "The distant lighthouse lights up"],
  [6000, "耳边是风，眼前是海", "Wind in my ears, sea in sight"],
  [12000, "沿着海岸慢慢走，远处的白帆穿过灯塔和浅蓝色的海湾，向着天边驶去", "A white sail passes the lighthouse and crosses the pale blue bay toward the horizon."],
  [18000, "潮水轻轻漫过脚印", "The tide covers our footprints"],
  [21000, "风起", "Wind rises"],
  [21700, "帆动", "Sails stir"],
  [22300, "浪涌", "Waves swell"],
  [22800, "灯亮", "Lights glow"],
  [23200, "归航", "Homeward"],
  [24000, "最后一艘船靠了岸", "The last boat has come ashore"],
];
const lines = samples.map(([time, text]) => ({
  text, time,
  // Only this demonstration sentence has a word-by-word timeline.
  words: time === 6000 ? ["耳边", "是风，", "眼前", "是海"].map((word, i) => ({
    text: word, time: time + i * 1500,
  })) : undefined,
}));
// Different word boundaries make accidental reuse of the original timeline visible.
const translations = new Map<number, TimedLyricLine>(samples.map(([time, , text]) => [time, {
  text, time,
  words: time === 6000 ? [
    { time: 6200, text: "Wind " },
    { time: 7100, text: "in my ears, " },
    { time: 9400, text: "sea " },
    { time: 10300, text: "in sight" },
    { time: 11700, text: "" },
  ] : undefined,
}]));
const modes = getPlayModeList();
const duration = 30;

type Props = Pick<SurfaceProps, "material" | "colour" | "options" | "hue"> & { cover?: string };

// Both preview themes and the panel share just one simulated clock, with no player channel.
export function PanelPreview({ options, material, colour, hue, cover }: Props) {
  const { motion, layout } = options;
  const [position, setPosition] = useState(7.5);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(.65);
  const [mode, setMode] = useState(0);
  const [panelDark, setPanelDark] = useState<boolean>();
  const [closing, setClosing] = useState(false);
  const [edge, setEdge] = useState<"top" | "bottom">("top");
  const area = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<ReturnType<typeof taskbarPanelPlacement>>();
  useLayoutEffect(() => {
    const host = area.current;
    const surface = slot.current;
    if (!host || !surface) {
      setPlacement(undefined);
      return;
    }
    // Measure before mounting the animated panel so its first frame uses the
    // selected capsule, including when the two themes wrap to separate rows.
    const measure = () => {
      const bounds = host.getBoundingClientRect();
      const rect = surface.getBoundingClientRect();
      setPlacement(taskbarPanelPlacement(bounds.width, rect.left - bounds.left, rect.width));
    };
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [panelDark, options.width]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setPosition(current => ((Math.round(current * 10) + 1) % (duration * 10)) / 10);
    }, 100 / rate);
    return () => window.clearInterval(timer);
  }, [playing, rate]);

  const now = Math.round(position * 1000);
  const index = cueIndexAt(lines, now);
  const line = lines[index];
  const scroll = layout.scroll && motion !== "still";
  const title = "潮汐手记";
  function togglePanel(dark: boolean) {
    if (panelDark === dark && !closing) setClosing(true);
    else {
      if (panelDark !== dark) setPlacement(undefined);
      setClosing(false);
      setPanelDark(dark);
    }
  }
  function action(name: "togglePlayMode" | "togglePlay" | "next" | "prev") {
    if (name === "togglePlay") setPlaying(value => !value);
    if (name === "togglePlayMode") setMode(value => (value + 1) % modes.length);
    if (name === "next" || name === "prev") {
      const step = name === "next" ? 1 : -1;
      setPosition(lines[(index + step + lines.length) % lines.length].time / 1000);
    }
  }

  return (
    <div aria-label="任务栏歌词实时预览" className="flex min-w-0 flex-col gap-3">
      <div className="capsule-preview-toolbar flex flex-wrap items-center gap-3 text-sm">
        <span className="text-default-500">动效预览</span>
        <button type="button" className="capsule-preview-play" onClick={() => action("togglePlay")}>
          {playing ? "暂停演示" : "播放演示"}
        </button>
        <select aria-label="演示倍速" title="演示倍速" className="bg-default-100 rounded-lg px-2 py-1 text-xs"
          value={rate} onChange={event => setRate(Number(event.target.value))}>
          {[.5, 1, 1.5, 2].map(speed => <option value={speed} key={speed}>{speed}×</option>)}
        </select>
        <button type="button" className="text-primary" onClick={() => setPosition(index === 2 ? 7.5 : 12)}>
          {index === 2 ? "预览逐词" : "预览长句"}
        </button>
        <button type="button" className="text-primary" onClick={() => {
          setPanelDark(panelDark ?? true);
          setClosing(false);
          setPosition(20);
          setPlaying(true);
        }}>
          预览快切
        </button>
        <button type="button" className="text-primary" onClick={() => togglePanel(panelDark ?? true)}>
          {panelDark !== undefined && !closing ? "收起面板" : "展开面板"}
        </button>
        <select aria-label="预览任务栏位置" className="bg-default-100 rounded-lg px-2 py-1 text-xs"
          value={edge} onChange={event => setEdge(event.target.value === "bottom" ? "bottom" : "top")}>
          <option value="top">顶部任务栏</option>
          <option value="bottom">底部任务栏</option>
        </select>
      </div>
      <div ref={area} className="flex flex-wrap gap-2" style={{ order: edge === "top" ? 1 : 2 }}>
        {[true, false].map(dark => (
          <div key={String(dark)} className="min-w-0 flex-1 rounded-xl px-3 py-4"
            style={{ flexBasis: options.width + 24, background: dark ? "#303742" : "#d9e1ec" }}>
            <div ref={panelDark === dark ? slot : undefined} className="mx-auto" style={{ maxWidth: options.width }}
              aria-label={dark ? "深色任务栏" : "浅色任务栏"}>
              <TaskbarSurface dark={dark} hue={hue} title={title} playing={playing} rate={rate} edge={edge}
                expanded={panelDark === dark && !closing} onTogglePanel={() => togglePanel(dark)} onAction={action}
                cover={<TaskbarArtwork source={cover} />} material={material} colour={colour} options={options}
                lyric={<TaskbarLine key={line.time} line={line} translation={translations.get(line.time)}
                  mode={layout.text} scroll={scroll} now={now} end={lines[index + 1]?.time ?? duration * 1000} />}
                fraction={position / duration}
                bands={playing && volume > 0 ? [.32,.65,.94,.48,.76,.36].map((level, i) =>
                  level * (.75 + Math.sin(position * 5 + i * 2) * .25)) : null}
                seek={<CapsuleSeek variant="inline" elapsed={position} duration={duration} onSeek={setPosition} />} />
            </div>
            <p className="capsule-preview-caption" style={{ color: dark ? "#b9c1cf" : "#4e596b" }}>{dark ? "深色任务栏" : "浅色任务栏"}</p>
          </div>
        ))}
      </div>
      {panelDark !== undefined && placement && (
        <div className="bg-default-100 rounded-xl py-3" style={{ order: edge === "top" ? 2 : 1, paddingLeft: placement.left, paddingRight: placement.right }}>
          <PanelFrame key={String(panelDark) + motion + edge} preview motion={motion} dark={panelDark} hue={hue} layout={layout}
            currentTime={position} closing={closing} onCollapse={() => setClosing(true)} edge={edge}
            anchor={layout.cover ? placement.anchor + "%" : placement.slotCenter + "px"}
            slotCenter={placement.slotCenter + "px"} slotWidth={placement.slotWidth}
            player={{ title, artist: "面板预览 · 仅演示", cover, duration, hasSnapshot: true, isPlaying: playing, rate, isSingle: false,
              isMuted: false, volume, playMode: modes[mode].value }}
            onSeek={setPosition} onVolume={setVolume} onClose={() => { setPanelDark(undefined); setClosing(false); }} onAction={action}>
            <PanelLines lyrics={lines} layout={{ ...layout, scroll }} now={now} offset={0}
              translations={layout.text === "bilingual" || layout.text === "translated" ? translations : undefined} />
          </PanelFrame>
        </div>
      )}
      <label className="text-default-500 order-3 flex items-center gap-3 text-xs">
        示例进度
        <input aria-label="示例歌词进度" className="min-w-0 flex-1 accent-primary" type="range" min={0} max={duration}
          step={.1} value={position} onChange={event => setPosition(event.currentTarget.valueAsNumber)} />
        <span className="tabular-nums">{Math.floor(position)} / {duration} 秒</span>
      </label>
      <p className="text-default-500 order-4 text-xs">点击胶囊的{layout.cover ? "封面" : "文字"}展开面板。滚轮浏览歌词，点击跳转，4 秒后自动跟随。预览中可用 Tab 聚焦歌词，再用上下键浏览、Enter 跳转或 Esc 返回。预览不影响实际播放。</p>
    </div>
  );
}
