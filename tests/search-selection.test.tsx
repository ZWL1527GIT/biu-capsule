import React,{act} from "react";
import {createRoot} from "react-dom/client";
import {expect,it,vi} from "vitest";
const {search,play,add}=vi.hoisted(()=>({search:vi.fn(),play:vi.fn(),add:vi.fn()}));
vi.mock("@/service/web-interface-search-type",()=>({getWebInterfaceWbiSearchType:search}));
vi.mock("@/service/player-pagelist",()=>({getPlayerPagelist:async()=>({code:0,data:[{cid:1}]})}));
vi.mock("@/store/settings",()=>({useSettings:Object.assign((s:any)=>s({displayMode:"compact"}),{getState:()=>({downloadAudioFormat:"source"})})}));
vi.mock("@/store/play-list",()=>({usePlayList:{getState:()=>({playList:play,addList:add})}}));
vi.mock("@/store/modal",()=>({useModalStore:{getState:()=>({})}}));
vi.mock("../src/pages/search/video-list/search-header",()=>({default:()=>null}));
vi.mock("../src/pages/search/video-list/grid-list",()=>({default:()=>null}));
vi.mock("../src/pages/search/video-list/list",()=>({default:({items,selected,onToggle}:any)=><div>{items.map((item:any)=><input key={item.bvid} aria-label={item.title} type="checkbox" checked={selected.has(item.bvid)} onChange={e=>onToggle(item.bvid,e.target.checked)}/>)}</div>}));
import SearchVideo from "../src/pages/search/video-list";
it("plays and downloads only checked results; a new search clears selection and ignores stale results",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const rows=[{bvid:"BV1234567890",title:"one",pic:"https://example.com/a"},{bvid:"BV1234567891",title:"two",pic:"https://example.com/a"}];
 search.mockResolvedValue({code:0,data:{result:rows,numResults:2}});
 const enqueue=vi.fn();window.electron={getMediaDownloadTaskList:async()=>[],addMediaDownloadTaskList:enqueue} as any;
 const host=document.createElement("div");document.body.append(host);const root=createRoot(host);
 try{
 await act(async()=>root.render(<SearchVideo keyword="a" getScrollElement={()=>null}/>));
 await act(async()=>host.querySelector<HTMLInputElement>('input[aria-label="one"]')!.click());
 expect(play).not.toHaveBeenCalled();
 const button=(text:string)=>Array.from(host.querySelectorAll("button")).find(b=>b.textContent===text)!;
 await act(async()=>button("播放勾选").click());
 expect(play.mock.calls[0][0].map((x:any)=>x.bvid)).toEqual(["BV1234567890"]);
 await act(async()=>button("下载勾选").click());
 expect(enqueue.mock.calls[0][0].map((x:any)=>x.bvid)).toEqual(["BV1234567890"]);
 let resolve:any;search.mockImplementationOnce(()=>new Promise(r=>resolve=r));
 await act(async()=>root.render(<SearchVideo keyword="old" getScrollElement={()=>null}/>));
 await act(async()=>root.render(<SearchVideo keyword="new" getScrollElement={()=>null}/>));
 await act(async()=>resolve({code:0,data:{result:[{...rows[0],title:"STALE"}],numResults:1}}));
 expect(host.textContent).toContain("已选 0 / 2");expect(host.querySelector('input[aria-label="STALE"]')).toBeNull();
 }finally{await act(async()=>root.unmount());host.remove();}
});
