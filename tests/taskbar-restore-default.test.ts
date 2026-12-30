import { afterEach, expect, it, vi } from 'vitest';
const state = vi.hoisted(() => ({ enabled: undefined as boolean | undefined, create:vi.fn(), write:vi.fn() }));
vi.mock('electron-store', () => ({ default: class {
  get(key: string, fallback?: unknown) { return key === 'taskbarInlineEnabled' ? state.enabled ?? fallback : undefined; }
  set(...args: unknown[]) { state.write(...args); }
} }));
vi.mock('electron-is-dev', () => ({default:false}));
vi.mock('../electron/utils', () => ({getUserDataPath:() => 'unused-mocked-path'}));
vi.mock('../electron/windows/taskbar-probe', () => ({watchTaskbar:vi.fn()}));
vi.mock('electron', () => ({ BrowserWindow: class { constructor() { state.create(); throw new Error('test-window-requested'); } }, Menu:{}, nativeTheme:{},
  screen:{getAllDisplays:() => [],getDisplayMatching:() => ({bounds:{x:0,y:0,width:1920,height:1080},workArea:{x:0,y:0,width:1920,height:1040}})} }));
afterEach(() => { vi.restoreAllMocks(); });
for (const [platform, enabled, opens] of [['win32',undefined,true],['win32',false,false],['win32',true,true],['linux',undefined,false],['darwin',true,false]] as const) {
  it(`restore platform=${platform}, saved=${enabled} requests window=${opens}`, async () => {
    vi.resetModules(); state.enabled = enabled; state.create.mockClear(); state.write.mockClear();
    vi.spyOn(process,'platform','get').mockReturnValue(platform);
    const { restoreTaskbarInline } = await import('../electron/windows/companion');
    const restore = () => restoreTaskbarInline({getBounds:() => ({x:0,y:0,width:800,height:600})} as any);
    if (opens) expect(restore).toThrow('test-window-requested'); else restore();
    expect(state.create).toHaveBeenCalledTimes(opens ? 1 : 0);
    if (!opens) expect(state.write).not.toHaveBeenCalled();
  });
}
