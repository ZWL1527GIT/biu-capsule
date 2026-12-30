import { useEffect, useState } from "react";

const key = "biu.lyric.material";
export const materials = { light: "柔光", water: "水纹", aurora: "极光" };
export type StageMaterial = keyof typeof materials;
const normalize = (value: string | null): StageMaterial =>
  value === "water" || value === "aurora" ? value : "light";

function readMaterial() {
  try { return normalize(localStorage.getItem(key)); }
  catch { return "light" as const; }
}

export function useStageMaterial(preview = false) {
  const [material, setMaterial] = useState<StageMaterial>(readMaterial);
  useEffect(() => {
    if (preview) return;
    const sync = (event: StorageEvent) => {
      if (event.key === key || event.key === null) setMaterial(normalize(event.newValue));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [preview]);
  function changeMaterial(value: string) {
    const next = normalize(value);
    setMaterial(next);
    if (!preview) {
      try { localStorage.setItem(key, next); } catch { /* Keep the selection for this window. */ }
    }
  }
  return { material, changeMaterial };
}
