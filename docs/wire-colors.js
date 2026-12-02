import {plcInputPort} from './plc-rules.js?v=plc-rules-v1';
import {terminalDescriptors} from './project-identity.js?v=public-generic-symbols-v2';
import {defs,node} from './symbols.js?v=public-generic-symbols-v2';

export const wireLabels={
 phase:'火线 L',neutral:'零线 N',pe:'保护地 PE',dcPlus:'直流正极',dcCommon:'直流负极 / 0V',
 bus:'通信',optical:'光纤',feedback:'输入 / 反馈',control:'控制输出',
};
const powerKinds=new Set(['phase','neutral','pe','dcPlus','dcCommon']);
const feedbackTypes=new Set(['fieldSignal2','fieldSignal3','fieldContactNO','fieldContactNC','brushContactNC']);
const busPorts={
 canChannel9:['2','7'],canSurge4:['IN1','IN2','OUT1','OUT2'],busTerminator:['1','2'],
};
const threePolePairs=[['1','2'],['3','4'],['5','6']];

function inheritBreakerColors(groups,components,root){
 const neighbors=new Map(),visited=new Set();
 const connect=(a,b)=>{
  if(!neighbors.has(a))neighbors.set(a,new Set());
  neighbors.get(a).add(b);
 };
 for(const c of components.values()){
  if(c.simulationBlocked||c.referenceOnly)continue;
  const model=defs[c.type]?.model;
  const pairs=model?.breakerOwner?model.pairs:
   c.type==='breaker'?[threePolePairs[0]]:
   ['breaker3','motorBreaker'].includes(c.type)?threePolePairs:[];
  for(const [line,load] of pairs||[]){
   if(c.hiddenPorts?.includes(line)||c.hiddenPorts?.includes(load))continue;
   const a=root(node(c,line)),b=root(node(c,load));
   if(a===b||!groups.has(a)||!groups.has(b))continue;
   connect(a,b);
   connect(b,a);
  }
 }
 for(const start of neighbors.keys()){
  if(visited.has(start))continue;
  const connected=[start],power=new Set();
  visited.add(start);
  for(let i=0;i<connected.length;i++){
   const key=connected[i];
   for(const kind of groups.get(key))if(powerKinds.has(kind))power.add(kind);
   for(const next of neighbors.get(key)){
    if(visited.has(next))continue;
    visited.add(next);
    connected.push(next);
   }
  }
  // Line and load terminals of one pole share a conductor role, regardless
  // of its position. Never override local evidence or infer a PE through it.
  if(power.size!==1||power.has('pe'))continue;
  const [kind]=power;
  for(const key of connected)if(groups.get(key).size===0)groups.get(key).add(kind);
 }
}

function labelKind(value){
 const text=String(value??'').normalize('NFKC').toUpperCase().trim()
  .replace(/^\d+\s*·\s*/,'').replace(/\s*[·.]?\s*[上下]$/,'').replaceAll('−','-');
 if(/^(PE\d*|YG|GN\/?YE)$/.test(text))return 'pe';
 if(/^(?:(?:\d+VAC|UPS)[-_])?N(?:[-_]\d+)?$/.test(text))return 'neutral';
 if(/^(?:(?:\d+VAC|UPS|YAW(?:[-_](?:BR|HT))?|HT)[-_])?L\d*(?:[-_]\d+)?$|^[1-6][LT][1-3]$/.test(text))return 'phase';
 if(/(?:^|[-_])0V(?:DC)?(?:[-_]\d+)?$|^(?:(?:DC|L)-|-\d{1,3}V(?:DC)?|M\d+)$/.test(text))return 'dcCommon';
 if(/(?:^|[-_])\+?[1-9]\d{0,2}V(?:DC)?(?:[-_]\d+)?$|^(?:DC|L)\+$/.test(text))return 'dcPlus';
 if(/^(?:CAN(?:[-_ ]?(?:H|L|HIGH|LOW|[1-9]\d*))?|RS[-_ ]?485(?:[-_ ]?[AB+-])?|MODBUS|ETH(?:ERNET)?|RJ45|PROFINET|PROFIBUS)$/.test(text))return 'bus';
 if(/反馈|\b(?:FEEDBACK|FB)\b/.test(text))return 'feedback';
 return null;
}

