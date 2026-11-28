// Two-pole feed-through DC surge protectors: require body, polarity, leads and varistor geometry.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]);
function dcFeedback(ports,lines){
 const tails=['11','12','14'].map(id=>ports.find(p=>p.id===id));
 if(tails.some(p=>!p))return [];
 const [common,nc,no]=tails.map(p=>lines.filter(l=>!l.dashed&&Math.abs(l.a.x-p.x)<.4&&Math.abs(l.b.x-p.x)<.4&&Math.abs(lo(l,'y')-p.y)<.4&&hi(l,'y')-p.y>3&&hi(l,'y')-p.y<10).map(l=>({x:p.x,y:hi(l,'y')}))[0]);
 if(!common||!nc||!no||Math.abs(nc.y-no.y)>.6||nc.y-common.y<2||!(no.x<common.x&&common.x<nc.x))return [];
 const tip=t=>lines.filter(l=>!l.dashed&&Math.abs(l.a.y-t.y)<.4&&Math.abs(l.b.y-t.y)<.4&&[l.a,l.b].some(p=>dist(p,t)<.4)).flatMap(l=>[l.a,l.b]).find(p=>p.x>no.x+.5&&p.x<nc.x-.5);
 const restPoint=tip(nc),activePoint=tip(no);
 const blade=restPoint&&activePoint&&lines.find(l=>!l.dashed&&((dist(l.a,common)<.4&&dist(l.b,restPoint)<.4)||(dist(l.b,common)<.4&&dist(l.a,restPoint)<.4)));
 return blade?[{...blade,changeover:true,movingEnd:dist(blade.a,restPoint)<.4?'a':'b',restPoint,activePoint}]:[];
}
export function recognizeDCSurge(g,blocks,candidates,{legacyCrossPageGeometry=false}={}){const out=[],lines=g.primitives||[],vs=lines.filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)<.4);for(const box of (g.shapes||[]).filter(b=>b.detected==='rectangle'&&b.w>40&&b.w<180&&b.h>30&&b.h<150)){
 const near=blocks.filter(b=>b.x>box.x-100&&b.x<box.x+box.w+5&&b.y>box.y-12&&b.y<box.y+box.h+15),model=near.find(b=>/^DS\d+[A-Z]*-\d+DC$/i.test(b.text.replace(/\s/g,''))&&b.x<box.x&&Math.abs(b.y-box.y)<20);if(!model)continue;
 const labels=['+','(+)','-','(-)'].map(t=>near.filter(b=>b.text===t&&b.y<box.y+1&&b.y>box.y-12&&b.x>=box.x&&b.x<box.x+box.w).sort((a,b)=>a.x-b.x)[0]);if(labels.some(b=>!b))continue;
 const feeds=labels.map(b=>vs.filter(l=>lo(l,'y')<box.y-2&&Math.abs(hi(l,'y')-box.y)<1&&l.a.x>box.x&&l.a.x<box.x+box.w&&Math.abs(l.a.x-b.x)<6).sort((a,z)=>Math.abs(a.a.x-b.x)-Math.abs(z.a.x-b.x))[0]);if(feeds.some(l=>!l)||new Set(feeds).size!==4||!feeds.every((l,i)=>!i||l.a.x>feeds[i-1].a.x+2))continue;
 const pe=near.find(b=>b.text==='PE'&&b.y>box.y+box.h-1&&b.y<box.y+box.h+15),earth=pe&&vs.find(l=>Math.abs(l.a.x-pe.x)<6&&lo(l,'y')<box.y+box.h&&hi(l,'y')>box.y+box.h+3);if(!earth)continue;
 const vars=lines.filter(l=>!l.dashed&&lo(l,'x')>box.x&&hi(l,'x')<box.x+box.w&&lo(l,'y')>box.y+box.h*.35&&hi(l,'y')<box.y+box.h&&hi(l,'x')-lo(l,'x')>box.w*.08&&hi(l,'y')-lo(l,'y')>box.h*.08);if(![feeds[0],feeds[2]].every(feed=>vars.some(l=>lo(l,'x')<feed.a.x&&hi(l,'x')>feed.a.x)))continue;
 const tag=candidates.filter(c=>/^\d+F\d+$/.test(c.code)&&c.x<box.x+2&&c.x>box.x-50&&Math.abs(c.y-box.y)<12).sort((a,b)=>b.x-a.x)[0]?.code;if(!tag)continue;
 const ports=feeds.map((l,i)=>({id:['P','PO','M','MO'][i],label:labels[i].text,x:l.a.x,y:box.y}));ports.push({id:'PE',label:'PE',x:earth.a.x,y:box.y+box.h});
 for(const id of ['14','11','12']){const label=near.find(b=>b.text===id&&b.y>=box.y&&b.y<box.y+box.h*.25);const lead=label&&vs.filter(l=>Math.abs(lo(l,'y')-box.y)<.5&&hi(l,'y')<box.y+box.h*.2&&Math.abs(l.a.x-label.x)<4).sort((a,b)=>Math.abs(a.a.x-label.x)-Math.abs(b.a.x-label.x))[0];if(lead)ports.push({id,label:id,x:lead.a.x,y:box.y});}
 const blades=legacyCrossPageGeometry?[]:dcFeedback(ports,lines),statusFeedbackVerified=blades.length===1;
 out.push({id:'dc-surge-'+out.length,type:statusFeedbackVerified?'spdDCFeedStatus':'spdDCFeed',tag,...(statusFeedbackVerified?{blades,statusFeedbackVerified}:{}),displayName:'两极直流贯通式浪涌保护器',modelName:model.text,box,drawingBox:{x:box.x,y:box.y-8,w:box.w,h:box.h+8},maskBoxes:[box],ports,description:model.text+'；+与(+)贯通，−与(−)贯通，正负极与PE常态隔离；'+(statusFeedbackVerified?'原图11–12闭合，手动失效切至11–14。':'保留11/12/14遥信端，待核对切换关系。'),evidence:[{feature:'DC_model_body_four_polarity_leads_PE_dual_varistors',count:2},...(statusFeedbackVerified?[{feature:'numbered_internal_changeover_blade_and_two_fixed_contacts',count:3}]:[])],geometryDetected:true,confirmed:false,review:true});
}return out;}
