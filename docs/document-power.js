import {defs,defaultComponent,node} from './symbols.js?v=public-generic-symbols-v2';
import {analyzeProjectIdentity} from './project-identity.js?v=public-generic-symbols-v2';
import {evaluateCircuit,validateProject} from './circuit-solver.js?v=public-generic-symbols-v2';
function passiveNetworks(p,potential=false){
 const blocked=new Set(p.components.filter(c=>c.simulationBlocked).map(c=>c.id)),byId=new Map(p.components.map(c=>[c.id,c])),adj=new Map(),join=(a,b)=>{if(!adj.has(a))adj.set(a,new Set());if(!adj.has(b))adj.set(b,new Set());adj.get(a).add(b);adj.get(b).add(a);};
 for(const w of p.wires)if(w.confirmed!==false&&w.medium!=='optical'&&!w.documentPowerId&&![w.from,w.to].some(e=>blocked.has(e.component)||defs[byId.get(e.component)?.type]?.model?.medium==='optical'))join(w.from.component+':'+w.from.port,w.to.component+':'+w.to.port);
 for(const [a,b]of analyzeProjectIdentity(p).aliases)if(!blocked.has(a.slice(0,a.lastIndexOf(':')))&&!blocked.has(b.slice(0,b.lastIndexOf(':'))))join(a,b);
 for(const c of p.components.filter(c=>!blocked.has(c.id))){const m=defs[c.type]?.model;for(const [a,b]of m?.alwaysPairs||[])join(node(c,a),node(c,b));if(c.type==='terminal')join(node(c,'1'),node(c,'2'));if(potential&&(c.type==='motorBreaker'||m?.breakerOwner))for(const [a,b]of m?.pairs||[['1','2'],['3','4'],['5','6']])join(node(c,a),node(c,b));if(potential&&c.type==='contactor3')for(const [a,b]of [['1','2'],['3','4'],['5','6']])join(node(c,a),node(c,b));if(m&&!m.switch&&!m.threshold&&!m.supply&&!m.sensor&&!m.linkedBreaker)for(const [a,b]of m.pairs||[])join(node(c,a),node(c,b));}
 return start=>{const todo=[start],seen=new Set();for(let i=0;i<todo.length;i++){const n=todo[i];if(seen.has(n))continue;seen.add(n);todo.push(...adj.get(n)||[]);}return seen;};
}
// A root is a drawn external cable, not an arbitrary same-name rail. Phase pins
// must trace independently to one protection device's input; neutral must trace
// independently to a recognized N terminal. PE never becomes the return conductor.
export function documentPowerEntries(p){
 if(!p.documentRecognition)return [];const reach=passiveNetworks(p),entries=[],seen=new Set();
 for(const c of p.components.filter(c=>c.type==='fieldCable5'&&c.sourceGeometry?.boundary&&/400V\s*AC/i.test(c.description))){
  const pins=c.sourceGeometry.ports||[],pe=pins.find(t=>t.label==='PE');if(pins.length!==5||!pe)continue;
  const nets=new Map(pins.map(t=>[t.id,reach(node(c,t.id))]));
  const owners=p.components.filter(o=>o.pageId===c.pageId&&(o.type==='motorBreaker'||defs[o.type]?.model?.breakerOwner)).flatMap(owner=>[['1','3','5'],['2','4','6']].map(side=>({owner,phases:side.map(port=>pins.filter(t=>t!==pe&&nets.get(t.id).has(node(owner,port))))}))).filter(q=>q.phases.every(a=>a.length===1)&&new Set(q.phases.map(a=>a[0].id)).size===3);
  if(owners.length!==1)continue;const {owner,phases}=owners[0],phasePins=phases.map(a=>a[0]),neutral=pins.filter(t=>t!==pe&&!phasePins.includes(t));if(neutral.length!==1)continue;const n=neutral[0],nNet=nets.get(n.id);
  if(phasePins.some(t=>nNet.has(node(c,t.id)))||nNet.has(node(c,pe.id)))continue;
  if(!p.components.some(o=>o.pageId===c.pageId&&(defs[o.type]?.model?.supply||['spdACSingle','spdACThree'].includes(o.type))&&nNet.has(node(o,'N'))))continue;
  const key=JSON.stringify(phasePins.map(t=>[...nets.get(t.id)].sort()[0]));if(seen.has(key))continue;seen.add(key);
  const source=p.components.find(q=>q.documentPowerEntry===c.id&&q.documentPowerId);
  entries.push({id:c.id,pageId:c.pageId,tag:c.tag,kind:'threephase',voltageV:400,breakerId:owner.id,breakerTag:owner.tag,ports:[...phasePins.map((t,i)=>({phase:'L'+(i+1),port:t.id,label:t.label})),{phase:'N',port:n.id,label:n.label}],sourceId:source?.id,enabled:!!source?.state});
 }
 const potential=passiveNetworks(p,true);
 for(const page of p.pages)for(const evidence of page.source?.externalPowerEvidence||[]){const box=evidence.box;
  const banks=p.components.filter(c=>c.pageId===page.id&&c.type.startsWith('terminalStrip')&&c.sourceGeometry?.nodes?.length&&c.sourceGeometry.nodes.every(n=>n.x>box.x&&n.x<box.x+box.w&&n.y<box.y&&box.y-n.y<170));
  for(const bank of banks){const nodes=bank.sourceGeometry.nodes,labels=[...new Set(nodes.filter(n=>n.label!=='PE').map(n=>n.label))];if(labels.length!==2||!nodes.some(n=>n.label==='PE'))continue;
   const supplies=p.components.filter(c=>c.pageId===page.id&&defs[c.type]?.model?.supply),matches=[];for(const supply of supplies)for(const a of labels)for(const b of labels){if(a===b)continue;const phase=nodes.find(n=>n.label===a),neutral=nodes.find(n=>n.label===b);if(potential(node(bank,phase.slot+'A')).has(node(supply,'L'))&&potential(node(bank,neutral.slot+'A')).has(node(supply,'N')))matches.push({supply,phase,neutral});}
   if(matches.length!==1)continue;const {phase,neutral}=matches[0],phaseNet=reach(node(bank,phase.slot+'A')),neutralNet=reach(node(bank,neutral.slot+'A'));if(phaseNet.has(node(bank,neutral.slot+'A')))continue;const source=p.components.find(c=>c.documentPowerEntry===bank.id&&c.documentPowerId),owner=p.components.find(c=>c.pageId===page.id&&defs[c.type]?.model?.breakerOwner&&defs[c.type].ports.some(([port])=>phaseNet.has(node(c,port)))&&defs[c.type].ports.some(([port])=>neutralNet.has(node(c,port))));
   if(!owner)continue;entries.push({id:bank.id,pageId:page.id,tag:bank.tag+' · 230VAC外部供电',kind:'ac',voltageV:230,breakerId:owner.id,breakerTag:owner.tag,ports:[{phase:'P',port:phase.slot+'B',label:phase.label},{phase:'N',port:neutral.slot+'B',label:neutral.label}],sourceId:source?.id,enabled:!!source?.state});
  }
 }
 return entries;
}
export function addDocumentPower(p,entryId){
 const entry=documentPowerEntries(p).find(e=>e.id===entryId);if(!entry||entry.sourceId)throw Error('供电入口已变化或已配置，请重新核对。');
 const q=structuredClone(p),c=q.components.find(c=>c.id===entry.id),id=crypto.randomUUID(),source=defaultComponent(entry.kind,c.x,c.y+260,q.components);Object.assign(source,{tag:'外部供电 · '+c.tag,pageId:c.pageId,state:true,simulationOnly:true,documentPowerId:id,documentPowerEntry:c.id,ratings:{voltageV:entry.voltageV},description:'全图通断仿真外部供电边界：接在原图已画出的外部电缆入口；相线沿实体接线追至 '+entry.breakerTag+' 输入，N追至原图N端。PE保持独立；不模拟电压电流、外部变压器或PLC程序。'});q.components.push(source);
 q.wires.push(...entry.ports.map(t=>({id:crypto.randomUUID(),from:{component:source.id,port:t.phase},to:{component:c.id,port:t.port},confirmed:true,simulationOnly:true,documentPowerId:id,pageId:c.pageId,description:'外部供电仿真边界 → 原图电缆 '+t.label+'；非新增图内接线'})));
 validateProject(q);if(evaluateCircuit(q).shorts.length)throw Error('该入口与现有电源或接线存在冲突，未添加外部供电。');return q;
}
export function removeDocumentPower(p,sourceId){const source=p.components.find(c=>c.id===sourceId&&c.documentPowerId&&c.documentPowerEntry);if(!source)throw Error('未找到外部供电边界。');const q=structuredClone(p);q.components=q.components.filter(c=>c.id!==sourceId);q.wires=q.wires.filter(w=>w.documentPowerId!==source.documentPowerId&&w.from.component!==sourceId&&w.to.component!==sourceId);validateProject(q);return q;}
