import { createHash } from "node:crypto";
import { open, realpath, lstat } from "node:fs/promises";
import path from "node:path";
export async function verifyLocalDuplicates(items: Array<{id:string;path:string;size:number}>, dirs:string[]) {
 const roots = await Promise.all(dirs.map(d => realpath(d).catch(() => "")));
 const groups = new Map<string,string[]>(); const unknown:string[]=[];
 // Sequential, bounded reads; only direct children of configured library folders.
 for (const item of items.slice(0,500)) {
  try {
   const real=await realpath(item.path);
   if (!roots.includes(path.dirname(real)) || (await lstat(item.path)).isSymbolicLink()) throw Error();
   const handle=await open(real,"r");
   try {
    const before=await handle.stat();
    if(!before.isFile() || before.size !== item.size || before.size > 512*1024*1024) throw Error();
    const hash=createHash("sha256");const buffer=Buffer.alloc(65536);let pos=0;
    while(pos<before.size){const {bytesRead}=await handle.read(buffer,0,Math.min(buffer.length,before.size-pos),pos);if(!bytesRead)throw Error();hash.update(buffer.subarray(0,bytesRead));pos+=bytesRead;}
    const after=await handle.stat();if(after.mtimeMs!==before.mtimeMs || after.size!==before.size)throw Error();
    const key=hash.digest("hex");groups.set(key,[...(groups.get(key)??[]),item.id]);
   } finally {await handle.close();}
  } catch {unknown.push(item.id);}
 }
 unknown.push(...items.slice(500).map(i=>i.id));
 return {groups:[...groups.values()].filter(g=>g.length>1),unknown};
}
