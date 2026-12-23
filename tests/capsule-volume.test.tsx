import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CapsuleVolume } from "../src/components/capsule-volume";
import { clampVolume, createWheelGate } from "../src/components/capsule-volume/wheel";

describe("capsule wheel policy", () => {
  it("clamps invalid/boundary volume", () => {
    expect([NaN, Infinity, -1, .5, 2].map(clampVolume)).toEqual([0, 0, 0, .5, 1]);
  });
  it("rate limits tracks separately and ignores zoom/modifier gestures", () => {
    const gate = createWheelGate();
    const event = { deltaY: 100, shiftKey: true, ctrlKey: false, altKey: false, metaKey: false };
    expect(gate(event, 0)).toBe("next");
    expect(gate(event, 599)).toBeNull();
    expect(gate({ ...event, deltaY: -1 }, 600)).toBe("previous");
    expect(gate({ ...event, shiftKey: false }, 610)).toBe("quieter");
    expect(gate({ ...event, shiftKey: false }, 620)).toBeNull();
    expect(gate({ ...event, ctrlKey: true }, 2000)).toBeNull();
    expect(gate({ ...event, deltaY: 0 }, 2000)).toBeNull();
  });
});

describe("capsule volume", () => {
  let container: HTMLDivElement;
  let root: ReturnType<typeof createRoot>;
  beforeEach(() => {
    (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); });
  const wheel = (target: Element, options: WheelEventInit = {}) => {
    const event = new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true, ...options });
    act(() => target.dispatchEvent(event)); return event;
  };
  it("shows native volume and restricts wheel handling to its own area", () => {
    const change = vi.fn();
    act(() => root.render(<CapsuleVolume volume={.5} onVolumeChange={change} />));
    expect(container.querySelector("input")?.value).toBe("50");
    expect(wheel(container).defaultPrevented).toBe(false);
    expect(change).not.toHaveBeenCalled();
    expect(wheel(container.firstElementChild!).defaultPrevented).toBe(true);
    expect(change).toHaveBeenCalledWith(.55);
  });
  it("uses updated controlled props and clamps maximum", () => {
    const change = vi.fn();
    act(() => root.render(<CapsuleVolume volume={.2} onVolumeChange={change} />));
    act(() => root.render(<CapsuleVolume volume={1} onVolumeChange={change} />));
    wheel(container.firstElementChild!); expect(change).toHaveBeenCalledWith(1);
  });
  it("shows muted output and lets volume adjustment request unmute", () => {
    const change = vi.fn();
    act(() => root.render(<CapsuleVolume volume={.8} isMuted onVolumeChange={change} />));
    expect(container.querySelector("input")?.value).toBe("0");
    wheel(container.firstElementChild!); expect(change).toHaveBeenCalledWith(.05);
  });
  it("debounces skip gestures without changing volume", () => {
    const next = vi.fn(), change = vi.fn();
    act(() => root.render(<CapsuleVolume volume={.8} onVolumeChange={change} onNext={next} />));
    wheel(container.firstElementChild!, { deltaY: 100, shiftKey: true });
    wheel(container.firstElementChild!, { deltaY: 100, shiftKey: true });
    expect(next).toHaveBeenCalledTimes(1); expect(change).not.toHaveBeenCalled();
  });
  it("ignores disabled, unavailable skips and zoom", () => {
    const change = vi.fn();
    act(() => root.render(<CapsuleVolume volume={.5} disabled onVolumeChange={change} />));
    expect(wheel(container.firstElementChild!).defaultPrevented).toBe(false);
    act(() => root.render(<CapsuleVolume volume={.5} onVolumeChange={change} />));
    expect(wheel(container.firstElementChild!, { shiftKey: true }).defaultPrevented).toBe(false);
    expect(wheel(container.firstElementChild!, { ctrlKey: true }).defaultPrevented).toBe(false);
    expect(change).not.toHaveBeenCalled();
  });
});
