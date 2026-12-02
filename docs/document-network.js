import {pageTextInfo,classifyDocumentPages,partitionDocument} from './document-sections.js?v=page-sections-v1';
import {drawingTitle} from './circuit-overview.js?v=public-generic-symbols-v2';
import {terminalNumberConflict} from './terminal-bridges.js?v=document-linkage-v2';
import {establishDocumentLinkage} from './document-linkage.js?v=public-generic-symbols-v2';
import {traceProject} from './trace-transfer.js?v=public-generic-symbols-v2';
import {defs} from './symbols.js?v=public-generic-symbols-v2';
import {terminalDescriptors,analyzeProjectIdentity} from './project-identity.js?v=public-generic-symbols-v2';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),norm=s=>String(s||'').normalize('NFKC').trim();
export const DOCUMENT_ENGINE='whole-document-1';
export const RECOGNITION_REVISION='cross-page-repair-1';
// EPLAN writes the far end and its place: "-KM11:1 /15.2:A" (terminal 1 of KM11, sheet 15, column 2, row A); the arrow sits at the text's end.
function eplanReference(text){const m=String(text).trim().match(/^(?:(\S+)\s+)?\/(\d+)\.(\d+):([A-H])$/);return m?{sheet:m[2],grid:m[3]+m[4],farEnd:m[1]||''}:null;}
function boxGap(p,b){const x0=b.x,x1=b.x+b.w,y0=b.y-b.h,y1=b.y,rot=b.direction&&Math.abs(b.direction.y)>.7;const X0=rot?b.x-b.h:x0,X1=rot?b.x:x1,Y0=rot?b.y-b.w:y0,Y1=rot?b.y:y1;
 return Math.hypot(Math.max(0,Math.min(X0,X1)-p.x,p.x-Math.max(X0,X1)),Math.max(0,Math.min(Y0,Y1)-p.y,p.y-Math.max(Y0,Y1)));}
