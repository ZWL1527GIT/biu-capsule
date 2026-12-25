import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { LyricPreferenceControls } from "../src/components/current-lyric/preferences-control";

describe("lyric preference controls", () => {
  let host: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  let store: Record<string, any>;
  let save: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    store = { "BV1-1": { lyrics: "[00:01]original", tLyrics: "[00:01]translation", offset: 200 }, "BV2-2": { offset: 500 } };
    save = vi.fn(async (_: string, next: typeof store) => { store = { ...store, ...next }; });
    (window as any).electron = { getStore: vi.fn(async () => store), setStore: save };
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  it("loads and saves current track offset, preserves lyrics and rehydrates after remount", async () => {
    const changed = vi.fn();
    await act(async () => root.render(<LyricPreferenceControls bvid="BV1" cid="1" onChange={changed}/>));
    expect(host.querySelector("output")?.textContent).toBe("200 ms");
    await act(async () => Array.from(host.querySelectorAll("button")).find(x => x.textContent?.includes("提前"))!.click());
    expect(store["BV1-1"].offset).toBe(300);
    expect(store["BV1-1"].lyrics).toBe("[00:01]original");
    expect(store["BV2-2"].offset).toBe(500);
    expect(changed).toHaveBeenCalledOnce();
    await act(async () => root.render(<LyricPreferenceControls key="new" bvid="BV1" cid="1"/>));
    expect(host.querySelector("output")?.textContent).toBe("300 ms");
  });
  it("disables bilingual for missing source data and persists real bilingual choice", async () => {
    await act(async () => root.render(<LyricPreferenceControls bvid="BV2" cid="2"/>));
    expect(host.querySelector<HTMLOptionElement>('option[value="bilingual"]')?.disabled).toBe(true);
    await act(async () => root.render(<LyricPreferenceControls key="first" bvid="BV1" cid="1"/>));
    const select = host.querySelector("select")!;
    expect(select.options[1].disabled).toBe(false);
    await act(async () => { select.value="bilingual"; select.dispatchEvent(new Event("change", { bubbles:true })); });
    expect(store["BV1-1"].displayMode).toBe("bilingual");
  });
  it("reports failed writes without claiming success", async () => {
    const changed = vi.fn(); save.mockRejectedValue(new Error("disk"));
    await act(async () => root.render(<LyricPreferenceControls bvid="BV1" cid="1" onChange={changed}/>));
    await act(async () => host.querySelector("button")!.click());
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(changed).not.toHaveBeenCalled();
    expect(host.querySelector("output")?.textContent).toBe("200 ms");
  });
});
