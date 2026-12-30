import { createImport, type ImportTask, type Lookup, type LookupResult } from "./hydrate";
import { cleanSong, parsePlaylist, type PortableSong } from "./transfer";

// Store only whitelisted rows, never File handles, directory scans or raw API responses.
// Each completed request updates one record. The active id prevents a late reply from
// writing into a different import or resurrecting a discarded one.
const database = "biu-import-draft";
const storeName = "progress";
let connection: Promise<IDBDatabase> | undefined;
function open() {
  if (!connection) {
    connection = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(database, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(storeName);
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); connection = undefined; };
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    });
    void connection.catch(() => { connection = undefined; });
  }
  return connection;
}

async function transaction<T>(mode: IDBTransactionMode, start: (store: IDBObjectStore, done: (value: T) => void) => void) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    let result: T;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error ?? new Error("导入记录已变化"));
    start(tx.objectStore(storeName), value => { result = value; });
  });
}

export function startDraft({ id, songs, invalid }: ImportTask) {
  return transaction<void>("readwrite", store => {
    store.clear();
    if (songs.length) {
      store.put(id, "active");
      store.put({ songs, invalid }, "source");
    }
  });
}

export function updateDraft(id: string, lookup?: Lookup) {
  return transaction<void>("readwrite", store => {
    const active = store.get("active");
    active.onsuccess = () => {
      if (active.result !== id) { store.transaction.abort(); return; }
      if (lookup) store.put({ key: lookup.key, result: lookup.result }, "item:" + lookup.key);
      else store.clear();
    };
  });
}

function restoredRow(original: PortableSong, value: unknown) {
  const row = cleanSong(value);
  if (row?.kind === "video" && original.kind === "video" && row.bvid === original.bvid &&
    row.cid && (original.cid ? row.cid === original.cid : row.totalPage === 1)) return row;
  if (row?.kind === "audio" && original.kind === "audio" && row.sid === original.sid) return row;
}

export async function readDraft() {
  const data = await transaction<{
    id: string;
    source: { songs: PortableSong[]; invalid: number };
    items: { key: string; result: LookupResult }[];
  }>("readonly", (store, done) => {
    const id = store.get("active");
    const source = store.get("source");
    const items = store.getAll(IDBKeyRange.bound("item:", "item:\uffff"));
    items.onsuccess = () => done({ id: id.result, source: source.result, items: items.result });
  });
  if (!data.id) return;
  const { songs, invalid } = parsePlaylist(JSON.stringify({ format: "biu-playlist", version: 2, songs: data.source.songs }));
  if (invalid || !Number.isSafeInteger(data.source.invalid) || data.source.invalid < 0) throw new Error("导入记录损坏");
  const task = createImport(songs, data.source.invalid, data.id);
  const saved = new Map(data.items.map(item => [item.key, item.result]));
  for (const lookup of task.lookups) {
    const result = saved.get(lookup.key);
    if (!result) continue;
    if (result.failed) {
      lookup.result = { failed: true, attempts: Number.isSafeInteger(result.attempts) && result.attempts > 0 ? result.attempts : 1 };
      continue;
    }
    if (!Array.isArray(result.rows) || result.rows.length !== lookup.indices.length) continue;
    const rows = lookup.indices.map((index, i) =>
      result.rows[i] === null ? null : restoredRow(songs[index], result.rows[i]));
    if (!rows.includes(undefined)) lookup.result = { failed: false, rows: rows.map(row => row ?? null) };
  }
  return task;
}
