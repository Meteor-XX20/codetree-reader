import type {Pair} from './graph'

// Start on a golden-angle spiral. Pull related stars together, reserving
// horizontal room for their labels. Only check collisions in nearby cells.
export function constellation(ids:string[],edges:Pair[]){
 const points=ids.map((id,i)=>{
  const angle=i*2.399963+0.45,r=Math.sqrt(i)
  return {id,x:Math.cos(angle)*r*160,y:Math.sin(angle)*r*110,dx:0,dy:0}
 })
 const byId=new Map(points.map(p=>[p.id,p]))
 const links=edges.filter(e=>e.from!==e.to).map(e=>[byId.get(e.from)!,byId.get(e.to)!])
 const rounds=ids.length>450?48:110
 for(let it=0;it<rounds;it++){
  const temp=Math.max(0,1-it/(rounds-15))
  for(const [a,b] of links){
   const dx=b.x-a.x,dy=b.y-a.y
   const len=Math.hypot(dx,dy)||1
   const k=.09*temp*(len-210)/len
   a.dx+=dx*k;a.dy+=dy*k;b.dx-=dx*k;b.dy-=dy*k
  }
  const grid=new Map<string,typeof points>()
  for(const a of points){
   const x=Math.floor(a.x/285),y=Math.floor(a.y/176)
   for(let i=x-1;i<=x+1;i++)for(let j=y-1;j<=y+1;j++){
    for(const b of grid.get(i+','+j)??[]){
     const dx=(a.x-b.x)/285,dy=(a.y-b.y)/176
     const d=Math.hypot(dx,dy)
     if(d>=1)continue
     const k=.49*(1-d)/(d||1)
     a.dx+=dx*k*285;a.dy+=dy*k*176;b.dx-=dx*k*285;b.dy-=dy*k*176
    }
   }
   const cell=x+','+y
   if(!grid.has(cell))grid.set(cell,[])
   grid.get(cell)!.push(a)
  }
  for(const a of points){
   const t=28/Math.max(28,Math.hypot(a.dx,a.dy))
   a.x+=a.dx*t-a.x*.014*temp
   a.y+=a.dy*t-a.y*.014*temp
   a.dx=a.dy=0
  }
 }
 return points.map(({x,y})=>({x:Math.round(x),y:Math.round(y)}))
}

