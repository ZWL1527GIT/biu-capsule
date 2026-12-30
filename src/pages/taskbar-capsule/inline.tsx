import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { RiMusic2Line, RiPauseFill, RiPlayFill, RiSkipBackFill, RiSkipForwardFill } from "@remixicon/react";
import { defaultTaskbarLayout } from "@shared/taskbar-layout";
import { SyncedLyric } from "@/components/current-lyric";
import { useBiuSpectrum } from "@/components/audio-waveform/sync";
import { clampVolume, createWheelGate } from "@/components/capsule-volume/wheel";
import { usePlayState } from "@/pages/mini-player/play-state";
import { seekCompanion, sendCompanionCommand } from "@/pages/mini-player/use-companion-sync";
import { useTaskbarMaterial } from "./appearance";
import { coverAccent, useCoverHue } from "./cover-accent";
import { CapsuleSeek } from "./seek";
import "./inline.css";

const silentBands = [0, 0, 0, 0, 0, 0];

export type SurfaceProps = Pick<ReturnType<typeof useTaskbarMaterial>, "material" | "colour" | "options"> & {
  dark: boolean;
  hue?: number;
  title?: string;
  syncing?: boolean;
  lyric?: ReactNode;
  cover?: ReactNode;
  fraction: number;
  bands?: number[] | null;
  single?: boolean;
  onAction: (action: "prev" | "next" | "togglePlay") => void;
  onTogglePanel: () => void;
  expanded: boolean;
  edge: "top" | "bottom";
  seek?: ReactNode;
  feedback?: string;
  playing?: boolean;
  rate?: number;
};

// Settings uses the exact same surface without opening a playback channel.
export function TaskbarSurface({ dark, hue, material, colour, options, title, syncing, lyric, cover, fraction, bands, onAction, onTogglePanel, expanded, edge, single, seek, feedback, playing, rate }: SurfaceProps) {
  const layout = options.layout ?? defaultTaskbarLayout;
  const interactive = Boolean(title);
  const emptyText = syncing ? "正在同步播放状态…" : "暂无播放内容";
  const spectrum = interactive && options.spectrum && options.motion !== "still";
  const levels = bands?.length === 6 ? bands : silentBands;
  const panelLabel = expanded ? "收起歌词面板" : "展开歌词面板";
  return (
    <section className="taskbar-inline-lyric" aria-label="任务栏内歌词" data-source="biu"
      data-material={material} data-system-dark={dark} data-has-track={Boolean(title)}
      data-interactive={interactive} data-edge={edge} data-expanded={expanded} aria-description={title}
      data-spectrum={spectrum}
      data-motion={options.motion} data-skin={layout.skin} data-playing={Boolean(playing)} data-cover={layout.cover}
      data-progress={layout.progress} data-controls={layout.controls} data-feedback={Boolean(feedback)}
      style={{
        ...coverAccent(hue),
        "--lyric-rate": rate,
        "--inline-lyric-colour": colour === "auto" ? undefined : colour,
        "--inline-size": options.size + "px",
        "--inline-play-progress": Math.round(clampVolume(fraction) * 1000) / 10 + "%",
      } as CSSProperties}>
      {layout.cover && (interactive ? (
        <button type="button" className="taskbar-inline-cover" data-volume={feedback || undefined} aria-label={panelLabel} title={panelLabel}
          aria-expanded={expanded} onClick={onTogglePanel}>
          {cover || <RiMusic2Line size={16} />}
        </button>
      ) : <div className="taskbar-inline-cover" aria-hidden="true">{cover || <RiMusic2Line size={16} />}</div>)}
      <div className="taskbar-inline-copy">
        {!layout.cover && interactive && (
          <button type="button" className="taskbar-inline-open" aria-label={panelLabel} title={panelLabel}
            aria-expanded={expanded} onClick={onTogglePanel} />
        )}
        <div className="taskbar-inline-line" key={layout.text === "title" ? title : undefined}>
          {title ? layout.text === "title" ? title : lyric : emptyText}
        </div>
        {title && <div className="taskbar-inline-title">{feedback ? "音量 " + feedback : title}</div>}
      </div>
      {spectrum && (
        <span className="taskbar-inline-spectrum" data-silent={levels === silentBands}
          data-taskbar-spectrum={levels !== silentBands || undefined} aria-hidden="true">
          {levels.map((value, index) => <i key={index} style={{ transform: `scaleY(${Math.max(.14, value)})` }} />)}
        </span>
      )}
      {layout.controls !== "off" && interactive && (
        <div className="taskbar-inline-controls">
          <button type="button" title="上一首" aria-label="上一首" disabled={single} onClick={() => onAction("prev")}><RiSkipBackFill size={15} /></button>
          <button type="button" title={playing ? "暂停" : "播放"} aria-label={playing ? "暂停" : "播放"}
            onClick={() => onAction("togglePlay")}>{playing ? <RiPauseFill size={18} /> : <RiPlayFill size={18} />}</button>
          <button type="button" title="下一首" aria-label="下一首" disabled={single} onClick={() => onAction("next")}><RiSkipForwardFill size={15} /></button>
        </div>
      )}
      {layout.progress && (seek || (title && <div className="inline-scrub" aria-hidden="true" />))}
    </section>
  );
}

