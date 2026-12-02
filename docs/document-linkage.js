import {moduleSupplyPlan} from './module-supply.js?v=public-generic-symbols-v2';
import {analyzeProjectIdentity,confirmIdentityGroup,terminalDescriptors,family,identitySignature} from './project-identity.js?v=public-generic-symbols-v2';
import {defs,coilTypes} from './symbols.js?v=public-generic-symbols-v2';
const sheet=s=>String(Number(s)),portKey=e=>e.component+':'+e.port;
// Any IEC-style designation (letters with a number, optional prefixes); identity still needs a unique owner and a printed cross reference.
const TAG_LIKE=/^(?=.*[A-Za-z])[-=+]?[A-Za-z0-9_.+=-]{2,20}$/;  // includes plain names ("ppe", "FC_D") used by some drawings
// Sheet numbers come from the title block when it can be read; otherwise learn "PDF page = sheet + k"
// from the printed cross references themselves (the offset that sends most references to a page carrying the same tag).
function sheetMapping(p){
 const pageNo=q=>q?.source?.page,pageOf=c=>pageNo(p.pages.find(q=>q.id===c.pageId)),norm=t=>String(t||'').trim().toUpperCase();
 const byTag=new Map();for(const c of p.components){const t=norm(c.tag);if(!t)continue;if(!byTag.has(t))byTag.set(t,[]);byTag.get(t).push(c);}
 const votes=new Map();
 for(const c of p.components)for(const r of c.documentEvidence?.deviceReferences||[])for(const o of byTag.get(norm(c.tag))||[]){
  if(o===c||o.pageId===c.pageId)continue;const k=pageOf(o)-Number(r.sheet);if(Number.isFinite(k)&&Math.abs(k)<=30)votes.set(k,(votes.get(k)||0)+1);}
 const best=[...votes].sort((a,b)=>b[1]-a[1])[0],k=best?best[0]:0;
 return q=>q?.source?.sheet??(pageNo(q)!=null?String(pageNo(q)-k):undefined);
}
const recognizedTag=c=>!!c.sourceGeometry&&!c.sourceGeometry.temporaryTag&&(!c.sourceGeometry.tagInference||c.sourceGeometry.manualReview)&&['associated','reviewed'].includes(c.documentEvidence?.tagStatus)&&!c.simulationBlocked;
const verifiedSurgeOwner=c=>defs[c.type]?.model?.statusOwner&&['11','12','14'].every(id=>c.sourceGeometry?.ports?.some(p=>p.id===id&&p.label===id));
const standbyPins=c=>c.sourceGeometry?.ports?.map(p=>p.id).sort().join('/')==='11/12/14'&&c.sourceGeometry.ports.every(p=>p.id===p.label);
const hasChangeoverShape=c=>standbyPins(c)&&c.sourceGeometry.evidence?.some(e=>['vertical_changeover_numbered_stubs_blade_and_nc_overhang','three_terminal_conversion_contact_with_blade_and_nc_stem'].includes(e.feature));
function surgeOwnerFor(p,c){
 const signature=identitySignature(c,true),owners=p.components.filter(o=>recognizedTag(o)&&verifiedSurgeOwner(o)&&identitySignature(o)===signature);
 if(owners.length!==1||p.components.some(o=>identitySignature(o)===signature&&defs[o.type]?.model?.breakerOwner))return null;
 return owners[0];
}
function verifyTerminalContinuation(c,group){
 const inference=c.sourceGeometry?.tagInference,prior=group.members.find(o=>o!==c&&o.pageId===c.pageId&&o.sourceGeometry?.id===inference?.fromGroup&&recognizedTag(o));
 if(inference?.source!=='continuous_terminal_numbers_and_shared_cable_band'||inference.tag!==c.tag||!prior)return false;
 const explicitPages=new Set(group.members.filter(recognizedTag).map(o=>o.pageId));
 const numbers=o=>terminalDescriptors(o).filter(t=>t.known).map(t=>t.number);
 const labels=group.members.flatMap(numbers),sequence=labels.map(Number).sort((a,b)=>a-b);
 const before=numbers(prior).map(Number),after=numbers(c).map(Number);
 return explicitPages.size>=2&&after.length>=2&&before.length>=2&&after[0]===Math.max(...before)+1&&
  labels.every(n=>/^[1-9]\d*$/.test(n))&&sequence.every((n,i)=>n===i+1);
}
function ownerForFamily(o,f){
 const model=defs[o.type]?.model;
 switch(f){
 case 'relay':return coilTypes.includes(o.type);
 case 'braking-resistor':return o.type==='brakingResistor';
 case 'thermal':return !!model?.thermalOwner;
 case 'surge':return !!model?.statusOwner;
 case 'emergency':return !!model?.emergencyOwner;
 default:return o.type==='motorBreaker'||!!model?.breakerOwner;
 }
}
// Only a full-document import may establish automatic identities. Manual page merges stay explicit.
export function establishDocumentLinkage(p,signatures=null){
 if(!p.documentRecognition)return p;
 const mapSheet=sheetMapping(p),sheetOf=c=>mapSheet(p.pages.find(q=>q.id===c.pageId));
 // A generically recognized "button" whose name belongs to exactly one coil elsewhere in the document, and which
 // prints a cross reference to that coil's sheet, is that coil's contact (page-level recognition could not see the coil).
 if(!signatures){const norm=t=>String(t||'').trim().toUpperCase(),coils=new Map();
  for(const c of p.components)if(coilTypes.includes(c.type)&&c.tag){const k=norm(c.tag);coils.set(k,coils.has(k)?null:c);}
  for(const c of p.components){
   if(!c.sourceGeometry?.generic||!['buttonNO','buttonNC'].includes(c.type))continue;
   const coil=coils.get(norm(c.tag));if(!coil||coil.pageId===c.pageId)continue;
   const target=sheet(sheetOf(coil));if(!(c.documentEvidence?.deviceReferences||[]).some(r=>sheet(r.sheet)===target))continue;
   c.type=c.type==='buttonNO'?'contactNO':'contactNC';c.ref=c.tag;
   c.description=(c.description||'')+'；整份图纸中唯一同名线圈在另一页，且本处印有指向该页的交叉引用，判为其辅助触点';
  }}
 // A generic single-pole protective switch named like a unique multi-pole protective switch elsewhere in the document
 // is that switch's auxiliary contact (control circuits repeat the breaker's tag at its auxiliary contacts).
 if(!signatures){const norm=t=>String(t||'').trim().toUpperCase(),multi=c=>c.type==='motorBreaker'||/^thermalBreaker[2-4]$|^motorBreakerMain3$|^fourPoleRCD$/.test(c.type),owners=new Map();
  for(const c of p.components)if(multi(c)&&c.tag){const k=norm(c.tag);owners.set(k,owners.has(k)?null:c);}
  for(const c of p.components){
   if(!c.sourceGeometry?.generic||c.type!=='thermalBreaker1'||!owners.get(norm(c.tag)))continue;
   const nc=!!c.sourceGeometry.geoNC,ids=nc?['21','22']:['13','14'],map={'1':ids[0],'2':ids[1]};
   c.type=nc?'breakerAuxNC':'breakerAuxNO';c.ref=c.tag;c.sourceGeometry.ports=(c.sourceGeometry.ports||[]).map(q=>({...q,id:map[q.id]||q.id}));
   for(const w of p.wires||[])for(const end of [w.from,w.to])if(end?.component===c.id&&map[end.port])end.port=map[end.port];
   c.description=(c.description||'')+'；整份图纸中唯一同名多极保护开关在别处，判为其辅助触点';
  }}
 // A full numbered changeover with an explicit device label can be identified
 // from the unique SPD body carrying the same three printed dry-contact pins.
 for(const c of p.components){
  if(signatures&&!signatures.has(identitySignature(c,true)))continue;
  if(!['breakerAuxChangeover','spdAuxChangeover'].includes(c.type)||!recognizedTag(c)||!hasChangeoverShape(c)||!surgeOwnerFor(p,c))continue;
  const name=defs.spdAuxChangeover.name,description='原图 11/12/14 转换遥信触点，关联同位号浪涌保护器。';
  Object.assign(c,{type:'spdAuxChangeover',ref:c.tag,sourceName:name,description});
  Object.assign(c.sourceGeometry,{type:c.type,displayName:name,description});
 }
 const decisions=[];
 for(const g of analyzeProjectIdentity(p).groups.filter(g=>g.crossPage)){
  if(signatures&&!signatures.has(g.signature))continue;
  let reason='';
  if(g.conflict)reason='同位号器件类型或定时参数冲突';
  else if(!TAG_LIKE.test(g.members[0].tag)||g.members.some(c=>!recognizedTag(c)&&!(g.family==='terminal'&&verifyTerminalContinuation(c,g))))reason='位号或端子存在推断、歧义或未识别来源';
  else if(g.family==='terminal'){
   if(g.members.some(c=>!c.sourceGeometry.nodes?.length||!terminalDescriptors(c).some(t=>t.known)||c.sourceGeometry.nodes.some(n=>n.label===undefined)))reason='缺少原图端子编号';
  }else{
   const owners=g.members.filter(c=>ownerForFamily(c,g.family));
   if(owners.length!==1)reason='尚未找到唯一线圈或保护主器件';
   else{const owner=owners[0],ownerSheet=sheetOf(owner);for(const pageId of g.pages.filter(id=>id!==owner.pageId)){
    const members=g.members.filter(c=>c.pageId===pageId),target=sheetOf(members[0]);
    const printedStatus=g.family==='surge'&&members.every(c=>c.type==='spdAuxChangeover'&&hasChangeoverShape(c)&&surgeOwnerFor(p,c)===owner);
    if(!printedStatus&&(!ownerSheet||!target||!members.some(c=>c.documentEvidence.deviceReferences.some(r=>sheet(r.sheet)===sheet(ownerSheet)))&&!owner.documentEvidence.deviceReferences.some(r=>sheet(r.sheet)===sheet(target))))reason='缺少指向主器件图页的印刷交叉引用';
   }}
  }
  if(!reason&&!g.confirmed){
   const priorIds=new Set(p.crossPage?.links?.map(l=>l.id));
   const evidence=g.family==='terminal'?(g.members.some(c=>c.sourceGeometry.tagInference)?
    'same_document_numbered_bank_and_verified_cable_continuation':'same_document_explicit_bank_and_numbered_levels'):
    g.family==='surge'&&g.members.some(hasChangeoverShape)?'same_document_unique_surge_owner_and_printed_changeover_pins':'same_document_unique_owner_and_printed_device_reference';
   confirmIdentityGroup(p,g.signature);
   for(const l of p.crossPage.links.filter(l=>l.signature===g.signature&&!priorIds.has(l.id)))Object.assign(l,{automatic:true,evidence});
  }
  decisions.push({signature:g.signature,tag:g.members[0].tag,family:g.family,automatic:!reason,reason:reason||'位号、类型及原图证据匹配'});
 }
 if(!signatures)for(const source of documentSupplyPlan(p).suppressed){const c=p.components.find(c=>c.id===source.component);c.requiresDocumentSupply=true;}
 const previous=signatures?(p.documentRecognition.linkage?.identities||[]).filter(d=>!signatures.has(d.signature)):[];
 p.documentRecognition.linkage={revision:'multi-sheet-2',identities:[...previous,...decisions]};
 return p;
}
// An imported page's ideal test supply is a fallback for a standalone page. Once its
// incoming arrow has a reciprocal cross-sheet route, the actual upstream must supply it.
// Use the route even when manually disabled: breaking a route must never restore local power.
export function documentSupplyPlan(p){
 if(!p.documentRecognition)return {suppressed:[],standalone:[],issues:[]};
 const cross=p.wires.filter(w=>['unique_printed_sheets_reciprocal_references_and_exact_signal','unique_printed_sheets_reciprocal_grids_and_compatible_signal'].includes(w.crossReference?.evidence)),endpoints=new Map();
 for(const w of cross)for(const e of [w.from,w.to]){const k=portKey(e);if(!endpoints.has(k))endpoints.set(k,[]);endpoints.get(k).push(w.id);}
 const adj=new Map(),join=(a,b)=>{if(!adj.has(a))adj.set(a,new Set());if(!adj.has(b))adj.set(b,new Set());adj.get(a).add(b);adj.get(b).add(a);};
 for(const w of p.wires.filter(w=>!w.crossReference&&w.confirmed!==false&&w.medium!=='optical'))join(portKey(w.from),portKey(w.to));
 for(const [a,b]of analyzeProjectIdentity(p).aliases)join(a,b);
 for(const c of p.components){const m=defs[c.type]?.model;for(const [a,b]of m?.alwaysPairs||[])join(c.id+':'+a,c.id+':'+b);if(m&&!m.switch&&!m.threshold&&!m.supply&&!m.sensor)for(const [a,b]of m.pairs||[])join(c.id+':'+a,c.id+':'+b);}
 const reachMemo=new Map(),reach=start=>{if(reachMemo.has(start))return reachMemo.get(start);const seen=new Set(),todo=[start];for(let i=0;i<todo.length;i++){const n=todo[i];if(seen.has(n))continue;seen.add(n);todo.push(...adj.get(n)||[]);}for(const n of seen)reachMemo.set(n,seen);return seen;},linkedAt=(c,t)=>[...reach(c.id+':'+t.id)].flatMap(n=>endpoints.get(n)||[]);
 const suppressed=[],standalone=[],issues=[];
 for(const c of p.components.filter(c=>['dc','ac','threephase'].includes(c.type)&&c.sourceGeometry?.boundary)){
  const ports=(c.sourceGeometry.ports||[]).filter(t=>t.side==='in');
  const linked=ports.filter(t=>linkedAt(c,t).length);
  const knownUpstream=ports.some(t=>t.reference&&p.pages.some(page=>String(page.source?.sheet)===t.reference.match(/^\/(\d+(?:\.\d+)?)[/-]/)?.[1]));
  if(p.documentRecognition.fullScope||p.documentRecognition.complete||linked.length||knownUpstream||c.requiresDocumentSupply===true){const entry={component:c.id,pageId:c.pageId,tag:c.tag,links:[...new Set(linked.flatMap(t=>linkedAt(c,t)))],missingPorts:ports.filter(t=>!linked.includes(t)).map(t=>t.label||t.id)};suppressed.push(entry);if(entry.missingPorts.length)issues.push({kind:'partial-upstream',component:c.id,pageId:c.pageId,message:c.tag+'：部分来线尚未建立跨页连接；本页测试源已停用，缺相/缺回线不会自动补电'});}
  else standalone.push({component:c.id,pageId:c.pageId,tag:c.tag});
 }
 return {suppressed,standalone,issues};
}
export function documentLinkageAudit(p){
 const identity=analyzeProjectIdentity(p),supply=documentSupplyPlan(p),cross=p.wires.filter(w=>w.crossReference),local=p.wires.filter(w=>!w.crossReference&&!w.simulationOnly),pageBy=id=>p.pages.find(v=>v.id===id),moduleSupply=moduleSupplyPlan(p,identity),issues=[...supply.issues,...moduleSupply.issues];
 for(const c of p.components)if(c.simulationBlocked)issues.push({kind:'blocked-terminal',component:c.id,pageId:c.pageId,message:c.tag+'：'+c.simulationBlocked});
 for(const g of identity.groups.filter(g=>g.crossPage&&!g.confirmed))issues.push({kind:'device-identity',component:g.members[0].id,pageId:g.members[0].pageId,message:g.members[0].tag+'：'+(p.documentRecognition?.linkage?.identities?.find(d=>d.signature===g.signature)?.reason||'跨页身份尚未确认')});
 for(const c of p.components.filter(c=>defs[c.type]?.reference||defs[c.type]?.model?.linkedBreaker||defs[c.type]?.model?.linkedStatus||c.type==='thermal')){
  if(c.referenceOnly)continue;const f=family(c),owners=p.components.filter(o=>ownerForFamily(o,f));
  if(!owners.some(o=>identity.key(o)===identity.key(c,true)))issues.push({kind:'missing-owner',component:c.id,pageId:c.pageId,message:c.tag+'：未找到已关联的线圈/保护主器件'});
 }
 const a=p.documentRecognition?.audit;
 const stats={moduleSupplyBound:moduleSupply.bindings.length,moduleSupplyPending:moduleSupply.issues.length,pages:p.pages.length,crossConnected:cross.filter(w=>w.confirmed===true).length,crossPending:cross.filter(w=>w.confirmed!==true).length,linkedDevices:identity.groups.filter(g=>g.crossPage&&g.confirmed).length,pendingDevices:identity.groups.filter(g=>g.crossPage&&!g.confirmed).length,localConnected:local.filter(w=>w.confirmed===true).length,localPending:local.filter(w=>w.confirmed===false).length,suppressedSources:supply.suppressed.length,externalSources:supply.standalone.length,unresolvedReferences:a?.unresolved?.length||0,unclassified:a?.stats?.unknown||0,untyped:a?.stats?.untyped||0,failed:a?.stats?.failed||0,issues:issues.length};
 return {stats,issues,supply,links:cross.map(w=>({id:w.id,...w.crossReference,confirmed:w.confirmed===true,fromName:pageBy(p.components.find(c=>c.id===w.from.component)?.pageId)?.name,toName:pageBy(p.components.find(c=>c.id===w.to.component)?.pageId)?.name})),status:stats.failed||stats.localPending||stats.crossPending||stats.pendingDevices||stats.unresolvedReferences||stats.unclassified||stats.untyped||issues.length?'needs-review':'checks-passed',scope:'已检查端子、跨页引用与器件关联一致性；未分类图形及接口内部功能仍须对照原PDF核对，不等同于整份图纸零遗漏。'};
}
