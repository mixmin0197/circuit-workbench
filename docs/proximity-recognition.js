const low=(line,axis)=>Math.min(line.a[axis],line.b[axis]);
const high=(line,axis)=>Math.max(line.a[axis],line.b[axis]);
const inside=(p,b,pad=0)=>p.x>=b.x-pad&&p.x<=b.x+b.w+pad&&p.y>=b.y-pad&&p.y<=b.y+b.h+pad;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

function segmentedRun(lines,axis,fixed,a,b){
 const coordinate=axis==='x'?'y':'x',start=Math.min(a,b),finish=Math.max(a,b);
 const pieces=lines.filter(l=>Math.abs(l.a[coordinate]-fixed)<.5&&low(l,axis)>=start-2&&
  high(l,axis)<=finish+2&&high(l,axis)-low(l,axis)>2).sort((a,b)=>low(a,axis)-low(b,axis));
 if(!pieces.length||Math.abs(low(pieces[0],axis)-start)>1.8)return null;
 let cursor=low(pieces[0],axis),gaps=0;
 for(const line of pieces){
  const gap=low(line,axis)-cursor;
  if(gap>.8){
   if(gap<6.4||gap>7.8)return null;
   gaps++;
  }
  cursor=Math.max(cursor,high(line,axis));
 }
 return Math.abs(cursor-finish)<=1.4&&gaps>=2?pieces:null;
}

export function proximityCableLeads(g,blocks,devices,cables){
 const rects=(g.rectangles||[]),lines=(g.primitives||[]).filter(l=>!l.dashed);
 const vertical=lines.filter(l=>Math.abs(l.a.x-l.b.x)<.25);
 const horizontal=lines.filter(l=>Math.abs(l.a.y-l.b.y)<.25);
 const banks=devices.filter(d=>d.type==='terminalBank');
 const sensors=[];
 for(const box of rects.filter(b=>b.w>=20&&b.w<=48&&b.h>=9&&b.h<=24)){
  const frame=rects.find(b=>b.w>box.w*4&&b.h>box.h*2&&b.h<100&&inside(box,b)&&inside({x:box.x+box.w,y:box.y+box.h},b));
  if(!frame)continue;
  const captions=['SIGNAL 1','SIGNAL 2'].map(t=>blocks.filter(b=>b.text.trim()===t&&inside(b,frame)&&b.y>box.y+box.h));
  if(captions.some(c=>c.length!==1)||captions[0][0].x<=box.x+box.w||captions[1][0].x>=box.x)continue;
  if(!['+','-'].every((sign,i)=>blocks.some(t=>t.text.trim()===sign&&inside(t,box)&&
   (i===0?t.x<box.x+box.w/2:t.x>box.x+box.w/2)&&t.y<box.y+box.h*.65)))continue;
  const definitions=[['1','1',true],['4','4',true],['2','2',false],['3','3',false]];
  const pins=definitions.map(([id,label,top])=>{
   const y=top?box.y:box.y+box.h;
   const marks=blocks.filter(b=>b.text.trim()===label&&b.x>box.x+2&&b.x<box.x+box.w-1&&Math.abs(b.y-y)<(top?1.5:8));
   if(marks.length!==1)return null;
   const lead=vertical.filter(l=>Math.abs(l.a.x-marks[0].x)<2&&Math.abs((top?high:low)(l,'y')-y)<.85&&
    high(l,'y')-low(l,'y')>2&&high(l,'y')-low(l,'y')<14);
   if(lead.length!==1)return null;
   const x=lead[0].a.x;
   return {id,label,x,y,elbow:{x,y:(top?low:high)(lead[0],'y')}};
  });
  if(pins.some(p=>!p)||pins[0].x>=pins[1].x||pins[2].x>=pins[3].x)continue;
  const groups=cables.filter(c=>c.tag&&banks.some(b=>b.id===c.bankId&&b.nodes.some(n=>n.y<frame.y&&n.y>frame.y-140)));
  const routes=pins.map(p=>{
   const candidates=[];
   for(const cable of groups){
    const bank=banks.find(b=>b.id===cable.bankId);
    for(const n of bank.nodes.filter(n=>n.label!=='PE'&&n.x>frame.x&&n.x<frame.x+frame.w)){
     const terminal=bank.ports.find(q=>q.id===n.slot+'B');
     if(!terminal)continue;
     const axes=vertical.filter(l=>Math.abs(l.a.x-n.x)<n.r*.55&&Math.abs(low(l,'y')-terminal.y)<1.8);
     for(const stroke of axes){
      const x=stroke.a.x;
      const verticalRoute=segmentedRun(vertical,'y',x,terminal.y,p.elbow.y);
      const horizontalRoute=segmentedRun(horizontal,'x',p.elbow.y,x,p.x);
      if(!verticalRoute||!horizontalRoute)continue;
      const path=[{x:terminal.x,y:terminal.y},{x,y:terminal.y},{x,y:p.elbow.y},p.elbow,{x:p.x,y:p.y}];
      candidates.push({cable,n,path,segments:[...verticalRoute,...horizontalRoute]});
     }
    }
   }
   return candidates.length===1?candidates[0]:null;
  });
  if(routes.some(r=>!r)||new Set(routes.map(r=>r.cable.bankId+':'+r.n.slot)).size!==4||
   new Set(routes.map(r=>r.cable.tag)).size!==1)continue;
  const shaft=blocks.some(b=>/^LOW SPEED(?: SHAFT)?$/i.test(b.text.trim()));
  const name=shaft?'低速轴接近开关':'双信号接近开关';
  const sensor={id:'proximity-'+sensors.length,type:'proximity4Boundary',tag:name,temporaryTag:true,displayName:'双信号接近开关',box,
   ports:pins.map(({id,label,x,y})=>({id,label,x,y})),description:'保留供电 1（+）和 4（−），信号 1 为端子 2，信号 2 为端子 3。输出波形和内部逻辑待确认。',
   evidence:[{feature:'four_numbered_proximity_pins_and_independent_segmented_routes',count:4}]};
  sensors.push(sensor);
  for(const [i,r] of routes.entries()){
   const {cable,n,path,segments}=r;
   const core={slot:n.slot,label:n.label,a:path[0],b:path.at(-1),axis:path[1].x,
    path:path.filter((p,i)=>!i||distance(p,path[i-1])>.05),segments,
    evidence:['separate_proximity_route_to_pin_'+pins[i].id],confirmed:false,
    directConnection:true,target:{deviceId:sensor.id,port:pins[i].id}};
   cable.cores=cable.cores.filter(c=>c.slot!==n.slot);
   cable.cores.push(core);
  }
 }
 return sensors;
}

export function isProximityCoreStroke(line,core){
 return core.path.slice(1).some((b,i)=>{
  const a=core.path[i],axis=a.x===b.x?'y':'x',cross=axis==='x'?'y':'x';
  const start=Math.min(a[axis],b[axis]),end=Math.max(a[axis],b[axis]);
  return [line.a,line.b].every(p=>Math.abs(p[cross]-a[cross])<.65&&p[axis]>=start-1.6&&p[axis]<=end+.9);
 });
}
