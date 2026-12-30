import { useEffect, useState, useSyncExternalStore } from "react";
import { createBiuSpectrumReader } from "./index";

const channelName = "biu-taskbar-spectrum";
const interval = 160;
const expiry = 700;

export function isSpectrum(value: unknown): value is number[] {
  return Array.isArray(value) && value.length === 6 &&
    value.every(x => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1) &&
    value.some(Boolean);
}

export function usePublishBiuSpectrum() {
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(channelName);
    const reader = createBiuSpectrumReader();
    let last = -Infinity;
    let timer: ReturnType<typeof setTimeout>;
    channel.onmessage = ({ data }) => {
      if (data !== "sample" || performance.now() - last < interval * 0.8) return;
      last = performance.now();
      clearTimeout(timer);
      timer = setTimeout(reader.dispose, expiry);
      channel.postMessage({ spectrum: reader.read() });
    };
    return () => {
      channel.close();
      clearTimeout(timer);
      reader.dispose();
    };
  }, []);
}

function observeVisibility(notify: () => void) {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
}

const isVisible = () => !document.hidden;

export function useBiuSpectrum(enabled: boolean) {
  // Only suspend the requesting window. The player may be minimized while the
  // taskbar is visible and still needs fresh samples.
  const visible = useSyncExternalStore(observeVisibility, isVisible, () => false);
  const active = enabled && visible;
  const [spectrum, setSpectrum] = useState<number[] | null>(null);
  useEffect(() => {
    setSpectrum(null);
    if (!active || typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(channelName);
    let timeout: ReturnType<typeof setTimeout>;
    channel.onmessage = ({ data }) => {
      if (!data || !("spectrum" in Object(data))) return;
      setSpectrum(isSpectrum(data.spectrum) ? data.spectrum : null);
      clearTimeout(timeout);
      timeout = setTimeout(() => setSpectrum(null), expiry);
    };
    const request = () => channel.postMessage("sample");
    request();
    const sampler = setInterval(request, interval);
    return () => {
      channel.close();
      clearInterval(sampler);
      clearTimeout(timeout);
    };
  }, [active]);
  return active ? spectrum : null;
}
