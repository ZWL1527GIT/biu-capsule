import {it,expect} from "vitest";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";import path from "node:path";
import {verifyLocalDuplicates} from "../electron/ipc/local-duplicates";
it("confirms bytes not metadata and denies outside configured roots",async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),"biu-duplicates-"));
 try { const items=await Promise.all(["aaaa","aaaa","bbbb"].map(async(content,n)=>{const p=path.join(dir,n+".mp3");await writeFile(p,content);return {id:String(n),path:p,size:4};}));
 expect(await verifyLocalDuplicates(items,[dir])).toEqual({groups:[["0","1"]],unknown:[]});
 expect((await verifyLocalDuplicates(items,[])).unknown).toHaveLength(3);
 }finally {await rm(dir,{recursive:true,force:true});}
});