// A short lead is usable only if it continues the arrow along its center axis.
function shortReferenceLead(leads,triangle,center){
 const vertices=triangle.commands.slice(0,3).map(([,x,y])=>({x,y}));
 const candidates=leads.filter(l=>{
  if(dist(l.a,l.b)<=6)return false;
  const vertical=Math.abs(l.a.x-l.b.x)<.5,horizontal=Math.abs(l.a.y-l.b.y)<.5;
  if(!vertical&&!horizontal)return false;
  const axis=vertical?'y':'x',perpendicular=vertical?'x':'y';
  const tip=vertices.find(p=>Math.abs(p[perpendicular]-center[perpendicular])<1);
  if(!tip||Math.abs(l.a[perpendicular]-tip[perpendicular])>.8)return false;
  const base=vertices.filter(p=>p!==tip);
  if(base.length!==2||Math.abs(base[0][axis]-base[1][axis])>1)return false;
  const attachment=[l.a,l.b].sort((a,b)=>dist(a,center)-dist(b,center));
  const sign=Math.sign(tip[axis]-base[0][axis]);
  const delta=sign*(attachment[1][axis]-attachment[0][axis]);
  return !!sign&&(Math.abs(attachment[0][axis]-base[0][axis])<3&&delta<0||Math.abs(attachment[0][axis]-tip[axis])<2&&delta>0);
 });
 return candidates.length===1?candidates[0]:null;
}
export function offPageReferences(g,blocks,{legacyCrossPageGeometry=false}={}){const out=[];for(const ref of blocks){const ep=eplanReference(ref.text),match=ep?[ref.text,ep.sheet,ep.grid]:ref.text.match(/^\/(\d+(?:\.\d+)?)[/-](\d+)$/);if(!match)continue;const center=ref.center||{x:ref.x+ref.w/2,y:ref.y-ref.h/2},triangles=(g.paths||[]).filter(p=>(p.filled&&p.commands.length===4||ep&&p.commands.length===5&&p.commands.at(-1)[0]==='Z'&&p.commands.slice(1,4).every(c=>c[0]==='L'))&&p.w>=3&&p.h>=3&&p.w<15&&p.h<15&&(ep?boxGap({x:p.x+p.w/2,y:p.y+p.h/2},ref)<14:dist({x:p.x+p.w/2,y:p.y+p.h/2},center)<32)).sort((a,b)=>dist(a,center)-dist(b,center));if(!triangles.length)continue;const t=triangles[0],tc={x:t.x+t.w/2,y:t.y+t.h/2},gap=l=>Math.min(dist(l.a,tc),dist(l.b,tc)),leads=(g.primitives||[]).filter(l=>!l.dashed&&gap(l)<9),line=leads.filter(l=>dist(l.a,l.b)>12).sort((a,b)=>gap(a)-gap(b))[0]||!legacyCrossPageGeometry&&shortReferenceLead(leads,t,tc);if(!line)continue;const point=dist(line.a,tc)<dist(line.b,tc)?line.a:line.b,vertical=Math.abs(line.a.x-line.b.x)<1;
const labels=ep?[]:blocks.filter(b=>/^(?=.*[A-Za-z])[A-Za-z0-9_.+\-]+$/.test(b.text)&&b.text!=='PE'&&b.x>g.width*.06&&b.y>g.height*.08&&b.y<g.height*.87).map(b=>{const rotated=b.direction?Math.abs(b.direction.y)>.7:Math.abs((b.center?.x??b.x+b.w/2)-b.x)<b.h&&b.w>b.h*1.5;
 const perpendicular=vertical?(rotated?Math.abs(b.x-point.x):Infinity):rotated?Infinity:Math.abs(b.y-point.y);
 const along=vertical?Math.min(Math.abs(b.y-point.y),Math.abs((b.center?.y??b.y)*2-b.y-point.y)):Math.min(Math.abs(b.x-point.x),Math.abs(b.x+b.w-point.x));
 return {b,score:perpendicular*12+along,perpendicular,along};}).filter(q=>q.perpendicular<12&&q.along<85).sort((a,b)=>a.score-b.score);const signal=labels[0]?.b.text||'';
 const headers=blocks.filter(b=>/^\d{1,2}$/.test(b.text)&&b.y<g.height*.075&&b.y>g.height*.02).sort((a,b)=>a.x-b.x),header=headers.reduce((best,b)=>!best||Math.abs(b.x-point.x)<Math.abs(best.x-point.x)?b:best,null);
 // Column from the frame header; EPLAN references add the row letter from the left frame margin.
 let sourceGrid=headers.length===10&&!ep?header.text:null;
 if(ep&&headers.length>=6&&headers.length<=12){const colEdges=headers.map(b=>b.center?.x??b.x+b.w/2),col=colEdges.reduce((bi,x,i)=>Math.abs(x-point.x)<Math.abs(colEdges[bi]-point.x)?i:bi,0);
  const rows=blocks.filter(b=>/^[A-H]$/.test(b.text)&&b.x<g.width*.04).sort((a,b)=>a.y-b.y),row=rows.reduce((best,b)=>!best||Math.abs((b.center?.y??b.y)-point.y)<Math.abs((best.center?.y??best.y)-point.y)?b:best,null);
  if(row)sourceGrid=headers[col].text+row.text;}
 out.push({id:'ref-'+out.length,targetSheet:match[1],targetGrid:match[2],sourceGrid,text:ref.text,signal: norm(signal),point,box:{x:ref.x,y:ref.y-ref.h,w:ref.w,h:ref.h},evidence:'printed_reference_triangle_and_external_lead'});
}return out;}
export function referenceDevices(g,blocks,known=[],options){return offPageReferences(g,blocks,options).filter(r=>!known.some(d=>d.ports?.some(p=>dist(p,r.point)<3))).map((r,i)=>({id:'whole-boundary-'+i,type:'pageBoundary',tag:r.signal||r.text,displayName:'跨页信号接口',boundary:true,box:{x:r.point.x-5,y:r.point.y-5,w:10,h:10},ports:[{id:'1',label:r.signal||r.text,...r.point}],offPage:r,description:'原图跨页引用 '+r.text+'；目标图页和信号名匹配后仍可回原图核对。',geometryDetected:true,confirmed:false,review:true}));}
export function pageRecord(result,page,filename,options){const sheetCandidates=result.blocks.filter(b=>/^\d+(?:\.\d+)?$/.test(b.text)&&b.x>result.width*.88&&b.y>result.height*.90&&b.y<result.height*.97&&b.h>=8).sort((a,b)=>b.h-a.h||a.y-b.y),sheet=sheetCandidates[0]?.text||titleBlockSheet(result)||null,sheetScope=sheetCandidates[0]?null:titleBlockScope(result);const p=traceProject(result,'data:image/png;base64,AAAA',filename,page);delete p.background;for(const c of p.components){if(c.sourceLayout?.paths.length>1000){c.sourceLayout.paths=[{commands:[['M',0,0],['L',c.sourceLayout.width,0],['L',c.sourceLayout.width,c.sourceLayout.height],['L',0,c.sourceLayout.height],['Z']],filled:false}];c.artworkReduced=true;c.description+='；该处图形过密，编辑层简化显示，请对照原PDF核对。';}}const unknown=(result.unmatchedSymbols||[]).map(d=>({box:d.box,reason:d.reason})),untyped=(result.candidates||[]).filter(c=>!result.devices.some(d=>d.tag===c.code||d.tag?.split('.').includes(c.code))).map(c=>({code:c.code,kind:c.kind,x:c.x,y:c.y}));const ports=p.components.flatMap(c=>(c.sourceLayout?.ports||defs[c.type].ports).filter(v=>!c.hiddenPorts?.includes(v[0])).map(v=>({component:c.id,type:c.type,tag:c.tag,port:v[0],label:v[3]||v[0],x:c.x+v[1],y:c.y+v[2]})));const refs=offPageReferences(result,result.blocks,options).map(ref=>{const near=ports.filter(p=>dist({x:p.x/4,y:p.y/4},ref.point)<3),own=near.filter(p=>p.type==='pageBoundary'&&dist({x:p.x/4,y:p.y/4},ref.point)<.5),matches=own.length===1?own:near;  // the reference's own boundary port wins over a junction drawn into its arrowhead
return{...ref,endpoint:matches.length===1?{component:matches[0].component,port:matches[0].port}:null,attachment:matches.length===1?'unique_port':matches.length?'ambiguous_ports':'unattached'};});
// A blank arrow label can inherit a name only from an already confirmed,
// same-page wire net with one printed signal name. No contacts, loads, or
// simulation-only supply assumptions are crossed to recover this evidence.
{const adj=new Map(),join=(a,b)=>{if(!adj.has(a))adj.set(a,new Set());if(!adj.has(b))adj.set(b,new Set());adj.get(a).add(b);adj.get(b).add(a);},key=e=>e.component+':'+e.port;
 for(const w of p.wires)if(w.confirmed===true&&!w.simulationOnly&&w.medium!=='optical')join(key(w.from),key(w.to));
 for(const [a,b]of analyzeProjectIdentity(p).aliases)join(a,b);for(const c of p.components){if(c.type==='terminal')join(c.id+':1',c.id+':2');for(const [a,b]of defs[c.type]?.model?.alwaysPairs||[])join(c.id+':'+a,c.id+':'+b);if(c.type.startsWith('terminalStrip'))for(const [a,b]of defs[c.type]?.model?.pairs||[])join(c.id+':'+a,c.id+':'+b);}
 const printed=refs.filter(r=>r.signal&&r.endpoint);for(const ref of refs.filter(r=>!r.signal&&r.endpoint)){const seen=new Set(),todo=[key(ref.endpoint)];for(let i=0;i<todo.length;i++){const n=todo[i];if(seen.has(n))continue;seen.add(n);todo.push(...adj.get(n)||[]);}const names=[...new Set(printed.filter(r=>seen.has(key(r.endpoint))).map(r=>r.signal))];if(names.length===1){ref.signal=names[0];ref.signalEvidence='same_page_confirmed_wire_net_and_unique_printed_signal';}}
}
// Preserve the printed device references as evidence for cross-sheet coil/contact identity.
 const textH=(()=>{const hs=result.blocks.filter(t=>String(t.text).trim().length<=4).map(t=>t.h).filter(h=>h>0).sort((x,y)=>x-y);return Math.max(2.5,Math.min(12,hs[hs.length>>1]||5));})();
for(const c of p.components){const d=c.sourceGeometry;if(!d)continue;const b=d.drawingBox||d.box;const references=result.blocks.map(t=>({t,r:parseCrossReference(t.text)})).filter(({t,r})=>r&&t.x>=b.x-Math.max(35,8*textH)&&t.x<=b.x+b.w+Math.max(40,8*textH)&&t.y>=b.y-Math.max(24,5*textH)&&t.y<=b.y+b.h+Math.max(25,7*textH)).map(({t,r})=>({text:t.text,sheet:r.sheet,grid:r.grid,format:r.format}));const label=result.labelAudit?.find(a=>a.deviceId===d.id);c.documentEvidence={tagStatus:label?.status||(d.generic&&d.tag?'associated':'unverified'),deviceReferences:references};}
// Unconverted geometry stays in the audit, never becomes a hidden conductor.
for(const c of p.components)if(terminalNumberConflict(c,terminalDescriptors(c)))c.simulationBlocked='重复端子编号缺少原图实体桥接，须核对后修正；该元件暂不参与通断求解';delete p.traceDraft;p.notes=[];return{page,sheet,...(sheetScope?{sheetScope}:{}),sectionTextInfo:pageTextInfo(result.blocks,result.width,result.height),drawingTitle:drawingTitle(result.blocks,result.width,result.height),width:result.width,height:result.height,project:p,inventory:p.components.filter(c=>c.type!=='junction').map(c=>({id:c.id,tag:c.tag,type:c.type,name:c.sourceName||defs[c.type].name,ports:(c.sourceLayout?.ports||defs[c.type].ports).filter(v=>!c.hiddenPorts?.includes(v[0])).map(v=>({id:v[0],label:v[3]||v[0]})),referenceOnly:!!c.referenceOnly})),refs,unknown,untyped,unresolved:(result.pageCircuit||result.partialCircuit)?.unresolved||[],unsupported:!result.blocks.length?'缺少文本层，需OCR与图形识别':null,stats:{devices:p.components.filter(c=>c.type!=='junction').length,ports:ports.filter(p=>p.type!=='junction').length,connections:p.wires.filter(w=>!w.simulationOnly).length,unknown:unknown.length,untyped:untyped.length},externalPowerEvidence:(result.shapes||[]).filter(b=>b.detected==='rectangle'&&b.w>150&&b.h>20&&b.h<85).map(box=>({kind:'ac',voltageV:230,box,text:result.blocks.filter(b=>b.x>box.x&&b.x<box.x+box.w&&b.y>box.y&&b.y<box.y+box.h).map(b=>b.text).join(' ')})).filter(e=>/230V\s*AC/i.test(e.text)),engine:DOCUMENT_ENGINE};}
// Leading zeros distinguish schematic sheets from terminal/BOM sections.
const canonicalSheet=s=>String(s??'').normalize('NFKC').trim();
export function sectionedRecords(records){const decisions=classifyDocumentPages(records.filter(r=>r&&!r.error).map(r=>({id:'pdf-'+r.page,page:r.page,info:r.sectionTextInfo||{title:r.drawingTitle||''}})));return records.map(r=>({...r,documentSection:decisions.get('pdf-'+r.page)||r.documentSection}));}
export function documentAudit(records){
 records=sectionedRecords(records);const all=records;records=records.filter(r=>r.documentSection?.kind!=='reference');
 const pages=records.filter(r=>r&&!r.error),sheetMap=new Map(),sk=(p,x)=>(p.sheetScope||'')+'|'+canonicalSheet(x);for(const p of pages){if(!p.sheet)continue;const k=sk(p,p.sheet);if(!sheetMap.has(k))sheetMap.set(k,[]);sheetMap.get(k).push(p);}
 const links=[],unresolved=[],seen=new Set(),sameGrid=(a,b)=>a.sourceGrid!=null&&b.sourceGrid!=null&&String(a.targetGrid)===String(b.sourceGrid)&&String(b.targetGrid)===String(a.sourceGrid);
 const compatible=(a,b)=>!a.signal||!b.signal||a.signal===b.signal;
 for(const p of pages)for(const ref of p.refs){
  if(!p.sheet||(sheetMap.get(sk(p,p.sheet))||[]).length!==1){unresolved.push({page:p.page,ref,reason:'本页图号缺失或重复'});continue;}
  const targets=sheetMap.get(sk(p,ref.targetSheet))||[];if(!ref.endpoint||targets.length!==1){unresolved.push({page:p.page,ref,reason:!ref.endpoint?'跨页箭头尚未唯一接入端子':'目标图号缺失或重复'});continue;}
  const target=targets[0],back=target.refs.filter(q=>canonicalSheet(q.targetSheet)===canonicalSheet(p.sheet)&&q.endpoint);
  const exact=back.filter(q=>ref.signal&&q.signal===ref.signal),local=p.refs.filter(q=>canonicalSheet(q.targetSheet)===canonicalSheet(ref.targetSheet)&&q.signal===ref.signal&&q.endpoint);
  let reverse=exact,gridEvidence=false;
  if(!ref.signal||exact.length!==1||local.length!==1){
   reverse=back.filter(q=>sameGrid(ref,q)&&compatible(ref,q));
   if(reverse.length===1){const reciprocal=p.refs.filter(q=>q.endpoint&&canonicalSheet(q.targetSheet)===canonicalSheet(target.sheet)&&sameGrid(q,reverse[0])&&compatible(q,reverse[0]));if(reciprocal.length!==1)reverse=[];else gridEvidence=true;}
  }
  if(reverse.length!==1){unresolved.push({page:p.page,ref,reason:!ref.signal?'缺少信号名或唯一双向坐标':local.length>1?'本页存在多个同名同目标引用':exact.length>1?'目标页存在多个同名反向引用':'目标页未找到同名反向引用'});continue;}
  const opposite=reverse[0],key=[p.page+':'+ref.id,target.page+':'+opposite.id].sort().join('|');if(seen.has(key))continue;seen.add(key);
  links.push({id:'cross-'+links.length,fromPage:p.page,toPage:target.page,signal:ref.signal||opposite.signal||'未标名 '+p.sheet+'/'+ref.sourceGrid+' ↔ '+target.sheet+'/'+opposite.sourceGrid,from:ref.endpoint,to:opposite.endpoint,fromRef:ref.text,toRef:opposite.text,...(gridEvidence?{gridEvidence:{fromGrid:ref.sourceGrid,toGrid:opposite.sourceGrid,rule:'reciprocal_printed_grid_and_compatible_signals'}}:{}),evidence:gridEvidence?'unique_printed_sheets_reciprocal_grids_and_compatible_signal':'unique_printed_sheets_reciprocal_references_and_exact_signal',confirmed:false});
 }
const tags=new Map();for(const p of pages)for(const c of p.inventory){const key=c.tag;if(!key||/临时/.test(key))continue;if(!tags.has(key))tags.set(key,[]);tags.get(key).push({page:p.page,id:c.id,type:c.type});}return{stats:{pages:all.length,completed:all.filter(r=>r&&!r.error).length,circuitPages:pages.length,referencePages:all.filter(r=>r.documentSection?.kind==='reference').length,failed:all.filter(r=>r?.error).length,devices:pages.reduce((n,p)=>n+p.inventory.length,0),ports:pages.reduce((n,p)=>n+p.inventory.reduce((a,c)=>a+c.ports.length,0),0),connections:pages.reduce((n,p)=>n+p.stats.connections,0),unknown:pages.reduce((n,p)=>n+p.stats.unknown,0),untyped:pages.reduce((n,p)=>n+p.stats.untyped,0),crossPageCandidates:links.length,blocked:pages.reduce((n,p)=>n+p.project.components.filter(c=>c.simulationBlocked).length,0)},links,unresolved,shared:[...tags].filter(([,m])=>new Set(m.map(q=>q.page)).size>1).map(([tag,members])=>({tag,members})),engine:DOCUMENT_ENGINE};}
export function documentProject(records,{name='整份PDF电路工程',documentId=null,totalPages=null}={}){records=sectionedRecords(records);const audit=documentAudit(records);let p={schema:'circuit-builder/1',name,components:[],wires:[],notes:[],pages:[],crossPage:{links:[]},documentRecognition:{documentId,engine:DOCUMENT_ENGINE,repairRevision:RECOGNITION_REVISION,audit,fullScope:!!totalPages,complete:!!totalPages&&records.length===totalPages&&records.every(r=>r&&!r.error),sourceRetained:!!documentId,activePage:null}};for(const r of records.filter(r=>r&&!r.error)){const pageId='pdf-'+r.page,x=((r.page-1)%4)*5200,y=Math.floor((r.page-1)/4)*4000;p.pages.push({id:pageId,documentSection:r.documentSection,name:`PDF第${r.page}页${r.sheet?' · 图号'+r.sheet:''}`,x,y,width:r.width*4,height:r.height*4,source:{documentId,page:r.page,sheet:r.sheet,drawingTitle:r.drawingTitle||'',externalPowerEvidence:r.externalPowerEvidence||[]}});p.components.push(...r.project.components.map(c=>({...structuredClone(c),pageId,x:c.x+x,y:c.y+y})));p.wires.push(...r.project.wires.map(w=>({...structuredClone(w),pageId,points:(w.points||[]).map(q=>({x:q.x+x,y:q.y+y})),confirmed:w.confirmed===true})));}p.documentRecognition.activePage=p.pages.find(q=>p.components.some(c=>c.pageId===q.id))?.id||p.pages[0]?.id;for(const link of audit.links){p.wires.push({id:crypto.randomUUID(),from:link.from,to:link.to,points:[],crossReference:link,confirmed:true,autoConnected:true,description:`跨页 ${link.signal}：${link.fromRef} ↔ ${link.toRef}；图号、引用与端子双向唯一匹配，已自动联动`});}p=partitionDocument(p);establishDocumentLinkage(p);return p;}
export function inventoryCSV(records){const rows=[['PDF页','图号','位号','类型','端子','端子标记']];for(const r of sectionedRecords(records).filter(r=>r&&!r.error&&r.documentSection?.kind!=='reference'))for(const c of r.inventory)for(const t of c.ports)rows.push([r.page,r.sheet||'',c.tag,c.name,t.id,t.label]);return '\uFEFF'+rows.map(row=>row.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n');}

// Sheet numbers restart per drawing section ("位置号 SD" / "HZ"); references stay inside their section.
function titleBlockScope(result){const low=result.blocks.filter(b=>b.y>result.height*.85),k=low.find(b=>/^(?:位置号|位置代号|Location)$/.test(String(b.text).trim()));
 if(!k)return null;const v=low.filter(b=>Math.abs(b.y-k.y)<4&&b.x>k.x+k.w&&b.x-k.x<220&&/^[A-Z0-9_.+=-]{1,12}$/.test(String(b.text).trim())).sort((a,b)=>a.x-b.x)[0];return v?String(v.text).trim():null;}
// Chinese title blocks print the sheet as "第 15 页" in separate text runs: the number between 第 and 页 on one line, bottom of the page.
function titleBlockSheet(result){const low=result.blocks.filter(b=>b.y>result.height*.85),first=low.filter(b=>String(b.text).trim()==='第');
 for(const f of first){const end=low.find(b=>String(b.text).trim()==='页'&&Math.abs(b.y-f.y)<4&&b.x>f.x&&b.x-f.x<120);if(!end)continue;
  const n=low.filter(b=>/^\d{1,4}$/.test(String(b.text).trim())&&Math.abs(b.y-f.y)<4&&b.x>f.x&&b.x<end.x);if(n.length===1)return String(n[0].text).trim();}
 return null;}
// Printed cross references, as the common CAD tools write them. Returns the referenced sheet and grid.
// Bare "28.9" is not accepted: it is indistinguishable from cross-sections and ratings.
export function parseCrossReference(text){const s=String(text).trim();let m;
 if((m=s.match(/^(\d+(?:\.\d+)?)\/(\d+)$/)))return {sheet:m[1],grid:m[2],format:'sheet/column'};             // 28/9
 if((m=s.match(/^(?:[&=+][A-Za-z0-9_.]+)*\/(\d+)\.(\d+[A-Za-z]?)$/)))return {sheet:m[1],grid:m[2],format:'eplan'};  // /28.9  &ELU/1.5  =A1+B/12.3
 if((m=s.match(/^(?:\S+\s+)?\/(\d+)\.(\d+):([A-H])$/)))return {sheet:m[1],grid:m[2]+m[3],format:'eplan-column-row'};  // /15.4:B  2 /4.2:C  -KM11:1 /15.2:A
 if((m=s.match(/^\(?(\d{1,3})-([A-Z]\d{1,2}|\d{1,2}[A-Z]?)\)?$/)))return {sheet:m[1],grid:m[2],format:'sheet-grid'}; // 5-C3  28-9
 return null;}