function portKind(c,port,terminals){
 if(!c||c.type==='junction'||c.hiddenPorts?.includes(port))return null;
 if(c.type==='pe')return 'pe';
 const source=c.sourceGeometry?.ports?.find(p=>p.id===port)?.label;
 const layout=c.sourceLayout?.ports?.find(([id])=>id===port)?.[3];
 const standard=defs[c.type]?.ports?.find(([id])=>id===port)?.[3];
 const terminal=terminals.get(c.id)?.find(row=>row.ports.includes(port));
 const marked=labelKind(terminal?.number)||labelKind(source)||labelKind(layout);
 if(marked)return marked;
 if(c.type==='dc')return port==='P'?'dcPlus':port==='N'?'dcCommon':null;
 if(c.type==='ac')return port==='P'?'phase':port==='N'?'neutral':null;
 if(c.type==='pageBoundary')return labelKind(c.tag);
 if((c.type==='plcDI'||c.type==='plcDO')&&port==='M')return 'dcCommon';
 if(c.type==='plcDO'&&port==='Q')return 'control';
 if(c.type==='proximity4Boundary')return {'1':'dcPlus','4':'dcCommon','2':'feedback','3':'feedback'}[port]||null;
 if(plcInputPort(c)===port||feedbackTypes.has(c.type)||c.type==='pressureOutput2'&&port==='Q')return 'feedback';
 if(busPorts[c.type]?.includes(port))return 'bus';
 const encoder=['encoder12','encoder','cmsEncoder4'].includes(c.type);
 if(encoder&&/^(?:\d+\s*·\s*)?[+-]?[ABNZ][+-]$/i.test(source||standard||''))return 'feedback';
 return labelKind(standard)||labelKind(port);
}

export function wireKinds(project){
 const components=new Map(project.components.map(c=>[c.id,c]));
 const terminals=new Map(),parents=new Map(),groups=new Map(),colors=new Map(),drawn=[];
 const root=key=>{
  while(parents.has(key)){
   const parent=parents.get(key),grandparent=parents.get(parent);
   if(grandparent)parents.set(key,grandparent);
   key=parent;
  }
  return key;
 };
 const join=(a,b)=>{
  const left=root(a),right=root(b);
  if(left!==right)parents.set(left,right);
 };
 // Follow confirmed conductors and each independent terminal pole, without following switches or loads.
 for(const c of components.values()){
  if(c.simulationBlocked||c.referenceOnly)continue;
  const rows=terminalDescriptors(c);
  if(!rows.length)continue;
  terminals.set(c.id,rows);
  for(const {ports:[a,b]} of rows)if(!c.hiddenPorts?.some(p=>p===a||p===b))join(node(c,a),node(c,b));
 }
 for(const w of project.wires){
  if(w.simulationOnly||w.confirmed===false)continue;
  const a=components.get(w.from.component),b=components.get(w.to.component);
  if(!a||!b)continue;
  if(w.medium==='optical'||defs[a.type]?.model?.medium==='optical'||defs[b.type]?.model?.medium==='optical'){
   colors.set(w.id,'optical');
   continue;
  }
  const key=node(a,w.from.port);
  join(key,node(b,w.to.port));
  drawn.push({w,key,a,b});
 }
 for(const {w,key,a,b} of drawn){
  const group=root(key);
  if(!groups.has(group))groups.set(group,new Set());
  const evidence=groups.get(group);
  for(const kind of [portKind(a,w.from.port,terminals),portKind(b,w.to.port,terminals),labelKind(w.crossReference?.signal)])if(kind)evidence.add(kind);
 }
 inheritBreakerColors(groups,components,root);
 for(const [group,evidence] of groups){
  const power=[...evidence].filter(kind=>powerKinds.has(kind));
  groups.set(group,power.length===1?power[0]:power.length>1?null:evidence.has('bus')?'bus':evidence.size===1?[...evidence][0]:null);
 }
 for(const {w,key} of drawn){
  const kind=groups.get(root(key));
  if(kind)colors.set(w.id,kind);
 }
 return colors;
}
