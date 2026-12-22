import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useBiuSpectrum } from "@/components/audio-waveform/sync";
import { useTaskbarMaterial } from "./appearance";

export function TaskbarInline({ title, lyric, cover, fraction, spectrumEnabled }: {
  title?: string; lyric?: ReactNode; cover?: ReactNode; fraction?: number; spectrumEnabled?: boolean;
}) {
  const { material, colour } = useTaskbarMaterial();
  const [dark, setDark] = useState(() => new URLSearchParams(window.location.search).get("taskbarDark") !== "false");
  useEffect(() => window.electron?.onTaskbarTheme?.(setDark), []);
  const spectrum = useBiuSpectrum(Boolean(title) && !!spectrumEnabled);
  return (
    <section className="taskbar-inline-lyric" aria-label="任务栏内歌词" data-source="biu"
      data-material={material} data-system-dark={dark} data-has-track={Boolean(title)} title={title}
      style={{"--inline-lyric-colour": colour === "auto" ? undefined : colour, "--inline-play-progress": `${Math.round(Math.max(0, Math.min(1, fraction ?? 0))*1000)/10}%`} as CSSProperties}>
      <div className="taskbar-inline-cover" aria-hidden="true">{cover ?? (
        <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M9 17V6l11-2v11M9 17c0 3-6 3-6 0s6-4 6 0zm11-2c0 3-6 3-6 0s6-4 6 0z"/>
        </svg>
      )}</div>
      <div className="taskbar-inline-copy">
        <div className="taskbar-inline-line">{title ? lyric : "暂无播放内容"}</div>
      </div>
      {spectrum?.length === 6 && spectrum.some(value => value > 0) && (
        <span className="taskbar-inline-spectrum" data-taskbar-spectrum aria-hidden="true">
          {spectrum.map((value, index) => <i key={index} style={{height:`${Math.min(1, Math.max(0, value)) * 100}%`}} />)}
        </span>
      )}
    </section>
  );
}
