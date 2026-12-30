import React from "react";
import { BaseEdge, EdgeProps, Handle, Position } from "@xyflow/react";
import { caption, Item, states, withSummary } from "./graph";
export const skyWidth = 228,
  skyHeight = 104;
export function Star({
  n,
  rank,
  fn,
  selected,
  route,
  degree,
  shared,
  read,
}: {
  n: Item;
  rank: number;
  fn: boolean;
  selected: boolean;
  route: boolean;
  degree: number;
  shared: boolean;
  read: number;
}) {
  const hue = route
    ? "#5cf6b6"
    : n.entry
      ? "#ffcc6e"
      : shared
        ? "#cc9cff"
        : "#6bddff";
  const size = n.entry ? 19 : Math.min(16, 8 + Math.sqrt(degree) * 2.2);
  return (
    <div
      className={
        "stellar" + (selected ? " picked" : "") + (n.entry ? " primary" : "")
      }
      data-file={n.file}
      data-id={n.id}
      title={
        withSummary(n.file, n.summary) +
        " · L" +
        (n.line + 1) +
        "\n" +
        states[read] +
        " · 单击打开源码"
      }
      style={{ "--hue": hue, "--size": size + "px" } as React.CSSProperties}
    >
      <Handle type="target" position={Position.Top} />
      <div className="orb">
        <div className="nucleus" />
        <div className="flare" />
        <div className="ring" />
      </div>
      <div className="star-label">
        <b>{String(rank).padStart(2, "0")}</b>
        <span>{fn ? n.name + "()" : caption(n)}</span>
      </div>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
function Trail({sourceX:x,sourceY:y,targetX:u,targetY:v,source,target,data,style,id}:EdgeProps){
 const dx=u-x,dy=v-y,len=Math.hypot(dx,dy)||1
 const loop=source===target
 const bend=Math.min(39,len*.13)
 const cx=(x+u)/2-dy*bend/len,cy=(y+v)/2+dx*bend/len
 const d=loop?'M'+x+','+y+' c-110,-86 110,-86 0,0':'M'+x+','+y+' Q'+cx+','+cy+' '+u+','+v
 const t=.64,s=1-t
 const ax=loop?x+28:s*s*x+2*s*t*cx+t*t*u,ay=loop?y-48:s*s*y+2*s*t*cy+t*t*v
 const angle=loop?60:Math.atan2(s*(cy-y)+t*(v-cy),s*(cx-x)+t*(u-cx))*180/Math.PI
 return <>
  <BaseEdge id={id} path={d} style={style} interactionWidth={22}/>
  <g pointerEvents="none">
   <path transform={'translate('+ax+' '+ay+') rotate('+angle+')'} d="M-6 -4 L4 0 L-6 4 L-3 0 Z" fill={style?.stroke}/>
   {data?.lit===true&&<path d={d} className="spark" pathLength="100" fill="none" strokeWidth="3" strokeLinecap="round" stroke="#ecfbff" strokeDasharray="1 99"/>}
  </g>
 </>
}
export const skyEdges={trail:Trail}

// A repeatable texture, independent of node positions and workspace data.
let tile=''
export function skyBackground(){
 if(!tile){
  const c=document.createElement('canvas');c.width=920;c.height=740
  const ctx=c.getContext('2d')!
  let seed=16649
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<1120;i++){
   const x=random()*920,y=random()*740,r=.16+random()**5*1.08
   ctx.fillStyle=i%8===0?'#ffd5ad':i%4===0?'#94c7ff':'#d4e7ff'
   ctx.globalAlpha=.16+random()*.58
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill()
   if(i%47===0){
    ctx.globalAlpha=.35;ctx.fillRect(x-2.5,y,5,.65);ctx.fillRect(x,y-2.5,.65,5)
   }
  }
  tile=c.toDataURL()
 }
 return 'url('+tile+'), radial-gradient(ellipse at 22% 73%, #21285b94, transparent 55%), radial-gradient(ellipse at 75% 28%, #0b445b85, transparent 52%), #050b1c'
}

