import { defaultTaskbarWidth, validTaskbarWidth } from "../../shared/taskbar-layout";

export type Rect = {x:number;y:number;width:number;height:number};
export type TaskbarSnapshot = {bar:Rect; occupied:Rect[]};
const valid = (r:Rect) => r && [r.x,r.y,r.width,r.height].every(Number.isFinite) && r.width>0 && r.height>0;

export function taskbarGap(snapshot: TaskbarSnapshot | null, scale: number, preferredWidth = defaultTaskbarWidth): Rect | undefined {
  const bar = snapshot?.bar;
  if (!bar || !valid(bar) || !Number.isFinite(scale) || scale<0.5 || scale>5 ||
    bar.height < 40*scale || bar.width < bar.height*3 || !Array.isArray(snapshot.occupied) ||
    snapshot.occupied.length < 3 || snapshot.occupied.some(r=>!valid(r))) return;
  const pad=Math.ceil(8*scale);
  const minWidth=Math.ceil(140*scale); // A compact slot still fits the disc and six full-width glyphs.
  const sorted=snapshot.occupied
    .filter(r=>r.y < bar.y+bar.height && r.y+r.height > bar.y)
    .map(r=>({left:Math.max(bar.x,r.x-pad),right:Math.min(bar.x+bar.width,r.x+r.width+pad)}))
    .filter(r=>r.left<r.right).sort((a,b)=>a.left-b.left);
  let left=bar.x+pad;
  let best: {left:number;width:number}|undefined;
  for (const r of [...sorted,{left:bar.x+bar.width-pad,right:bar.x+bar.width}]) {
    const width=r.left-left;
    if(width>=minWidth && (!best || width>best.width)) best={left,width};
    left=Math.max(left,r.right);
  }
  if(!best)return;
  const width = validTaskbarWidth(preferredWidth) ? preferredWidth : defaultTaskbarWidth;
  const w = Math.min(best.width, Math.round((width + 4) * scale));
  const h = Math.round(38 * scale);
  return {x:Math.round(best.left+(best.width-w)/2),y:Math.round(bar.y+(bar.height-h)/2),width:w,height:h};
}