export function TaskbarInline({ cover, fraction }: { cover: ReactNode; fraction: number }) {
  const appearance = useTaskbarMaterial();
  const { title, hasSnapshot, isPlaying, rate, isMuted, isSingle, duration, volume, playId, lyricTrack, cover: source } = usePlayState();
  const { layout } = appearance.options;
  const still = appearance.motion === "still";
  const hue = useCoverHue(source, appearance.options.coverTint, appearance.motion);
  const [dark, setDark] = useState(() => new URLSearchParams(window.location.search).get("taskbarDark") !== "false");
  useEffect(() => {
    const timer = window.setTimeout(() => void window.electron.setTaskbarWidth(appearance.options.width), 100);
    return () => window.clearTimeout(timer);
  }, [appearance.options.width]);
  const spectrumWidth = layout.controls === "always" ? 344 : 284;
  const [wide, setWide] = useState(() => window.innerWidth >= spectrumWidth);
  const [panel, setPanel] = useState<{ expanded: boolean; edge: "top" | "bottom" }>({ expanded: false, edge: "bottom" });
  useEffect(() => window.electron?.onTaskbarPanelState?.((expanded, edge) => setPanel({ expanded, edge })), []);
  const [feedback, setFeedback] = useState("");
  const [gate] = useState(createWheelGate);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => window.electron?.onTaskbarTheme?.(setDark), []);
  useEffect(() => {
    const resize = () => setWide(window.innerWidth >= spectrumWidth);
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [spectrumWidth]);
  useEffect(() => {
    setFeedback("");
    return () => clearTimeout(timer.current);
  }, [playId]);
  const bands = useBiuSpectrum(!still && Boolean(title) && appearance.options.spectrum && wide && isPlaying && !isMuted && volume > 0);
  return (
    <div className="taskbar-live" onWheel={event => {
      if (!title) return;
      const action = gate(event, performance.now());
      if (!action) return;
      if (action === "previous" || action === "next") {
        if (!isSingle) sendCompanionCommand(action === "previous" ? "prev" : "next");
        return;
      }
      const next = clampVolume((isMuted ? 0 : volume) + (action === "louder" ? 0.05 : -0.05));
      sendCompanionCommand("volume", { volume: next });
      setFeedback(Math.round(next * 100) + "%");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setFeedback(""), 1000);
    }}>
      <TaskbarSurface {...appearance} options={{ ...appearance.options, motion: appearance.motion }} hue={hue} dark={dark} title={title} cover={cover} playing={isPlaying} fraction={fraction}
        lyric={layout.text !== "title" && <SyncedLyric key={playId} {...lyricTrack} variant="taskbar"
          layout={still ? { ...layout, scroll: false } : layout} fallbackTitle={title} />}
        syncing={!hasSnapshot} bands={bands} feedback={feedback} rate={rate}
        {...panel} single={isSingle} onTogglePanel={() => void window.electron.toggleTaskbarPanel()}
        onAction={action => sendCompanionCommand(action)}
        seek={title && duration > 0 && (
          <CapsuleSeek key={JSON.stringify([playId, lyricTrack?.cid])} variant="inline" elapsed={fraction * duration} duration={duration}
            onSeek={currentTime => seekCompanion(currentTime, playId, lyricTrack?.cid)} />
        )}
      />
    </div>
  );
}
