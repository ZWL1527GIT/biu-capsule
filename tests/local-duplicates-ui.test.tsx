import React,{act} from "react";
import {createRoot} from "react-dom/client";
import {it,expect,vi} from "vitest";
import Page from "../src/pages/local-music";
const mocks=vi.hoisted(()=>({play:vi.fn(),dirs:["/library"]}));
vi.mock("@/store/settings",()=>({useSettings:(f:any)=>f({localMusicDirs:mocks.dirs,update:vi.fn()})}));
vi.mock("@/store/modal",()=>({useModalStore:()=>({onOpenConfirmModal:vi.fn()})}));
vi.mock("@/store/play-list",()=>{const state={list:[],playId:"",playList:mocks.play};const hook:any=(f:any)=>f(state);hook.getState=()=>state;return {usePlayList:hook};});
vi.mock("@/components/scroll-container",()=>({default:({children}:any)=><div>{children}</div>}));
vi.mock("@/components/icon-button",()=>({default:()=>null}));
vi.mock("@/components/search-button",()=>({default:({onSearch}:any)=><button onClick={()=>onSearch("same")}>search-fixture</button>}));
vi.mock("../src/pages/local-music/item",()=>({default:()=>null}));
vi.mock("@tanstack/react-virtual",()=>({useVirtualizer:()=>({getTotalSize:()=>0,getVirtualItems:()=>[]})}));
vi.mock("@heroui/react",()=>({addToast:vi.fn(),Button:({children,onPress,isLoading}:any)=><button disabled={isLoading} onClick={onPress}>{children}</button>,Select:()=>null,SelectItem:()=>null}));
it("checks only on request, shows paths and unknown limits, and plays filtered rows",async()=>{
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT",true);
 const rows=[{id:"a",path:"/library/a.mp3",title:"same",size:4,format:"mp3",dir:"/library"},{id:"b",path:"/library/b.mp3",title:"same",size:4,format:"mp3",dir:"/library"},{id:"c",path:"/library/c.mp3",title:"other",size:7,format:"mp3",dir:"/library"}];
 const check=vi.fn(async()=>({groups:[["a","b"]],unknown:["c"]}));window.electron={scanLocalMusic:async()=>rows,verifyLocalDuplicates:check} as any;
 const host=document.createElement("div");document.body.append(host);const root=createRoot(host);
 const click=async(text:string)=>{const button=Array.from(host.querySelectorAll("button")).find(b=>b.textContent?.includes(text));expect(button).toBeTruthy();await act(async()=>button!.click());};
 try{await act(async()=>root.render(<Page/>));expect(check).not.toHaveBeenCalled();await click("疑似重复");expect(host.textContent).toContain("512MB");await click("核验候选文件内容");expect(check).toHaveBeenCalledOnce();expect(host.textContent).toContain("/library/a.mp3");expect(host.textContent).toContain("/library/b.mp3");expect(host.textContent).toContain("未能确认：1");await click("search-fixture");await click("播放全部");expect(mocks.play.mock.calls[0][0].map((i:any)=>i.id)).toEqual(["a","b"]);}finally{await act(async()=>root.unmount());host.remove();vi.unstubAllGlobals();}
});