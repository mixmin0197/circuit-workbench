import {documentAudit,pageRecord,RECOGNITION_REVISION} from './document-network.js?v=public-generic-symbols-v2';
import {documentLinkageAudit,establishDocumentLinkage} from './document-linkage.js?v=public-generic-symbols-v2';
import {analyzeProjectIdentity,identitySignature} from './project-identity.js?v=public-generic-symbols-v2';
import {portPosition} from './symbols.js?v=public-generic-symbols-v2';
import {tracePage} from './vector-trace.js?v=public-generic-symbols-v2';
import * as pdfjs from './vendor/pdf.min.mjs';

const json=JSON.stringify,pin=e=>e.component+':'+e.port,wireKey=w=>[pin(w.from),pin(w.to)].sort().join('|');
const pointKey=p=>[Math.round(p.x*100),Math.round(p.y*100)].join(',');
const aux=c=>['breakerAuxNO','breakerAuxChangeover','spdAuxChangeover'].includes(c.type);
const dcSPD=c=>['spdDCFeed','spdDCFeedStatus'].includes(c.type);
const rectKey=b=>b&&[b.x,b.y,b.w,b.h].map(v=>Math.round(v*100)).join(',');
const namespaced=c=>c&&identitySignature(c,aux(c));
const makeIndex=(rows,key)=>{const index=new Map();for(const row of rows){const k=key(row);index.set(k,index.has(k)?null:row);}return index;};
const componentsFor=(p,id)=>p.components.filter(c=>c.pageId===id);
const wireRoute=w=>{const points=w.points||[];return JSON.stringify((pin(w.from)<pin(w.to)?points:points.slice().reverse()).map(pointKey));};
const translated=(p,page)=>({x:p.x+page.x,y:p.y+page.y});

export function findLinkageRepairs(project){
 const signatures=new Set(),pages=new Set(),byId=new Map(project.components.map(c=>[c.id,c]));
 const identities=analyzeProjectIdentity(project);
 for(const issue of documentLinkageAudit(project).issues){
  const c=byId.get(issue.component);
  if(!c||!c.sourceGeometry||!['device-identity','missing-owner'].includes(issue.kind))continue;
  const signature=namespaced(c),group=identities.groups.find(g=>g.signature===signature);
  const members=group?.members||[c],hasLegacySurge=members.some(c=>c.type==='breakerAuxNO'&&c.sourceGeometry?.generic&&c.sourceGeometry.printedLabels?.includes('11')&&c.sourceGeometry.printedLabels.includes('14'))&&
   project.components.some(o=>namespaced(o)===signature&&['spdACThree','spdACSingle','spdDCFeed'].includes(o.type));
  const hasInferredTerminal=group?.family==='terminal'&&group.members.some(o=>o.sourceGeometry?.tagInference?.source==='continuous_terminal_numbers_and_shared_cable_band');
  if(!hasLegacySurge&&!hasInferredTerminal)continue;
  signatures.add(signature);
  for(const o of project.components.filter(o=>namespaced(o)===signature))pages.add(o.pageId);
 }
 const unresolved=(project.documentRecognition?.audit?.unresolved||[]).filter(r=>r.ref?.sourceGrid!=null);
 for(const {page,ref} of unresolved){
  const a=project.pages.find(p=>p.source?.page===page),b=project.pages.filter(p=>p.source?.sheet===ref.targetSheet);
  if(a&&b.length===1){pages.add(a.id);pages.add(b[0].id);}
 }
 return {signatures,pages:project.pages.filter(p=>pages.has(p.id)),unresolved};
}

function relocate(record,page){
 return {components:record.project.components.map(c=>({...c,pageId:page.id,...translated(c,page)})),
  wires:record.project.wires.map(w=>({...w,pageId:page.id,points:(w.points||[]).map(p=>translated(p,page))}))};
}

