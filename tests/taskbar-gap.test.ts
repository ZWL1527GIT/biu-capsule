import { describe, expect, it } from "vitest";
import { taskbarGap } from "../electron/windows/taskbar-gap";

const r=(x:number,width:number)=>({x,y:1380,width,height:60});
const bar=r(0,2560);
const known={bar,occupied:[r(351,55),r(407,1495),r(1975,585)]};
describe("fail-closed primary taskbar gap",()=>{
  it("finds the real clear region at 125% without touching start or tray",()=>{
    const gap=taskbarGap(known,1.25)!;
    expect(gap.width).toBe(331);
    expect(gap.height).toBe(48);
    expect(gap.x).toBeGreaterThanOrEqual(10);
    expect(gap.x+gap.width).toBeLessThanOrEqual(341);
    expect(gap.y).toBeGreaterThan(bar.y);
    expect(gap.y+gap.height).toBeLessThan(bar.y+bar.height);
  });
  it("fits a compact six-character slot without covering the surrounding buttons",()=>{
    const compact={bar,occupied:[r(195,55),r(251,1495),r(1750,810)]};
    const gap=taskbarGap(compact,1.25)!;
    expect(gap).toMatchObject({x:10,width:175,height:48});
    expect(gap.x+gap.width).toBeLessThanOrEqual(185);
    expect(taskbarGap({...known,bar:{...bar,height:48}},1.25)).toBeUndefined();
  });
  it("refuses when buttons consume the safe gap, missing evidence or unsupported narrow bar",()=>{
    expect(taskbarGap({...known,occupied:[...known.occupied,r(140,180)]},1.25)).toBeUndefined();
    expect(taskbarGap(null,1.25)).toBeUndefined();
    expect(taskbarGap({...known,occupied:[]},1.25)).toBeUndefined();
    expect(taskbarGap({...known,bar:{...bar,height:20}},1.25)).toBeUndefined();
  });
});
