import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useTaskbarMaterial } from '../src/pages/taskbar-capsule/appearance';
import { defaultTaskbarOptions } from '../shared/taskbar-layout';
let node: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let current: ReturnType<typeof useTaskbarMaterial>;
function Probe() { current = useTaskbarMaterial(); return null; }
const mount = () => act(() => root.render(<Probe />));
beforeEach(() => {
  localStorage.clear();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  node = document.createElement('div'); root = createRoot(node);
});
afterEach(() => { act(() => root.unmount()); vi.restoreAllMocks(); });
it('uses the screenshot preset with empty storage without writing preferences', () => {
  const write = vi.spyOn(Storage.prototype, 'setItem'); mount();
  expect(current.material).toBe('transparent'); expect(current.colour).toBe('#5f2e76');
  expect(current.options).toEqual(defaultTaskbarOptions);
  expect(current.options).toMatchObject({ size:14, width:300, spectrum:false, coverTint:true,
    motion:'depth', layout:{skin:'classic', text:'original', controls:'always',cover:true,progress:true,scroll:true} });
  expect(write).not.toHaveBeenCalled();
});
it('preserves every existing explicit preference including auto, false, 13px and translucent', () => {
  const saved = { ...defaultTaskbarOptions.layout, controls:'hover', cover:false, progress:false, scroll:false, skin:'vinyl', text:'title' };
  for (const [key, value] of Object.entries({material:'translucent','lyric-colour':'auto',width:'240','font-size':'13',motion:'soft','cover-tint':'false','spectrum-visible':'true',layout:JSON.stringify(saved)})) localStorage.setItem('biu-taskbar-'+key,value);
  mount(); expect(current.material).toBe('translucent'); expect(current.colour).toBe('auto');
  expect(current.options).toEqual({width:240,size:13,motion:'soft',coverTint:false,spectrum:true,layout:saved});
});
it('normalizes corrupt missing settings to the preset', () => {
  for (const key of ['material','lyric-colour','width','font-size','motion','layout','spectrum-visible']) localStorage.setItem('biu-taskbar-'+key,'broken');
  mount(); expect(current.material).toBe('transparent'); expect(current.colour).toBe('#5f2e76'); expect(current.options).toEqual(defaultTaskbarOptions);
});
it('uses the same fallback when storage is unavailable', () => {
  vi.spyOn(Storage.prototype,'getItem').mockImplementation(() => { throw new Error('unavailable'); });
  mount(); expect(current.material).toBe('transparent'); expect(current.colour).toBe('#5f2e76'); expect(current.options).toEqual(defaultTaskbarOptions);
});
it('explicit reset persists the complete preset for the next mount', () => {
  localStorage.setItem('biu-taskbar-lyric-colour','auto'); localStorage.setItem('biu-taskbar-font-size','12');
  mount(); act(() => current.resetTaskbar());
  expect(current.options).toEqual(defaultTaskbarOptions); expect(current.colour).toBe('#5f2e76');
  act(() => root.unmount()); root = createRoot(node); mount();
  expect(current.options).toEqual(defaultTaskbarOptions); expect(current.material).toBe('transparent'); expect(current.colour).toBe('#5f2e76');
});
