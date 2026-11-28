// Five independently labelled phase/neutral/PE sockets, drawn as a row of half-circles.
// Tags and equipment captions are associated only after all five geometries match.
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function recognizePowerInterfaces(g,blocks,candidates=[]){
 const out=[],vertical=(g.primitives||[]).filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)<.4),paths=g.paths||[];
 for(const first of blocks.filter(b=>b.text==='L1')){
  const row=[first];for(const id of ['L2','L3','N','PE']){const previous=row.at(-1),next=blocks.filter(b=>b.text===id&&b.x>previous.x+6&&b.x<previous.x+30&&Math.abs(b.y-first.y)<1).sort((a,b)=>a.x-b.x)[0];if(!next)break;row.push(next);}if(row.length!==5)continue;
  const pitch=(row[4].x-first.x)/4;if(pitch<8||pitch>25||row.slice(1).some((p,i)=>Math.abs(p.x-row[i].x-pitch)>1))continue;
  const ports=[],crowns=[];let valid=true;
  for(const b of row){
   const tail=vertical.filter(l=>Math.abs(l.a.x-b.x+.5)<1&&lo(l,'y')<b.y&&lo(l,'y')>b.y-10&&hi(l,'y')>b.y+3&&hi(l,'y')<b.y+8&&hi(l,'y')-lo(l,'y')>6&&hi(l,'y')-lo(l,'y')<15).sort((a,c)=>Math.abs(a.a.x-b.x+.5)-Math.abs(c.a.x-b.x+.5))[0];if(!tail){valid=false;break;}
   const axis=tail.a.x,top=hi(tail,'y'),tiles=paths.filter(p=>p.filled&&!p.dashed&&p.commands.length===4&&p.w>.3&&p.w<pitch*.16&&p.h>.3&&p.h<pitch*.16&&p.x>axis-pitch*.4&&p.x+p.w<axis+pitch*.4&&p.y>top-.7&&p.y+p.h<top+pitch*.4);
   if(tiles.length<8){valid=false;break;}const left=Math.min(...tiles.map(p=>p.x)),right=Math.max(...tiles.map(p=>p.x+p.w)),bottom=Math.max(...tiles.map(p=>p.y+p.h)),crownTop=Math.min(...tiles.map(p=>p.y));
   // Both shoulders and the short curved crown must be present, never just a wire label.
   if(axis-left<pitch*.22||right-axis<pitch*.22||Math.abs((left+right)/2-axis)>.5||Math.abs(crownTop-top)>.7||bottom-crownTop<pitch*.22||bottom-crownTop>pitch*.4){valid=false;break;}
   crowns.push({left,right,top:crownTop,bottom,tiles:tiles.length});ports.push({id:b.text,label:b.text,x:axis,y:lo(tail,'y')});
  }
  if(!valid)continue;
  const box={x:Math.min(...crowns.map(c=>c.left))-.5,y:Math.min(...ports.map(p=>p.y)),w:Math.max(...crowns.map(c=>c.right))-Math.min(...crowns.map(c=>c.left))+1,h:Math.max(...crowns.map(c=>c.bottom))-Math.min(...ports.map(p=>p.y))};
  const tag=candidates.filter(c=>/^\d+[UX]\d+$/.test(c.code)&&c.x>box.x-65&&c.x<ports[0].x&&c.y>box.y-8&&c.y<box.y+box.h).sort((a,b)=>dist(a,{x:box.x,y:first.y})-dist(b,{x:box.x,y:first.y}))[0]?.code;if(!tag||out.some(d=>d.tag===tag&&Math.abs(d.box.y-box.y)<2))continue;
  const cx=box.x+box.w/2,near=blocks.filter(b=>b.y>box.y+box.h+5&&b.y<box.y+box.h+45&&Math.abs(b.x+b.w/2-cx)<box.w*.7),caption=near.filter(b=>/[\u3400-\u9fff]{2,}/.test(b.text)).sort((a,b)=>a.y-b.y)[0]?.text,voltage=near.find(b=>/^3[xX×]\d+(?:\.\d+)?V$/.test(b.text.replace(/\s/g,''))),ratings=voltage?{phases:3,voltageV:Number(voltage.text.replace(/\s/g,'').match(/[xX×]([\d.]+)V/)[1]),sourceText:[voltage.text]}:{};
  out.push({id:'power-interface-'+out.length,type:'powerInterface5',tag,displayName:'三相五线设备接口',box,maskBoxes:[box],ports,ratings,description:(caption?caption+' · ':'')+'原图L1/L2/L3/N/PE五个独立插接端；保留接线关系，不推断外部设备内部开关或负载。',geometryDetected:true,confirmed:false,review:true,evidence:[{feature:'five_aligned_socket_crowns_L1_L2_L3_N_PE_and_independent_leads',count:5}],socketCrowns:crowns});
 }
 return out;
}
