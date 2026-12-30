import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { FocusMode } from '../src/components/focus-mode';
import { FOCUS_SCENES } from '../src/components/focus-mode/scenes';

describe('focus mode', () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let media: EventTarget & { matches: boolean };
  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    media = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal('matchMedia', vi.fn(() => media));
    host = document.createElement('div'); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
  const button = (text: string) => Array.from(host.querySelectorAll('button')).find(b => b.textContent === text || b.getAttribute('aria-label') === text)!;
  it('offers 28 unique original scenes across seven geometry families', () => {
    expect(FOCUS_SCENES).toHaveLength(28);
    expect(new Set(FOCUS_SCENES.map(x => x.id)).size).toBe(28);
    expect(new Set(FOCUS_SCENES.map(x => x.geometry)).size).toBe(7);
    expect(new Set(FOCUS_SCENES.map(x => x.colors.join())).size).toBe(28);
    act(() => root.render(<FocusMode title="Song" lyric={<span>Lyric</span>} controls={<button>Play</button>}/>));
    expect(host.querySelectorAll('option')).toHaveLength(28);
    expect(host.querySelector('.focus-lyrics')?.textContent).toBe('Lyric');
    expect(host.querySelector('.focus-controls')?.textContent).toBe('Play');
    const select = host.querySelector('select')!;
    act(() => { select.value = 'moon-pool'; select.dispatchEvent(new Event('change',{bubbles:true})); });
    expect(host.querySelector('.focus-light-ripple')).not.toBeNull();
  });
  it('pauses scenes for hidden documents, user choice and system reduced motion', () => {
    act(() => root.render(<FocusMode/>));
    const section = host.querySelector('section')!;
    act(() => host.querySelector<HTMLInputElement>('input')!.click());
    expect(section.dataset.paused).toBe('true');
    act(() => host.querySelector<HTMLInputElement>('input')!.click());
    act(() => { media.matches = true; media.dispatchEvent(new Event('change')); });
    expect(section.dataset.paused).toBe('true');
    act(() => { media.matches = false; media.dispatchEvent(new Event('change')); });
    Object.defineProperty(document,'hidden',{ configurable:true, value:true });
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(section.dataset.paused).toBe('true');
    Object.defineProperty(document,'hidden',{ configurable:true, value:false });
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(section.dataset.paused).toBe('false');
  });
  it('enters fullscreen, follows Escape state, and closes only by explicit callback', async () => {
    const close = vi.fn();
    act(() => root.render(<FocusMode onClose={close}/>));
    const section = host.querySelector('section')!;
    const request = vi.fn(async () => { Object.defineProperty(document,'fullscreenElement',{ configurable:true, value:section }); document.dispatchEvent(new Event('fullscreenchange')); });
    section.requestFullscreen = request;
    await act(async () => button('全屏').click());
    expect(request).toHaveBeenCalledOnce(); expect(button('退出全屏')).toBeDefined();
    act(() => { Object.defineProperty(document,'fullscreenElement',{ configurable:true, value:null }); document.dispatchEvent(new Event('fullscreenchange')); });
    expect(button('全屏')).toBeDefined(); expect(close).not.toHaveBeenCalled();
    act(() => button('关闭专注模式').click()); expect(close).toHaveBeenCalledOnce();
  });
  it('handles fullscreen rejection without losing window mode', async () => {
    act(() => root.render(<FocusMode/>));
    host.querySelector('section')!.requestFullscreen = vi.fn().mockRejectedValue(new Error('blocked'));
    await act(async () => button('全屏').click());
    expect(host.querySelector('[role="status"]')?.textContent).toContain('无法进入全屏');
    expect(host.querySelector('select')).not.toBeNull();
  });
});
