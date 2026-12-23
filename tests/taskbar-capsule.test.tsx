import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CapsuleView } from "../src/pages/taskbar-capsule/view";

describe("taskbar capsule view", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  const commands = { onPrevious: vi.fn(), onTogglePlay: vi.fn(), onNext: vi.fn(), onClose: vi.fn() };
  beforeEach(() => {
    localStorage.clear();
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });
  const button = (name: string) => container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  it("disables playback until a track exists but keeps close available", () => {
    act(() => root.render(<CapsuleView isPlaying={false} {...commands} />));
    expect(container.textContent).toContain("暂无播放内容");
    expect(button("播放").disabled).toBe(true);
    expect(button("上一首").disabled).toBe(true);
    expect(button("下一首").disabled).toBe(true);
    expect(button("关闭胶囊").disabled).toBe(false);
  });
  it("renders real supplied lyric and dispatches exactly one command per click", () => {
    act(() => root.render(<CapsuleView title="示例歌曲" lyric={<span>当前歌词</span>} isPlaying {...commands} />));
    expect(container.textContent).toContain("当前歌词");
    act(() => {
      button("暂停").click();
      button("上一首").click();
      button("下一首").click();
      button("关闭胶囊").click();
    });
    for (const callback of Object.values(commands)) expect(callback).toHaveBeenCalledTimes(1);
  });
  it("orders controls, title and lyrics, preserving title without lyrics", () => {
    const title = "清明雨上";
    const longLyric = "很长的歌词".repeat(20);
    act(() => root.render(<CapsuleView title={title} lyric={<span>{longLyric}</span>} isPlaying {...commands} />));
    const copy = container.querySelector(".taskbar-capsule-copy")!;
    expect(copy.firstElementChild?.className).toBe("taskbar-capsule-title");
    expect(copy.lastElementChild?.textContent).toBe(longLyric);
    expect(copy.firstElementChild?.textContent).toBe(title);
    act(() => root.render(<CapsuleView title={title} isPlaying {...commands} />));
    expect(copy.lastElementChild?.textContent).toBe(title);
    expect(copy.firstElementChild?.textContent).toBe(title);
  });

  it("dispatches compact-cover playback without a second player", () => {
    act(() => root.render(<CapsuleView isPlaying={false} {...commands} />));
    const compact = () => container.querySelector<HTMLButtonElement>(".taskbar-capsule-compact-play")!;
    expect(compact().getAttribute("aria-disabled")).toBe("true");
    act(() => compact().click());
    expect(commands.onTogglePlay).not.toHaveBeenCalled();
    act(() => root.render(<CapsuleView title="track" cover={<span>art</span>} isPlaying={false} {...commands} />));
    expect(compact().textContent).toBe("art");
    act(() => compact().click());
    expect(commands.onTogglePlay).toHaveBeenCalledOnce();
  });

  it("switches play label and disallows skipping a single track", () => {
    act(() => root.render(<CapsuleView title="单曲" isPlaying={false} isSingle {...commands} />));
    expect(button("播放").disabled).toBe(false);
    expect(button("上一首").disabled).toBe(true);
    expect(button("下一首").disabled).toBe(true);
    act(() => button("上一首").click());
    expect(commands.onPrevious).not.toHaveBeenCalled();
  });
  it("keeps opening details for 12 seconds then fades before native collapse", () => {
    vi.useFakeTimers();
    const resize = vi.fn();
    act(() => root.render(<CapsuleView title="track" isPlaying onDetailsChange={resize} {...commands} />));
    const section = container.querySelector("section")!;
    act(() => vi.advanceTimersByTime(11999));
    expect(section.dataset.expanded).toBe("true");
    act(() => vi.advanceTimersByTime(1));
    expect(section.dataset.expanded).toBe("false");
    expect(resize).toHaveBeenLastCalledWith(true);
    act(() => vi.advanceTimersByTime(450));
    expect(resize).toHaveBeenLastCalledWith(false);
    expect(container.querySelector(".taskbar-capsule-controls")?.hasAttribute("hidden")).toBe(true);
    expect(container.querySelector(".taskbar-capsule-title")?.hasAttribute("hidden")).toBe(true);
    expect(container.querySelector(".taskbar-capsule-lyric")?.textContent).toBe("track");
  });
  it("holds details on hover and restores them after collapse", () => {
    vi.useFakeTimers();
    const resize = vi.fn();
    act(() => root.render(<CapsuleView title="track" isPlaying onDetailsChange={resize} {...commands} />));
    const section = container.querySelector("section")!;
    act(() => section.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
    act(() => vi.advanceTimersByTime(13000));
    expect(section.dataset.expanded).toBe("true");
    act(() => section.dispatchEvent(new MouseEvent("mouseout", { bubbles: true })));
    expect(section.dataset.expanded).toBe("false");
    act(() => vi.advanceTimersByTime(450));
    expect(resize).toHaveBeenLastCalledWith(false);
    act(() => section.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })));
    expect(resize).toHaveBeenLastCalledWith(true);
  });
  it("keeps the rows open during keyboard interaction", () => {
    vi.useFakeTimers();
    act(() => root.render(<CapsuleView title="track" isPlaying {...commands} />));
    const section = container.querySelector("section")!;
    act(() => container.querySelector<HTMLButtonElement>(".taskbar-capsule-controls button")!.focus());
    act(() => vi.advanceTimersByTime(13000));
    expect(section.dataset.expanded).toBe("true");
    act(() => (document.activeElement as HTMLElement).blur());
    expect(section.dataset.expanded).toBe("false");
  });

  it("does not let an initial native mouseleave cancel the opening preview", () => {
    vi.useFakeTimers();
    act(() => root.render(<CapsuleView title="track" isPlaying {...commands} />));
    const section = container.querySelector("section")!;
    act(() => section.dispatchEvent(new MouseEvent("mouseout", {bubbles:true})));
    act(() => vi.advanceTimersByTime(11999));
    expect(section.dataset.expanded).toBe("true");
    act(() => vi.advanceTimersByTime(1));
    expect(section.dataset.expanded).toBe("false");
  });

  it("adjusts only lyrics, persists the choice and resets it", () => {
    act(() => root.render(<CapsuleView title="track" isPlaying {...commands} />));
    act(() => Array.from(container.querySelectorAll("button")).find(item => item.textContent === "外观")!.click());
    act(() => button("放大歌词").click());
    expect(localStorage.getItem("biu-capsule-font-size")).toBe("20");
    expect(container.querySelector("section")!.style.getPropertyValue("--capsule-lyric-size")).toBe("20px");
    act(() => button("缩小歌词").click());
    expect(localStorage.getItem("biu-capsule-font-size")).toBe("18");
    act(() => button("放大歌词").click());
    act(() => button("重置歌词字号").click());
    expect(localStorage.getItem("biu-capsule-font-size")).toBe("18");
  });

});
