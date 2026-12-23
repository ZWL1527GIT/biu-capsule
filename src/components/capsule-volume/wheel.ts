export const clampVolume = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

/** Local wheel policy: one bounded step per event, with separate track/volume cooldowns. */
export function createWheelGate() {
  let lastVolume = -Infinity;
  let lastTrack = -Infinity;
  return (event: Pick<WheelEvent, "deltaY" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey">, now: number) => {
    if (!Number.isFinite(event.deltaY) || event.deltaY === 0 || event.ctrlKey || event.altKey || event.metaKey) return null;
    if (event.shiftKey) {
      if (now - lastTrack < 600) return null;
      lastTrack = now;
      return event.deltaY > 0 ? "next" : "previous";
    }
    if (now - lastVolume < 80) return null;
    lastVolume = now;
    return event.deltaY > 0 ? "quieter" : "louder";
  };
}