function pageDelta(project,page,legacy,newRecord,signatures,{requireFreeEndpoints=false,matchGeneratedJunctions=false}={}){
 const before=relocate(legacy,page),fresh=relocate(newRecord,page),live=componentsFor(project,page.id);
 const key=c=>{
  if(c.type==='junction')return 'junction:'+pointKey(portPosition(c,'1'));
  if(aux(c)&&signatures.has(namespaced(c)))return 'contact:'+namespaced(c);
  if(dcSPD(c))return 'dc-spd:'+namespaced(c)+':'+rectKey(c.sourceGeometry?.box);
  return json([c.type,c.tag,rectKey(c.sourceGeometry?.box),pointKey(c)]);
 };
 const oldIndex=makeIndex(before.components,key),newIndex=makeIndex(fresh.components,key),savedIndex=makeIndex(live,key);
 const ids=p=>new Map(p.components.map(c=>[c.id,c])),oldIds=ids(before),newIds=ids(fresh);
 const edge=(w,map)=>[w.from,w.to].map(e=>json([key(map.get(e.component)),e.port])).sort().join('|');
 const oldEdges=makeIndex(before.wires,w=>edge(w,oldIds)),newEdges=makeIndex(fresh.wires,w=>edge(w,newIds));
 const changedType=c=>{const prev=oldIndex.get(key(c));return prev&&prev.type!==c.type;};
 const dropped=before.components.filter(c=>!newIndex.has(key(c))),added=fresh.components.filter(c=>!oldIndex.has(key(c))),retyped=fresh.components.filter(changedType);
 const removed=before.wires.filter(w=>!newEdges.has(edge(w,oldIds))),inserted=fresh.wires.filter(w=>!oldEdges.has(edge(w,newIds)));
 const freshToLive=new Map();
 const touched=new Set([...added,...retyped,...inserted.flatMap(w=>[newIds.get(w.from.component),newIds.get(w.to.component)])]);
 // Junction labels are generated in trace order and may differ between versions.
 const sameTag=(c,prev)=>c.tag===prev.tag||matchGeneratedJunctions&&c.type==='junction'&&/^J\d+$/.test(c.tag)&&/^J\d+$/.test(prev.tag);
 const componentUnchanged=(c,prev)=>c&&prev&&c.type===prev.type&&pointKey(c)===pointKey(prev)&&sameTag(c,prev)&&c.ref===prev.ref&&
  (c.rotation||0)===(prev.rotation||0)&&json(c.sourceLayout?.ports)===json(prev.sourceLayout?.ports);
 function resolveOld(c){
  const k=key(c),equivalent=savedIndex.get(k);
  if(!componentUnchanged(equivalent,c))throw Error('原图元件已调整或有重叠');
  return equivalent;
 }
 for(const c of fresh.components){
  const k=key(c),prev=oldIndex.get(k),saved=savedIndex.get(k);
  if(!touched.has(c)){
   if(componentUnchanged(saved,prev))freshToLive.set(c.id,saved.id);
   continue;
  }
  if(newIndex.get(k)!==c)throw Error('新识别元件位置不唯一');
  if(prev){freshToLive.set(c.id,resolveOld(prev).id);continue;}
  if(savedIndex.has(k)||live.some(o=>o.type!=='junction'&&!o.sourceGeometry&&Math.hypot(o.x-c.x,o.y-c.y)<24))throw Error('新端子位置已有工程元件');
  freshToLive.set(c.id,c.id);
 }
 const local=project.wires.filter(w=>w.pageId===page.id&&!w.crossReference),existing=makeIndex(local,wireKey);
 const remap=(w,map)=>({...w,from:{...w.from,component:map(w.from.component)},to:{...w.to,component:map(w.to.component)}});
 const removeIds=new Set(removed.map(w=>{
  if(!oldEdges.get(edge(w,oldIds)))throw Error('原图接线位置不唯一');
  const expected=remap(w,id=>resolveOld(oldIds.get(id)).id),current=existing.get(wireKey(expected));
  if(!current||!current.sourceConnection||!current.autoConnected||current.confirmed!==true||wireRoute(current)!==wireRoute(expected))throw Error('发现已编辑或停用的接线');
  return current.id;
 }));
 const removeComponents=new Set(dropped.map(c=>resolveOld(c).id)),updates=new Map(retyped.map(c=>[freshToLive.get(c.id),c]));
 for(const w of project.wires){
  if(removeIds.has(w.id))continue;
  for(const e of [w.from,w.to]){
   if(removeComponents.has(e.component))throw Error('原接线点仍与工程中的其他线路相连');
   const update=updates.get(e.component);
   if(update&&!update.sourceLayout?.ports.some(p=>p[0]===e.port))throw Error('元件端子仍与工程中的其他线路相连');
  }
 }
 const newWires=inserted.map(w=>remap(w,id=>freshToLive.get(id)));
 if(newWires.some(w=>!w.from.component||!w.to.component||w.confirmed!==true||existing.has(wireKey(w))&&!removeIds.has(existing.get(wireKey(w))?.id)))throw Error('新接线无法唯一接入原工程');
 if(requireFreeEndpoints){
  const newPins=new Set(newWires.flatMap(w=>[pin(w.from),pin(w.to)]));
  if(project.wires.some(w=>!removeIds.has(w.id)&&(newPins.has(pin(w.from))||newPins.has(pin(w.to)))))
   throw Error('待补端子已有接线，保留核对');
 }
 project.components=project.components.filter(c=>!removeComponents.has(c.id)).map(c=>{
  const update=updates.get(c.id);
  if(!update)return c;
  return {...c,type:update.type,x:update.x,y:update.y,ref:update.ref,contactPair:update.contactPair,sourceName:update.sourceName,
   sourceGeometry:update.sourceGeometry,sourceLayout:update.sourceLayout,documentEvidence:update.documentEvidence,description:update.description,
   referenceOnly:update.referenceOnly,hiddenPorts:update.hiddenPorts};
 });
 project.components.push(...added);
 project.wires=project.wires.filter(w=>!removeIds.has(w.id));
 project.wires.push(...newWires);
 return {freshToLive,changes:added.length+retyped.length+removeIds.size+newWires.length};
}

