// Geometry-first template. Device tags are associated only after geometry detection.
const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),min=(s,k)=>Math.min(s.a[k],s.b[k]),max=(s,k)=>Math.max(s.a[k],s.b[k]);
const union=boxes=>({x:Math.min(...boxes.map(b=>b.x)),y:Math.min(...boxes.map(b=>b.y)),w:Math.max(...boxes.map(b=>b.x+b.w))-Math.min(...boxes.map(b=>b.x)),h:Math.max(...boxes.map(b=>b.y+b.h))-Math.min(...boxes.map(b=>b.y))});
export function detectProtectionGeometry(g){
 const lines=(g.primitives||[]).filter(l=>!l.dashed),diags=lines.filter(l=>Math.abs(l.a.x-l.b.x)>.6&&Math.abs(l.a.y-l.b.y)>.6),arrows=[];
 for(let i=0;i<diags.length;i++)for(let j=i+1;j<diags.length;j++){const a=diags[i],b=diags[j];for(const [tip,left]of [[a.a,a.b],[a.b,a.a]]){const match=d(tip,b.a)<.35?b.b:d(tip,b.b)<.35?b.a:null;if(!match||left.x>=tip.x||match.x>=tip.x||Math.abs(left.x-match.x)>.5||(left.y-tip.y)*(match.y-tip.y)>=0)continue;const w=tip.x-(left.x+match.x)/2,h=Math.abs(left.y-match.y);if(w<.8||w>40||h/w<.3||h/w>2)continue;const q={x:tip.x,y:tip.y,w,h};const old=arrows.find(q=>Math.abs(q.x-tip.x)<w*.45&&Math.abs(q.y-tip.y)<w*.3);if(old){if(w>old.w)Object.assign(old,q);}else arrows.push(q);}}
 const out=[];arrows.sort((a,b)=>a.x-b.x);
 for(let i=0;i<arrows.length;i++)for(let j=i+1;j<arrows.length;j++)for(let k=j+1;k<arrows.length;k++){const a=arrows[i],b=arrows[j],c=arrows[k],pitch=(c.x-a.x)/2;if(Math.max(a.y,b.y,c.y)-Math.min(a.y,b.y,c.y)>a.w*.2||Math.abs((b.x-a.x)-(c.x-b.x))>pitch*.12||pitch<a.w*.8||pitch>a.w*6)continue;
  const blades=[a,b,c].map(q=>diags.filter(l=>{const dx=Math.abs(l.a.x-l.b.x),dy=Math.abs(l.a.y-l.b.y);return dx>pitch*.12&&dx<pitch*.65&&dy>pitch*.7&&dy<pitch*2.5&&max(l,'y')<q.y-pitch&&max(l,'y')>q.y-pitch*6&&Math.abs((l.a.y>l.b.y?l.a.x:l.b.x)-(q.x-a.w*.8))<pitch*.45;}).sort((l,r)=>Math.abs(max(l,'y')-a.y+pitch*3)-Math.abs(max(r,'y')-a.y+pitch*3))[0]);
  if(blades.some(l=>!l)||new Set(blades).size!==3)continue;
  const region={x:a.x-pitch*1.1,y:a.y-pitch*2.5,w:pitch*3.5,h:pitch*3.3};
  const inRegion=l=>min(l,'x')>region.x&&max(l,'x')<region.x+region.w&&min(l,'y')>region.y&&max(l,'y')<region.y+region.h;
  const horizontal=lines.filter(l=>inRegion(l)&&Math.abs(l.a.y-l.b.y)<pitch*.04&&max(l,'x')-min(l,'x')>pitch*.7),vertical=lines.filter(l=>inRegion(l)&&Math.abs(l.a.x-l.b.x)<pitch*.04&&max(l,'y')-min(l,'y')>pitch*.65);
  const levels=[];for(const l of horizontal)if(!levels.some(y=>Math.abs(y-l.a.y)<pitch*.1))levels.push(l.a.y);
  if(levels.length<3||vertical.length<4)continue;
  const arcs=(g.contours||[]).filter(r=>!r.dashed&&!r.closed&&r.w>pitch*.2&&r.w<pitch*.65&&r.h>pitch*.55&&r.h<pitch*1.3&&r.x>region.x&&r.x+r.w<region.x+region.w&&r.y>a.y-pitch*1.8&&r.y+r.h<a.y&&Math.abs(r.points[0].x-r.points.at(-1).x)<pitch*.15&&r.points[0].x>r.x+r.w*.7);
  if(arcs.length<3)continue;
  const axis=blades.map(l=>l.a.y>l.b.y?l.a.x:l.b.x),top=Math.min(...blades.map(l=>min(l,'y')))-pitch*.55,bottom=a.y+pitch*1.15,box={x:axis[0]-pitch*.7,y:top,w:axis[2]-axis[0]+pitch*1.4,h:bottom-top};
  if(out.some(x=>Math.abs(x.box.x-box.x)<pitch))continue;
  out.push({type:'motorBreaker',box,pitch,axes:axis,ports:axis.flatMap((x,i)=>[{id:String(i*2+1),label:['1L1','3L2','5L3'][i],x,y:top},{id:String(i*2+2),label:['2T1','4T2','6T3'][i],x,y:bottom}]),evidence:[{feature:'three_overcurrent_chevrons',count:3},{feature:'three_aligned_contact_blades',count:3},{feature:'three_protection_curves',count:arcs.length},{feature:'protection_grid_rows',count:levels.length},{feature:'protection_grid_verticals',count:vertical.length}],geometryDetected:true,review:true});
 }
 return out;
}
export function recognizeProtectionDevices(g,blocks=[],candidates=[]){
 return detectProtectionGeometry(g).map((device,i)=>{
  const cx=device.box.x+device.box.w/2,cy=device.box.y+device.box.h/2,near=candidates.filter(c=>/^\d*(?:Q|QF|QM)\d+$/.test(c.code)&&Math.abs(c.x-cx)<device.pitch*8&&Math.abs(c.y-cy)<device.box.h*1.5).sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy)),tag=near[0]?.code||null;
  const related=tag?candidates.filter(c=>c.code===tag):[],parts=[];
  const labels=blocks.flatMap(b=>[...b.text.matchAll(/(?<![0-9])(13|14|21|22)(?![0-9])/g)].map(m=>({label:m[1],x:b.x+(b.w||0)*m.index/Math.max(1,b.text.length),y:b.y})));
  const solid=(g.primitives||[]).filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)>.3&&Math.abs(l.a.y-l.b.y)>.3);
  for(const c of related)for(const [a,b,kind]of [['13','14','auxNO'],['21','22','auxNC']]){const aa=labels.filter(t=>t.label===a&&d(t,c)<device.pitch*6),bb=labels.filter(t=>t.label===b&&d(t,c)<device.pitch*6);let best=null;
   for(const x of aa)for(const y of bb){const span=d(x,y);if(span<device.pitch*.7||span>device.pitch*4)continue;const box={x:Math.min(x.x,y.x)-device.pitch*.8,y:Math.min(x.y,y.y)-device.pitch*.3,w:Math.abs(x.x-y.x)+device.pitch*2,h:Math.abs(x.y-y.y)+device.pitch*1.4};const blade=solid.find(l=>min(l,'x')>box.x&&max(l,'x')<box.x+box.w&&min(l,'y')>box.y&&max(l,'y')<box.y+box.h);if(blade&&(!best||span<best.span))best={box,kind,span,ports:[x,y],evidence:['same_device_tag','terminal_pair_'+a+'_'+b,'contact_blade_geometry'],review:true};}
   if(best&&!parts.some(p=>p.kind===kind&&Math.abs(p.box.x-best.box.x)<device.pitch&&Math.abs(p.box.y-best.box.y)<device.pitch))parts.push(best);
  }
  return {...device,id:'graphic'+i,tag,association:tag?'nearest_device_tag':'unlabelled_geometry',relatedRegions:related.map(c=>({x:c.x,y:c.y,code:c.code})),parts,wholeBox:union([device.box,...parts.map(p=>p.box)]),confirmed:false};
 });
}
