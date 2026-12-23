/** Metadata-only candidates, never proof of identical audio content. */
export function findDuplicateCandidates(items: Array<{id:string; path:string; title:string; size:number; format:string}>) {
  const groups = new Map<string, Map<string, string>>();
  for (const item of items) {
    if (!Number.isFinite(item.size) || item.size <= 0) continue;
    const key = JSON.stringify([item.title.normalize("NFC").trim().toLowerCase(), item.size, item.format.toLowerCase()]);
    const group = groups.get(key) ?? new Map<string, string>();
    group.set(item.path.replace(/\\/g, "/"), item.id);
    groups.set(key, group);
  }
  return new Set([...groups.values()].filter(g => g.size > 1).flatMap(g => [...g.values()]));
}