export function findOffsetCableRepairs(project){
 const components=new Map(project.components.map(c=>[c.id,c])),byPin=new Map();
 for(const w of project.wires){
  for(const [a,b] of [[w.from,w.to],[w.to,w.from]]){
   if(components.get(a.component)?.type!=='immersionHeater')continue;
   const key=pin(a);
   if(!byPin.has(key))byPin.set(key,[]);
   byPin.get(key).push({w,other:components.get(b.component)});
  }
 }
 const pages=new Set(project.components.filter(c=>{
  if(c.type!=='immersionHeater'||!c.sourceGeometry)return false;
  const live=byPin.get(c.id+':L')||[],neutral=byPin.get(c.id+':N')||[];
  return live.length===1&&live[0].other?.type==='junction'&&live[0].w.evidence==='continuous_vector_wire'&&
   neutral.some(({w,other})=>w.confirmed===true&&w.evidence==='independent_cable_core'&&other?.type.startsWith('terminalStrip'));
 }).map(c=>c.pageId));
 return project.pages.filter(p=>pages.has(p.id)&&Number.isInteger(p.source?.page));
}

export function findShieldOutlineRepairs(project,wireColors){
 const channels=new Map(project.components.filter(c=>c.type==='signalChannel5'&&c.sourceGeometry).map(c=>[c.id,c]));
 const pages=new Set();
 for(const wire of project.wires){
  if(wireColors.get(wire.id)!=='pe'||wire.crossReference)continue;
  for(const e of [wire.from,wire.to]){
   const channel=channels.get(e.component);
   if(channel&&/^[1-4]$/.test(e.port))pages.add(channel.pageId);
  }
 }
 return project.pages.filter(p=>pages.has(p.id)&&Number.isInteger(p.source?.page));
}

export function findProximityRepairs(project){
 const checked=new Set(project.components.filter(c=>c.type==='proximity4Boundary').map(c=>c.pageId));
 const signals=new Map();
 for(const c of project.components){
  if(c.type!=='signalInterface1'||!c.sourceGeometry||!c.description?.includes('LOW SPEED')||!/^\d+A\d+\.IN0[01]$/.test(c.tag))continue;
  if(!signals.has(c.pageId))signals.set(c.pageId,new Set());
  signals.get(c.pageId).add(c.tag);
 }
 return project.pages.filter(p=>!checked.has(p.id)&&signals.get(p.id)?.size===2&&Number.isInteger(p.source?.page));
}

const wiringRepairs={
 offset:{legacyOffsetCableGeometry:true,
  matches:r=>r.cables.some(c=>c.cores.some(core=>core.evidence?.includes('offset_cable_core_with_printed_number_and_load_port')))},
 shield:{legacyShieldOutlineGeometry:true,matches:r=>r.cableScreens?.some(s=>s.rails?.length===2)},
 proximity:{legacyProximityGeometry:true,matches:r=>r.devices?.some(d=>d.type==='proximity4Boundary')},
};

