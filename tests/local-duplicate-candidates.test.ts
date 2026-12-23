import { expect, it } from "vitest";
import { findDuplicateCandidates } from "../src/pages/local-music/duplicates";
it("only flags distinct same-metadata paths, not repeated scans or different sizes", () => {
 const a={id:"a",path:"/a/a.mp3",title:"Song",size:10,format:"mp3"};
 expect([...findDuplicateCandidates([a,a])]).toEqual([]);
 expect([...findDuplicateCandidates([a,{...a,id:"b",path:"/b/a.mp3"},{...a,id:"c",path:"/c/a.mp3",size:11}])]).toEqual(["a","b"]);
});
