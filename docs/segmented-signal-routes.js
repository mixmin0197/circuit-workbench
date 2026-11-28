// Fill only the repeated CAD dash cadence around recognized encoder harnesses.
// Opposing elbows stop collinear gap filling. Interior crossings remain crossings, and device
// outlines, terminal circles and cable screens cannot become conductors.
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]);
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const inBox=(p,b,pad=0)=>p.x>=b.x-pad&&p.x<=b.x+b.w+pad&&p.y>=b.y-pad&&p.y<=b.y+b.h+pad;
export function encoderHarnessRoutes(g,devices){
 const interfaces=devices.filter(d=>['encoder12','cmsEncoder4','encoderInput9'].includes(d.type));
 if(!interfaces.some(d=>d.type==='encoder12'))return null;
 const box={x:Math.min(...interfaces.map(d=>d.box.x))-12,y:Math.min(...interfaces.map(d=>d.type==='encoderInput9'?d.box.y+d.box.h:d.box.y))-2,right:Math.max(...interfaces.map(d=>d.box.x+d.box.w))+12,bottom:Math.max(...interfaces.map(d=>d.box.y+d.box.h))+2};box.w=box.right-box.x;box.h=box.bottom-box.y;
 const masks=[...(g.rectangles||[]),...devices.flatMap(d=>d.maskBoxes||[d.box])];
 const insideMask=p=>masks.some(b=>p.x>b.x+.25&&p.x<b.x+b.w-.25&&p.y>b.y+.25&&p.y<b.y+b.h-.25);
 const screen=l=>(g.cableScreens||[]).some(b=>Math.abs(l.a.y-l.b.y)<.3&&[b.top,b.bottom].some(y=>Math.abs(l.a.y-y)<.4)&&lo(l,'x')>b.left-12&&hi(l,'x')<b.right+12);
 const lines=(g.primitives||[]).filter(l=>!l.dashed&&(Math.abs(l.a.x-l.b.x)<.25||Math.abs(l.a.y-l.b.y)<.25)&&dist(l.a,l.b)>3&&inBox(l.a,box,1)&&inBox(l.b,box,1)&&!screen(l)&&!insideMask({x:(l.a.x+l.b.x)/2,y:(l.a.y+l.b.y)/2}));
 const rows=[];for(const l of lines){const vertical=Math.abs(l.a.x-l.b.x)<.25,k=vertical?'y':'x',j=vertical?'x':'y',axis=(l.a[j]+l.b[j])/2;let row=rows.find(r=>r.k===k&&Math.abs(r.axis-axis)<.25);if(!row)rows.push(row={k,j,axis,parts:[]});row.parts.push(l);}
 const gaps=[];for(const row of rows){row.parts.sort((a,b)=>lo(a,row.k)-lo(b,row.k));for(let i=1;i<row.parts.length;i++){const gap=lo(row.parts[i],row.k)-hi(row.parts[i-1],row.k);if(gap>2&&gap<12)gaps.push(gap);}}
 const votes=new Map();for(const gap of gaps){const k=Math.round(gap*2)/2;votes.set(k,(votes.get(k)||0)+1);}const mode=[...votes].sort((a,b)=>b[1]-a[1])[0];if(!mode||mode[1]<8)return {box,bridges:[]};const cadence=mode[0];
 const bridges=[],runs=[],elbow=(p,k)=>lines.some(l=>(k==='x'?Math.abs(l.a.x-l.b.x)<.25:Math.abs(l.a.y-l.b.y)<.25)&&[l.a,l.b].some(q=>dist(p,q)<.5));
 for(const row of rows){let start=null,end=null,broken=false;const emit=()=>{if(start!==null)runs.push({a:{[row.k]:start,[row.j]:row.axis},b:{[row.k]:end,[row.j]:row.axis},dashed:false,broken,signalRun:true});};
 for(const l of row.parts){const a=lo(l,row.k),b=hi(l,row.k);if(start===null){start=a;end=b;continue;}const gap=a-end,p={[row.k]:end,[row.j]:row.axis},q={[row.k]:a,[row.j]:row.axis};
 const cadenceGap=gap>1&&gap<=cadence+.35&&(Math.abs(gap-cadence)<.35||row.parts.some(part=>hi(part,row.k)<=end&&hi(part,row.k)>end-cadence&&Math.abs(a-hi(part,row.k)-cadence)<.35))&&!(elbow(p,row.k)&&elbow(q,row.k))&&![0,.25,.5,.75,1].some(t=>insideMask({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t}));
 if(gap<.4||cadenceGap){if(cadenceGap){bridges.push({a:p,b:q});broken=true;}end=Math.max(end,b);}else{emit();start=a;end=b;broken=false;}}
 emit();}
 return {box,bridges,runs};
}
