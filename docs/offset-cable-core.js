const start=line=>Math.min(line.a.y,line.b.y);
const end=line=>Math.max(line.a.y,line.b.y);

export function recoverOffsetHeaterCores(cables,devices,blocks,vertical){
 for(const cable of cables){
  const bank=devices.find(d=>d.id===cable.bankId);
  if(!cable.tag||!bank?.nodes)continue;
  for(const d of devices.filter(d=>d.type==='immersionHeater')){
   const live=d.ports.find(p=>p.id==='L'),returnPort=d.ports.find(p=>p.id==='N');
   if(!live||!returnPort)continue;
   const returns=cable.cores.filter(core=>/^\d+$/.test(core.label)&&Math.hypot(core.b.x-returnPort.x,core.b.y-returnPort.y)<=1);
   if(returns.length!==1)continue;
   const [neutral]=returns;
   const candidates=bank.nodes.filter(n=>/^\d+$/.test(n.label)&&!cable.cores.some(core=>core.slot===n.slot)&&
    Math.abs(n.x-live.x)<n.r&&live.y-n.y>n.r*12);
   if(candidates.length!==1)continue;
   const [n]=candidates,a={x:n.x,y:n.y+n.r};
   const marker=blocks.find(b=>b.text.trim()===cable.tag&&b.x<a.x&&a.x-b.x<bank.box.w*2&&b.y>a.y+8&&b.y<live.y-8&&
    neutral.a.y<b.y&&neutral.b.y>b.y);
   if(!marker)continue;
   const tracks=[];
   for(const line of vertical){
    if(Math.abs(line.a.x-live.x)>.85||Math.abs(line.a.x-a.x)>n.r||start(line)<a.y-n.r||end(line)>live.y+.85||end(line)-start(line)<n.r*2)continue;
    const track=tracks.find(row=>Math.abs(row.x-line.a.x)<.24);
    if(track)track.strokes.push(line);
    else tracks.push({x:line.a.x,strokes:[line]});
   }
   const proven=tracks.filter(({x,strokes})=>{
    strokes.sort((a,b)=>start(a)-start(b));
    return strokes.length>=3&&start(strokes[0])<=a.y+n.r&&Math.abs(end(strokes.at(-1))-live.y)<=.85&&
     strokes.slice(1).every((line,i)=>{const gap=start(line)-end(strokes[i]);return gap>.5&&gap<Math.min(12,n.r*4);})&&
     blocks.some(b=>b.text.trim()===n.label&&b.y>=marker.y-1&&b.y<=marker.y+9&&b.x>=x-1&&b.x-x<=7);
   });
   if(proven.length!==1)continue;
   const [{x,strokes}]=proven,b={x:live.x,y:live.y};
   cable.cores.push({slot:n.slot,label:n.label,coreNumber:n.label,a,b,axis:x,segments:strokes,
    path:[a,{x,y:a.y},{x,y:b.y},b],evidence:['offset_cable_core_with_printed_number_and_load_port'],confirmed:false});
  }
 }
}
