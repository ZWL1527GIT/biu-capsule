import { describe, expect, it, vi } from "vitest";
import { createTaskbarSource } from "../electron/windows/taskbar-source";
import { sourceName, type ExternalTrack } from "../shared/taskbar-source";

const track: ExternalTrack={sourceId:"Example.exe",title:"Song",artist:"Artist",status:"playing"};
describe("external taskbar source selection",()=>{
  it("does not read at startup; exposes only explicitly selected app to the taskbar",()=>{
    let report!: (sessions: ExternalTrack[],reason?:string)=>void;
    const close=vi.fn();
    const watch=vi.fn(callback=>{report=callback;return close;});
    const source=createTaskbarSource(watch);
    expect(source.snapshot().state).toBe("off");
    expect(watch).not.toHaveBeenCalled();
    source.apply("scan");
    report([track]);
    expect(source.snapshot(false)).toMatchObject({sessions:[],track:undefined});
    expect(source.apply("select","not-listed").selected).toBe("");
    expect(source.apply("select",track.sourceId).track?.title).toBe("Song");
    report([{...track,status:"paused"}]);
    expect(source.snapshot(false).track?.status).toBe("paused");
    report([]);
    expect(source.snapshot(false).track).toBeUndefined();
    expect(source.snapshot().selected).toBe(track.sourceId);
    source.apply("disable");
    expect(close).toHaveBeenCalledOnce();
    report([track]);
    expect(source.snapshot().state).toBe("off");
  });
  it("renders the executable name rather than its filesystem location",()=>{
    expect(sourceName("D:"+String.fromCharCode(92)+"Music"+String.fromCharCode(92)+"Example.exe")).toBe("Example");
  });
});
