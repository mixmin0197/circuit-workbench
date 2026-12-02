import {portPosition} from './symbols.js?v=public-generic-symbols-v2';
export const FEEDBACK_REVISION='feedback-supplement-1';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const sameSource=(a,b)=>a.type===b.type&&a.tag===b.tag&&a.sourceGeometry&&b.sourceGeometry&&['x','y','w','h'].every(k=>Math.abs(a.sourceGeometry.box[k]-b.sourceGeometry.box[k])<.25);
const edgeKey=w=>[w.from.component+':'+w.from.port,w.to.component+':'+w.to.port].sort().join('|');
// Supplement only the recognized dry-contact branches. Retain existing component
// identities, control states, other routes, cross-sheet links and reference pages.
export function supplementFeedback(project,pageId,record){
 const page=project.pages.find(p=>p.id===pageId);if(!page)throw Error('当前电路图页不存在');
 const out=structuredClone(project),target=out.pages.find(p=>p.id===pageId),old=out.components.filter(c=>c.pageId===pageId),fresh=record.project.components.map(c=>({...structuredClone(c),pageId,x:c.x+page.x,y:c.y+page.y})),byId=new Map(fresh.map(c=>[c.id,c]));
 const wires=record.project.wires.map(w=>({...structuredClone(w),pageId,points:(w.points||[]).map(p=>({x:p.x+page.x,y:p.y+page.y}))}));
 let contacts=0,banks=0,addedWires=0;const skipped=[];
 for(const field of fresh.filter(c=>c.type==='fieldContactNO')){
  const existingField=old.filter(c=>sameSource(c,field));if(existingField.length===1)continue;
  const legs=wires.filter(w=>[w.from,w.to].some(e=>e.component===field.id));
  if(legs.length!==2||legs.some(w=>w.confirmed!==true||w.evidence!=='independent_cable_core')){skipped.push(field.tag+'：两根独立引线未完整匹配');continue;}
  const terminalIds=[...new Set(legs.flatMap(w=>[w.from,w.to]).filter(e=>e.component!==field.id).map(e=>e.component))];
  const bank=terminalIds.length===1&&byId.get(terminalIds[0]);if(!bank?.type.startsWith('terminalStrip')||bank.sourceGeometry?.nodes?.length!==2){skipped.push(field.tag+'：未唯一找到两位端子组');continue;}
  const branch=wires.filter(w=>[w.from,w.to].some(e=>e.component===bank.id));if(branch.length!==4||branch.some(w=>w.confirmed!==true)){skipped.push(field.tag+'：端子上游接线未完整匹配');continue;}
  const map=new Map(),newComponents=[],lookup=c=>{
   if(map.has(c.id))return map.get(c.id);
   const matches=old.filter(o=>c.type==='junction'?o.type==='junction'&&distance(portPosition(o,'1'),portPosition(c,'1'))<1.2:sameSource(o,c));
   if(matches.length>1)throw Error('同一原图位置有多个元件');
   if(matches.length===1){const match=matches[0];if(c.type!=='junction'&&(distance(c,match)>.5||match.rotation!==c.rotation||JSON.stringify(match.sourceLayout?.ports)!==JSON.stringify(c.sourceLayout?.ports)))throw Error('元件已移动或端子已修改');map.set(c.id,match);return match;}
   if(c!==field&&c!==bank)throw Error('上游端子未唯一匹配');
   const n={...c,id:crypto.randomUUID()};map.set(c.id,n);newComponents.push(n);return n;
  };
  try{
   if(old.some(c=>c!==existingField[0]&&c.type==='fieldContactNO'&&distance(c,field)<8))throw Error('现场触点已人工调整');
   for(const w of branch)for(const e of [w.from,w.to])lookup(byId.get(e.component));
   const upper=branch.filter(w=>![w.from,w.to].some(e=>e.component===field.id));
   const lanes=upper.map(w=>{const e=[w.from,w.to].find(e=>e.component===bank.id),other=[w.from,w.to].find(e=>e.component!==bank.id),p=portPosition(bank,e.port),q=portPosition(byId.get(other.component),other.port);return{x:p.x,start:Math.min(p.y,q.y)};});
   const bottom=field.y+field.sourceLayout.height+4,lower=bank.y+bank.sourceLayout.height*.5,xs=lanes.map(l=>l.x),byOld=new Map(out.components.map(c=>[c.id,c]));
   const region=w=>{if(w.pageId!==pageId||w.crossReference||w.simulationOnly||w.medium)return false;const pts=[portPosition(byOld.get(w.from.component),w.from.port),...w.points||[],portPosition(byOld.get(w.to.component),w.to.port)];if(pts.some(p=>!p)||Math.max(...pts.map(p=>p.y))>bottom)return false;return lanes.some(l=>pts.every(p=>Math.abs(p.x-l.x)<1.3&&p.y>=l.start-1.3)&&pts.some(p=>p.y>l.start+3))||pts.every(p=>p.y>=lower-2&&p.x>=Math.min(...xs)-2&&p.x<=Math.max(...xs)+2);};
   const replace=out.wires.filter(region);
   if(replace.some(w=>!w.sourceConnection||w.confirmed!==true||!w.autoConnected))throw Error('此支路存在手动接线或停用线路，保留待核对');
   const converted=branch.map(w=>({...w,id:crypto.randomUUID(),from:{...w.from,component:lookup(byId.get(w.from.component)).id},to:{...w.to,component:lookup(byId.get(w.to.component)).id},feedbackSupplement:FEEDBACK_REVISION}));
   const replaceIds=new Set(replace.map(w=>w.id));out.wires=out.wires.filter(w=>!replaceIds.has(w.id));
   out.components.push(...newComponents);old.push(...newComponents);contacts+=newComponents.filter(c=>c.type==='fieldContactNO').length;banks+=newComponents.filter(c=>c.type.startsWith('terminalStrip')).length;
   const keys=new Set(out.wires.map(edgeKey));for(const w of converted)if(!keys.has(edgeKey(w))){out.wires.push(w);keys.add(edgeKey(w));addedWires++;}
   const used=new Set(out.wires.flatMap(w=>[w.from.component,w.to.component])),obsolete=new Set(replace.flatMap(w=>[w.from.component,w.to.component]));out.components=out.components.filter(c=>c.pageId!==pageId||c.type!=='junction'||!obsolete.has(c.id)||used.has(c.id));
  }catch(e){skipped.push(field.tag+'：'+e.message);}
 }
 target.feedbackRevision=FEEDBACK_REVISION;target.feedbackSupplement={contacts,banks,addedWires,skipped};
 return {project:out,contacts,banks,addedWires,skipped};
}
