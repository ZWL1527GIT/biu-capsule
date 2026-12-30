import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { FOCUS_SCENES } from './scenes';
import './style.css';

export interface FocusModeProps { title?: string; artist?: string; playing?: boolean; rate?: number; lyric?: ReactNode; controls?: ReactNode; onClose?: () => void; }
export function FocusMode({ title, artist, playing = true, rate = 1, lyric, controls, onClose }: FocusModeProps) {
  const [sceneId, setSceneId] = useState(FOCUS_SCENES[0].id);
  const [reduced, setReduced] = useState(false);
  const [systemReduced, setSystemReduced] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState('');
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => setSystemReduced(media.matches);
    const visibility = () => setHidden(document.hidden);
    const screen = () => setFullscreen(document.fullscreenElement === root.current);
    motion();
    media.addEventListener('change', motion);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('fullscreenchange', screen);
    return () => {
      media.removeEventListener('change', motion);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('fullscreenchange', screen);
    };
  }, []);
  const toggleFullscreen = async () => {
    setError('');
    try {
      if (document.fullscreenElement === root.current) await document.exitFullscreen();
      else if (root.current?.requestFullscreen) await root.current.requestFullscreen();
      else setError('当前窗口不支持全屏，可继续使用窗口模式。');
    } catch { setError('无法进入全屏，可继续使用窗口模式。'); }
  };
  const scene = FOCUS_SCENES.find(item => item.id === sceneId) ?? FOCUS_SCENES[0];
  const style = { '--focus-base':scene.colors[0], '--focus-a':scene.colors[1], '--focus-b':scene.colors[2], '--lyric-rate':rate } as CSSProperties;
  const still = reduced || systemReduced;
  return <section ref={root} className="focus-mode" aria-label="动态光影专注模式"
    data-paused={!playing || hidden || still} data-static={still} data-motion={still ? 'still' : 'depth'} style={style}>
    <div className={`focus-light focus-light-${scene.geometry}`} aria-hidden="true"><i/><i/><i/></div>
    <div className="focus-shade" aria-hidden="true"/>
    <header className="focus-toolbar">
      <label>光影场景 <select aria-label="光影场景" value={scene.id} onChange={e => setSceneId(e.target.value)}>{FOCUS_SCENES.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label><input type="checkbox" checked={reduced} onChange={e => setReduced(e.target.checked)}/> 减弱动态</label>
      <button type="button" onClick={toggleFullscreen}>{fullscreen ? '退出全屏' : '全屏'}</button>
      {onClose && <button type="button" onClick={onClose} aria-label="关闭专注模式">关闭</button>}
    </header>
    <div className="focus-song"><h1>{title || '等待播放'}</h1>{artist && <p>{artist}</p>}</div>
    <div className="focus-lyrics">{lyric ?? <p className="focus-empty">让音乐填满此刻</p>}</div>
    <footer className="focus-controls">{controls}</footer>
    {error && <p className="focus-error" role="status">{error}</p>}
  </section>;
}
export default FocusMode;
