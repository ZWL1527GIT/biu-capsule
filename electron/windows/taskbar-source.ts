import type { ExternalTrack, TaskbarSourceAction, TaskbarSourceState } from "@shared/taskbar-source";

type Watch = (report:(sessions:ExternalTrack[],reason?:string)=>void)=>()=>void;

export function createTaskbarSource(watch: Watch) {
  let state: TaskbarSourceState = {state:"off",selected:"",sessions:[]};
  let stop:(()=>void)|undefined;
  let generation=0;

  const snapshot = (includeList = true): TaskbarSourceState => {
    const candidates=state.sessions.filter(s=>s.sourceId===state.selected && s.title);
    const track=candidates.find(s=>s.isCurrent) ?? candidates.find(s=>s.status.toLowerCase()==="playing") ?? candidates[0];
    return {...state,sessions:includeList?state.sessions:[],track};
  };
  const apply = (action?: TaskbarSourceAction, sourceId?: string) => {
    if(action==="disable"){
      generation++;
      stop?.();
      stop=undefined;
      state={state:"off",selected:"",sessions:[]};
    } else if(action==="scan" && (!stop || state.state==="error")){
      stop?.();
      state={state:"scanning",selected:"",sessions:[]};
      const token=++generation;
      stop=watch((sessions,reason)=>{
        if(token!==generation)return;
        const friendly = (t:string) => t.replace(/[\x00-\x1f\x7f]/g,"").trim();
        const safe=sessions.slice(0,64).filter(s=>s.sourceId && s.sourceId.length<=1024).map(s=>({
          sourceId:s.sourceId,title:friendly(s.title).slice(0,240),artist:friendly(s.artist).slice(0,160),
          status:s.status,isCurrent:s.isCurrent,
        }));
        state={...state,state:reason?"error":"ready",sessions:reason?[]:safe,reason};
      });
    } else if(action==="select" && stop && typeof sourceId==="string" &&
      (!sourceId || state.sessions.some(s=>s.sourceId===sourceId))){
      state={...state,selected:sourceId};
    }
    return snapshot();
  };
  return {apply,snapshot};
}
