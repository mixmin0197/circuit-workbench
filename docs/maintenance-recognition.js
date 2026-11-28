// Match drawn geometry first, then nearby tags. No page, document or fixed-coordinate rules.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]);
const bounds=ps=>({x:Math.min(...ps.map(p=>p.x)),y:Math.min(...ps.map(p=>p.y)),w:Math.max(...ps.map(p=>p.x))-Math.min(...ps.map(p=>p.x)),h:Math.max(...ps.map(p=>p.y))-Math.min(...ps.map(p=>p.y))});
export function recognizeMaintenanceSymbols(g,blocks,candidates){
 const out=[],lines=(g.primitives||[]).filter(l=>!l.dashed),vertical=lines.filter(l=>Math.abs(l.a.x-l.b.x)<.4),inside=(p,b,pad=0)=>p.x>=b.x-pad&&p.x<=b.x+b.w+pad&&p.y>=b.y-pad&&p.y<=b.y+b.h+pad;
 const tagNear=(b,re)=>candidates.filter(c=>re.test(c.code)&&c.x<b.x+b.w&&c.x>b.x-65&&c.y>b.y-25&&c.y<b.y+b.h+15).sort((a,c)=>dist(a,b)-dist(c,b))[0]?.code;
 const add=d=>{if(out.some(x=>x.type===d.type&&dist(x.box,d.box)<2))return;out.push({id:'maintenance-'+out.length,geometryDetected:true,confirmed:false,review:true,parts:[],...d});};
 // A lamp requires a round outline AND two crossing diagonals. M/~ motor text cannot satisfy this.
 for(const c of (g.contours||[]).filter(c=>!c.dashed&&c.points.length>20&&c.w>8&&c.w<35&&Math.abs(c.w-c.h)<c.w*.08)){
  const center={x:c.x+c.w/2,y:c.y+c.h/2},ds=lines.filter(l=>inside(l.a,c)&&inside(l.b,c)&&hi(l,'x')-lo(l,'x')>c.w*.5&&hi(l,'y')-lo(l,'y')>c.h*.5&&dist({x:(l.a.x+l.b.x)/2,y:(l.a.y+l.b.y)/2},center)<1);
  if(!ds.some(a=>ds.some(b=>(a.a.x-a.b.x)*(a.a.y-a.b.y)*(b.a.x-b.b.x)*(b.a.y-b.b.y)<0)))continue;
  const leads=[];for(const l of lines){if(Math.min(Math.abs(l.a.x-l.b.x),Math.abs(l.a.y-l.b.y))>.4)continue;for(const [a,b]of[[l.a,l.b],[l.b,l.a]]){const dx=a.x-center.x,dy=a.y-center.y,edge=Math.abs(dx)>Math.abs(dy)?Math.abs(Math.abs(dx)-c.w/2):Math.abs(Math.abs(dy)-c.h/2);if(edge>.55||Math.min(Math.abs(dx),Math.abs(dy))>.7||dist(b,center)<c.w*.7||dist(b,center)>c.w*1.8)continue;if(!leads.some(p=>dist(p,b)<.5))leads.push(b);}}
  if(leads.length<2||leads.length>3)continue;const tag=tagNear(c,/^\d*(?:H|HL)\d+$/);if(!tag)continue;
  const nearLabel=(p,id)=>blocks.some(t=>t.text===id&&dist(t,p)<Math.max(9,c.w*.8));const ports=[];
  for(const id of ['L','N','PE']){const hits=leads.filter(p=>nearLabel(p,id));if(hits.length===1&&!ports.some(q=>dist(q,hits[0])<1))ports.push({id,label:id,...hits[0]});}
  // Some fixture leads include a short angled adapter drawn as a filled four-corner stroke.
  // Include only an explicitly joined adapter in the symbol, leaving the upstream port exact.
  for(const p of ports.filter(p=>p.id!=='PE')){
   const stub=vertical.find(l=>Math.abs(l.a.x-p.x)<.6&&Math.abs(hi(l,'y')-p.y)<.6&&hi(l,'y')-lo(l,'y')>2&&hi(l,'y')-lo(l,'y')<c.w);
   if(!stub)continue;const tip={x:stub.a.x,y:lo(stub,'y')};
   for(const path of (g.paths||[]).filter(v=>v.filled&&v.commands.length===4&&v.w>3&&v.w<c.w*1.5&&v.h>2&&v.h<c.h)){
    const ps=path.commands.map(v=>({x:v[1],y:v[2]}));if(!ps.every(q=>Number.isFinite(q.x)&&Number.isFinite(q.y))||!ps.some(q=>dist(q,tip)<.6))continue;
    const near=ps.filter(q=>dist(q,tip)<1),far=ps.filter(q=>dist(q,tip)>3);if(near.length!==2||far.length!==2||dist(...near)>1||dist(...far)>1)continue;
    const endpoint={x:(far[0].x+far[1].x)/2,y:(far[0].y+far[1].y)/2};if(vertical.some(l=>[l.a,l.b].some(q=>dist(q,endpoint)<.7)&&hi(l,'y')-lo(l,'y')>c.h*2))Object.assign(p,endpoint);
   }
  }
  if(!['L','N'].every(id=>ports.some(p=>p.id===id))||ports.length!==leads.length)continue;
  const box=bounds([{x:c.x,y:c.y},{x:c.x+c.w,y:c.y+c.h},...ports]),model=blocks.filter(t=>/^[A-Z][A-Z\d.-]*-\d[A-Z\d.-]*$/.test(t.text)&&t.x<c.x&&c.x-t.x<65&&Math.abs(t.y-center.y)<15).sort((a,b)=>dist(a,c)-dist(b,c))[0]?.text;
  add({type:'lighting',tag,displayName:'L/N照明灯'+(ports.length===3?'（带PE）':''),modelName:model,box,maskBoxes:[{x:c.x,y:c.y,w:c.w,h:c.h}],ports,hiddenPorts:ports.some(p=>p.id==='PE')?[]:['PE'],evidence:[{feature:'circle_cross_diagonals_and_labelled_supply_leads',count:ports.length}],description:[model,'L/N照明回路；PE独立，不与N并接'].filter(Boolean).join(' · ')});
 }
 // Plug/socket half-circles may be exported as separate small filled path tiles.
 // Require paired upper leads, two half-circle crowns, lower pin rectangles and L/N labels.
 for(const t of candidates.filter(t=>/^\d+X\d+$/.test(t.code))){
  const labels=['L','N'].map(id=>blocks.filter(b=>b.text===id&&b.x>t.x&&b.x<t.x+65&&Math.abs(b.y-t.y)<12).sort((a,b)=>a.x-b.x)[0]);if(labels.some(x=>!x)||Math.abs(labels[0].y-labels[1].y)>1)continue;
  const top=labels.map(b=>vertical.find(l=>Math.abs(l.a.x-b.x+2)<1&&Math.abs(hi(l,'y')-b.y-5)<2&&hi(l,'y')-lo(l,'y')>6&&hi(l,'y')-lo(l,'y')<14));if(top.some(x=>!x))continue;
  const axes=top.map(l=>l.a.x),pitch=axes[1]-axes[0];if(pitch<8||pitch>25)continue;let valid=true;const ports=[];
  for(let i=0;i<2;i++){const x=axes[i],y=hi(top[i],'y'),pins=(g.paths||[]).filter(p=>!p.filled&&p.w<1&&p.h>5&&p.h<12&&Math.abs(p.x-x)<1&&p.y>y+2&&p.y<y+6),tiles=(g.paths||[]).filter(p=>p.filled&&p.w>0&&p.w<2&&p.h<2&&p.x>x-5&&p.x<x+5&&p.y>y-1&&p.y<y+5);if(pins.length<2||tiles.length<8){valid=false;break;}const bottom=hi({a:{y:pins[0].y},b:{y:pins[0].y+pins[0].h}},'y'),wire=vertical.filter(l=>Math.abs(l.a.x-x)<1&&Math.abs(lo(l,'y')-bottom)<1&&hi(l,'y')>bottom+10).sort((a,b)=>Math.abs(lo(a,'y')-bottom)-Math.abs(lo(b,'y')-bottom))[0];if(!wire){valid=false;break;}ports.push({id:i?'N':'L',label:labels[i].text+'·进',x,y:lo(top[i],'y')},{id:i?'NO':'LO',label:labels[i].text+'·出',x:wire.a.x,y:lo(wire,'y')});}
  if(!valid)continue;const b=bounds(ports),box={x:b.x-5,y:b.y,w:b.w+10,h:b.h};add({type:'socket2',tag:t.code,displayName:'L/N两极插接件',box,ports,description:'L/N两芯分别贯通；可点击模拟拔出，不跨接两芯。',evidence:[{feature:'two_socket_crowns_pin_rectangles_and_LN_leads',count:2}]});
 }
 // Maintenance panel: socket insert plus a separate rectangular data connector.
 for(const r of (g.rectangles||[]).filter(r=>r.w>40&&r.w<110&&r.h>15&&r.h<40)){
  const tag=tagNear(r,/^\d+X\d+$/);if(!tag)continue;const labels=['L','N','PE'].map(id=>blocks.find(b=>b.text===id&&inside(b,r,1)));if(labels.some(x=>!x))continue;
  const contacts=labels.map(b=>vertical.filter(l=>Math.abs(l.a.x-b.x)<2&&lo(l,'y')<r.y&&hi(l,'y')>r.y+5&&hi(l,'y')<r.y+r.h).sort((a,b)=>lo(a,'y')-lo(b,'y'))[0]);if(contacts.some(x=>!x))continue;
  const sockets=contacts.every(l=>(g.contours||[]).some(c=>c.filled&&c.w>3&&c.w<8&&c.h>1&&c.h<4&&Math.abs(c.x+c.w/2-l.a.x)<1&&c.y>r.y+8&&c.y<r.y+r.h));if(!sockets)continue;
  const insert=(g.rectangles||[]).find(b=>inside(b,r)&&b.w>15&&b.w<r.w*.45&&b.h>8&&b.h<r.h*.8&&b.x>contacts[2].a.x),data=insert&&vertical.find(l=>l.a.x>insert.x&&l.a.x<insert.x+insert.w&&lo(l,'y')<r.y&&hi(l,'y')>insert.y&&hi(l,'y')<insert.y+insert.h);if(!data)continue;
  const ports=contacts.map((l,i)=>({id:['L','N','PE'][i],label:labels[i].text,x:l.a.x,y:lo(l,'y')}));ports.push({id:'DATA',label:'独立接口',x:data.a.x,y:lo(data,'y')});const box=bounds([{x:r.x,y:r.y},{x:r.x+r.w,y:r.y+r.h},...ports]);add({type:'maintenancePanel',tag,displayName:'维护面板（电源与独立接口）',box,ports,description:'原图电源插座与独立接口；保留各自端子，不推断通信针脚及内部连接。',evidence:[{feature:'panel_socket_contacts_L_N_PE_and_separate_connector',count:4}]});
 }
 return out;
}
