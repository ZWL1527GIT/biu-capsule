import { useEffect, useRef, type CSSProperties } from "react";
import { clampVolume, createWheelGate } from "./wheel";
import "./style.css";

export interface CapsuleVolumeProps {
  volume: number;
  isMuted?: boolean;
  onVolumeChange: (volume: number) => void;
  onPrevious?: () => void;
  onNext?: () => void;
  disabled?: boolean;
}

/** Controlled Biu-only volume. Never reads or changes the OS mixer. */
export function CapsuleVolume(props: CapsuleVolumeProps) {
  const element = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  latest.current = props;
  const effective = props.isMuted ? 0 : clampVolume(props.volume);
  const percent = Math.round(effective * 100);
  useEffect(() => {
    const node = element.current;
    if (!node) return;
    const gate = createWheelGate();
    const wheel = (event: WheelEvent) => {
      const p = latest.current;
      if (p.disabled || event.ctrlKey || event.altKey || event.metaKey || !event.deltaY) return;
      if (event.shiftKey && !(event.deltaY > 0 ? p.onNext : p.onPrevious)) return;
      event.preventDefault();
      event.stopPropagation();
      const action = gate(event, performance.now());
      if (action === "next") p.onNext?.();
      else if (action === "previous") p.onPrevious?.();
      else if (action) p.onVolumeChange(clampVolume((p.isMuted ? 0 : p.volume) + (action === "louder" ? 0.05 : -0.05)));
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, []);
  return (
    <div ref={element} className="capsule-volume" data-muted={props.isMuted || undefined}
      title="Biu 音量：滚轮调节，Shift + 滚轮切歌" style={{ "--capsule-volume": `${percent}%` } as CSSProperties}>
      <span className="capsule-volume-water" aria-hidden="true" />
      <span className="capsule-volume-value" aria-hidden="true">{percent}</span>
      <input className="capsule-volume-input" type="range" min="0" max="100" step="5"
        aria-label="Biu 音量" aria-valuetext={`${percent}%${props.isMuted ? "，静音" : ""}`}
        value={percent} disabled={props.disabled}
        onChange={event => props.onVolumeChange(Number(event.currentTarget.value) / 100)} />
    </div>
  );
}
