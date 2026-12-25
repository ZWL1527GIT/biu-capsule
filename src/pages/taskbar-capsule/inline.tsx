import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { RiMusic2Line, RiPauseFill, RiPlayFill, RiSkipBackFill, RiSkipForwardFill } from "@remixicon/react";
import { defaultTaskbarLayout } from "@shared/taskbar-layout";
import { SyncedLyric } from "@/components/current-lyric";
import { useBiuSpectrum } from "@/components/audio-waveform/sync";
import { clampVolume, createWheelGate } from "@/components/capsule-volume/wheel";
import { usePlayState } from "@/pages/mini-player/play-state";
import { sendCompanionCommand } from "@/pages/mini-player/use-companion-sync";
import { useTaskbarMaterial } from "./appearance";
import { coverAccent, useCoverHue } from "./cover-accent";
import "./inline.css";

type SurfaceProps = Pick<ReturnType<typeof useTaskbarMaterial>, "material" | "colour" | "options"> & {
  dark: boolean;
  hue?: number;
  title?: string;
  lyric?: ReactNode;
  cover?: ReactNode;
  fraction: number;
  bands?: number[] | null;
  controls?: ReactNode;
  seek?: ReactNode;
  feedback?: string;
  playing?: boolean;
  preview?: boolean;
};

// Settings uses the exact same surface without opening a playback channel.
export function TaskbarSurface({ dark, hue, material, colour, options, title, lyric, cover, fraction, bands, controls, seek, feedback, playing, preview }: SurfaceProps) {
  const layout = options.layout ?? defaultTaskbarLayout;
  const interactive = Boolean(title && controls) && !preview;
  const panelLabel = "展开或收起歌词面板";
  return (
    <section className="taskbar-inline-lyric" aria-label="任务栏内歌词" data-source="biu"
      data-material={material} data-system-dark={dark} data-has-track={Boolean(title)}
      data-interactive={Boolean(title)} title={title}
      data-skin={layout.skin} data-playing={Boolean(playing)} data-cover={layout.cover}
      data-progress={layout.progress} data-controls={layout.controls} data-feedback={Boolean(feedback)}
      style={{
        ...coverAccent(hue),
        "--inline-lyric-colour": colour === "auto" ? undefined : colour,
        "--inline-size": options.size + "px",
        "--inline-play-progress": Math.round(clampVolume(fraction) * 1000) / 10 + "%",
      } as CSSProperties}>
      {layout.cover && (interactive ? (
        <button type="button" className="taskbar-inline-cover" data-volume={feedback || undefined} aria-label={panelLabel} title={panelLabel}
          onClick={() => void window.electron.toggleTaskbarPanel()}>
          {cover || <RiMusic2Line size={16} />}
        </button>
      ) : <div className="taskbar-inline-cover" aria-hidden="true">{cover || <RiMusic2Line size={16} />}</div>)}
      <div className="taskbar-inline-copy">
        {!layout.cover && interactive && (
          <button type="button" className="taskbar-inline-open" aria-label={panelLabel} title={panelLabel}
            onClick={() => void window.electron.toggleTaskbarPanel()} />
        )}
        <div className="taskbar-inline-line">{title ? layout.text === "title" ? title : lyric : "暂无播放内容"}</div>
        {title && <div className="taskbar-inline-title">{feedback ? "音量 " + feedback : title}</div>}
      </div>
      {options.spectrum && bands?.length === 6 && (
        <span className="taskbar-inline-spectrum" data-taskbar-spectrum aria-hidden="true">
          {bands.map((value, index) => <i key={index} style={{ height: Math.max(2, value * 14) }} />)}
        </span>
      )}
      {layout.controls !== "off" && (preview ? (
        <div className="taskbar-inline-controls" aria-hidden="true">
          <span><RiSkipBackFill size={15} /></span>
          <span><RiPauseFill size={18} /></span>
          <span><RiSkipForwardFill size={15} /></span>
        </div>
      ) : controls)}
      {layout.progress && seek}
    </section>
  );
}

export function TaskbarInline({ cover, fraction }: { cover: ReactNode; fraction: number }) {
  const appearance = useTaskbarMaterial();
  const { title, isPlaying, isMuted, isSingle, duration, volume, playId, lyricTrack, cover: source } = usePlayState();
  const { layout } = appearance.options;
  const hue = useCoverHue(source, appearance.options.coverTint);
  const [dark, setDark] = useState(() => new URLSearchParams(window.location.search).get("taskbarDark") !== "false");
  useEffect(() => {
    const timer = window.setTimeout(() => void window.electron.setTaskbarWidth(appearance.options.width), 100);
    return () => window.clearTimeout(timer);
  }, [appearance.options.width]);
  const spectrumWidth = layout.controls === "always" ? 344 : 284;
  const [wide, setWide] = useState(() => window.innerWidth >= spectrumWidth);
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
  const bands = useBiuSpectrum(Boolean(title) && appearance.options.spectrum && wide && isPlaying && !isMuted && volume > 0);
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
      <TaskbarSurface {...appearance} hue={hue} dark={dark} title={title} cover={cover} playing={isPlaying} fraction={fraction}
        lyric={layout.text !== "title" && <SyncedLyric key={playId} {...lyricTrack} variant="taskbar"
          layout={layout} fallbackTitle={title} />}
        bands={bands} feedback={feedback}
        controls={title && (
          <div className="taskbar-inline-controls">
            <button type="button" title="上一首" aria-label="上一首" disabled={isSingle} onClick={() => sendCompanionCommand("prev")}><RiSkipBackFill size={15} /></button>
            <button type="button" title={isPlaying ? "暂停" : "播放"} aria-label={isPlaying ? "暂停" : "播放"}
              onClick={() => sendCompanionCommand("togglePlay")}>{isPlaying ? <RiPauseFill size={18} /> : <RiPlayFill size={18} />}</button>
            <button type="button" title="下一首" aria-label="下一首" disabled={isSingle} onClick={() => sendCompanionCommand("next")}><RiSkipForwardFill size={15} /></button>
          </div>
        )}
        seek={title && duration > 0 && (
          <input className="taskbar-inline-seek" type="range" min={0} max={duration} step={0.1}
            aria-label="任务栏播放进度" value={clampVolume(fraction) * duration}
            onChange={event => sendCompanionCommand("seek", { currentTime: Number(event.currentTarget.value) })} />
        )}
      />
    </div>
  );
}