export async function repairSheetWiring(project,pdf,jobs,onProgress=()=>{}){
 const next=structuredClone(project),skipped=[];
 const appliedKinds=new Set();
 let changes=0;
 for(const [i,{page,kind}] of jobs.entries()){
  onProgress(i+1,jobs.length);
  let pg;
  try{
   const number=page.source.page;
   pg=await pdf.getPage(number);
   const {matches,...legacyGeometry}=wiringRepairs[kind];
   const freshTrace=await tracePage(pg,pdfjs.OPS,{whole:true});
   if(!matches(freshTrace))continue;
   const options={whole:true,...legacyGeometry};
   const legacy=pageRecord(await tracePage(pg,pdfjs.OPS,options),number,project.name,options);
   const fresh=pageRecord(freshTrace,number,project.name);
   const applied=pageDelta(next,page,legacy,fresh,new Set(),{
    requireFreeEndpoints:true,matchGeneratedJunctions:kind!=='offset',
   }).changes;
   if(!applied)continue;
   changes+=applied;
   appliedKinds.add(kind);
   const stats=next.documentRecognition.audit?.stats;
   for(const field of ['devices','ports','connections'])if(Number.isFinite(stats?.[field]))
    stats[field]+=fresh.stats[field]-legacy.stats[field];
  }catch(error){skipped.push(`PDF 第 ${page.source.page} 页 · ${error.message}`);}
  finally{pg?.cleanup();}
 }
 return {project:next,changes,appliedKinds,skipped};
}

const recognizedEntry=(entry,page,ref)=>entry.page===page&&entry.ref.text===ref;
export async function repairDocumentLinkage(project,pdf,plan,onProgress=()=>{}){
 const next=structuredClone(project),records=[],remappedIds=new Map(),skipped=[],audit=next.documentRecognition.audit;
 let changes=0,links=0;
 for(const [i,page] of plan.pages.entries()){
  onProgress(i+1,plan.pages.length);
  const pg=await pdf.getPage(page.source.page);
  try{
   const options={whole:true,legacyCrossPageGeometry:true,legacyDeviceCoverage:true},baseline=pageRecord(await tracePage(pg,pdfjs.OPS,options),page.source.page,project.name,options);
   const record=pageRecord(await tracePage(pg,pdfjs.OPS,{whole:true,legacyDeviceCoverage:true}),page.source.page,project.name);
   const applied=pageDelta(next,page,baseline,record,plan.signatures);
   for(const [from,to] of applied.freshToLive)remappedIds.set(from,to);
   changes+=applied.changes;
   records.push(record);
   if(audit?.stats&&applied.changes)for(const k of ['devices','ports','connections','unknown','untyped'])audit.stats[k]+=record.stats[k]-baseline.stats[k];
  }catch(error){skipped.push(`PDF 第 ${page.source.page} 页 · ${error.message}`);}
  finally{pg.cleanup();}
  await new Promise(resolve=>setTimeout(resolve,0));
 }
 for(const link of documentAudit(records).links){
  if(!plan.unresolved.some(r=>recognizedEntry(r,link.fromPage,link.fromRef)||recognizedEntry(r,link.toPage,link.toRef)))continue;
  const from={...link.from,component:remappedIds.get(link.from.component)},to={...link.to,component:remappedIds.get(link.to.component)};
  if(!from.component||!to.component||next.wires.some(w=>w.crossReference&&(wireKey(w)===wireKey({from,to})||[pin(w.from),pin(w.to)].some(p=>[pin(from),pin(to)].includes(p)))))continue;
  const updated={...link,id:'cross-repair-'+crypto.randomUUID(),from,to};
  next.wires.push({id:crypto.randomUUID(),from,to,points:[],crossReference:updated,confirmed:true,autoConnected:true,
   description:`跨页 ${link.signal}：${link.fromRef} ↔ ${link.toRef}；已核对原图两端引用`});
  audit.links.push(updated);
  audit.unresolved=audit.unresolved.filter(r=>!recognizedEntry(r,link.fromPage,link.fromRef)&&!recognizedEntry(r,link.toPage,link.toRef));
  audit.stats.crossPageCandidates=audit.links.length;
  links++;
 }
 establishDocumentLinkage(next,plan.signatures);
 const remaining=documentLinkageAudit(next).issues.filter(i=>['missing-owner','device-identity'].includes(i.kind)&&plan.signatures.has(namespaced(next.components.find(c=>c.id===i.component)))).length;
 if(!skipped.length&&!remaining&&!audit?.unresolved?.some(r=>plan.unresolved.some(old=>recognizedEntry(old,r.page,r.ref.text))))next.documentRecognition.repairRevision=RECOGNITION_REVISION;
 return {project:next,links,changes,remaining,skipped};
}
