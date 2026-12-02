import {coilControlRoute,outputControlTargets} from './control-route.js?v=public-generic-symbols-v2';
import {family} from './project-identity.js?v=public-generic-symbols-v2';
import {coilTypes,defs,referenceTypes} from './symbols.js?v=public-generic-symbols-v2';

const endpointKey=({component,port})=>JSON.stringify([component,port]);

export function relatedCircuitLocations(project,source,identity,port){
 const pages=new Map(project.pages.map(page=>[page.id,page]));
 const components=new Map(project.components.map(c=>[c.id,c]));
 const locations=new Map();
 const add=(c,reason,terminal)=>{
  if(!c||c.id===source.id||!pages.has(c.pageId)||c.simulationOnly)return;
  const row=locations.get(c.id)||{component:c,page:pages.get(c.pageId),reasons:new Set(),terminals:new Set()};
  row.reasons.add(reason);
  if(terminal)row.terminals.add(terminal);
  locations.set(c.id,row);
 };

 // Device identity can include auxiliary contacts or terminals from other
 // sheets. Use the established identity keys so unconfirmed matches stay out.
 if(family(source)){
  const key=identity.key(source,true);
  const group=identity.groups.find(g=>g.members.includes(source));
  if(group&&!group.conflict)for(const c of group.members){
   if(identity.key(c,true)===key&&!c.referenceOnly)add(c,'同一器件');
  }
 }
 if(source.type==='plcDO'){
  for(const c of outputControlTargets(project,source,identity)){
   if(!c.referenceOnly)add(c,coilTypes.includes(c.type)?'控制线圈':'关联触点');
  }
 }else if(coilTypes.includes(source.type)||referenceTypes.includes(source.type)){
  const control=coilControlRoute(project,source.id);
  for(const id of control?.outputs||[])add(components.get(id),'上游 PLC 输出','Q');
 }

 // Traverse the local conductors on each pin separately. Stop at the first
 // cross-sheet link on every branch, without traversing switches or loads.
 const local=new Map(),crossing=new Map();
 const append=(index,key,value)=>{
  if(!index.has(key))index.set(key,[]);
  index.get(key).push(value);
 };
 const join=(a,b)=>{
  append(local,endpointKey(a),endpointKey(b));
  append(local,endpointKey(b),endpointKey(a));
 };
 for(const wire of project.wires){
  if(wire.confirmed===false||wire.simulationOnly)continue;
  const a=components.get(wire.from.component),b=components.get(wire.to.component);
  if(a?.pageId===source.pageId&&b?.pageId===source.pageId){
   join(wire.from,wire.to);
  }else if(wire.crossReference&&wire.confirmed===true){
   if(a?.pageId===source.pageId)append(crossing,endpointKey(wire.from),wire.to);
   if(b?.pageId===source.pageId)append(crossing,endpointKey(wire.to),wire.from);
  }
 }
 for(const c of project.components){
  if(c.pageId!==source.pageId||c.simulationBlocked)continue;
  const model=defs[c.type].model;
  const terminalPairs=family(c)==='terminal'?model?.pairs||[]:[];
  const pairs=c.type==='terminal'?[['1','2']]:[...model?.alwaysPairs||[],...terminalPairs];
  for(const [a,b] of pairs)join({component:c.id,port:a},{component:c.id,port:b});
 }

 const pins=(source.sourceLayout?.ports||defs[source.type].ports)
  .map(([id])=>id).filter(id=>!source.hiddenPorts?.includes(id)&&(!port||id===port));
 const starts=pins.map(port=>endpointKey({component:source.id,port})),queue=[...starts],visited=new Set();
 for(let index=0;index<queue.length;index++){
  const key=queue[index];
  if(visited.has(key))continue;
  visited.add(key);
  for(const end of crossing.get(key)||[])add(components.get(end.component),'跨页接线',end.port);
  queue.push(...local.get(key)||[]);
 }

 // A purely local circuit can still offer its directly connected symbols.
 if(!locations.size)for(const key of visited){
  if(starts.includes(key))continue;
  const [id,pin]=JSON.parse(key),c=components.get(id);
  if(c&&c.type!=='junction'&&!c.referenceOnly)add(c,'本页接线',pin);
 }

 return [...locations.values()].sort((a,b)=>
  Number(a.page.id===source.pageId)-Number(b.page.id===source.pageId)||
  (a.page.source?.page??0)-(b.page.source?.page??0)||
  a.component.tag.localeCompare(b.component.tag,'zh-CN',{numeric:true})
 );
}
