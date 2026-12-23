import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { TimedLyrics3D } from "./index";

it("renders actual word changes, seeking, ordinary lines, offsets and empty input", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const container = document.createElement("div");
  const root = createRoot(container);
  const text = "[00:01]<00:01.100>A<00:02.200>B<00:03.000>\n[00:04]plain";
  const render = async (currentTime: number, raw = text, offsetMs = 0) => {
    await act(async () => root.render(<TimedLyrics3D text={raw} currentTime={currentTime} offsetMs={offsetMs} />));
  };
  await render(1);
  expect(container.querySelector('[data-state="active"]')).toBeNull();
  await render(2.2);
  expect(container.querySelector('[data-state="active"]')?.textContent).toBe("B");
  await render(1.1);
  expect(container.querySelector('[data-state="active"]')?.textContent).toBe("A");
  await render(3);
  expect(container.querySelector('[data-state="active"]')?.textContent).toBe("");
  await render(3, text, 1000);
  expect(container.querySelector(".timed-lyrics-3d")?.textContent).toBe("plain");
  expect(container.querySelector("span")).toBeNull();
  const selector = container.querySelector("select")!;
  await act(async () => { selector.value = "aurora"; selector.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(container.querySelector(".lyric-material")?.getAttribute("data-material")).toBe("aurora");
  expect(localStorage.getItem("biu.lyric.material")).toBe("aurora");
  await render(10, "");
  expect(container.textContent).toBe("");
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});
