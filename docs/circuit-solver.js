import {plcInputPort,plcOutputRequested} from './plc-rules.js?v=plc-rules-v1';
import {restoreDocumentSections} from './document-sections.js?v=page-sections-v1';
import {moduleSupplyPlan} from './module-supply.js?v=public-generic-symbols-v2';
import {documentSupplyPlan} from './document-linkage.js?v=public-generic-symbols-v2';
import {analyzeProjectIdentity,thermalTripped} from './project-identity.js?v=public-generic-symbols-v2';
import {defs,node,coilTypes,loadTypes,referenceTypes} from './symbols.js?v=public-generic-symbols-v2';
const pair=(c,a,b)=>[node(c,a),node(c,b)];
export function canForceCoil(c){
 return !!c&&!c.referenceOnly&&!c.simulationBlocked&&coilTypes.includes(c.type)&&
  !['timerON','timerOFF'].includes(c.type)&&!defs[c.type].model?.chargeDelay;
}

export function evaluateCircuit(project,previous={},now=0,{forcedCoilIds=[]}={}){
 const supplyPlan=documentSupplyPlan(project),suppressedSources=new Set(supplyPlan.suppressed.map(c=>c.component)),disableControlDemos=!!(project.documentRecognition||project.pages?.length>1);if(disableControlDemos)for(const c of project.components)if(c.controlDemoId)suppressedSources.add(c.id);
 const blocked=project.documentRecognition?project.components.filter(c=>c.simulationBlocked):[];if(blocked.length){const ids=new Set(blocked.map(c=>c.id));project={...project,components:project.components.filter(c=>!ids.has(c.id)),wires:project.wires.filter(w=>!ids.has(w.from.component)&&!ids.has(w.to.component))};}
 const identity=analyzeProjectIdentity(project),key=(c,ref=false)=>identity.key(c,ref);
 const moduleSupply=moduleSupplyPlan(project,identity);
 const components=project.components,byId=Object.fromEntries(components.map(c=>[c.id,c]));
 const coils=components.filter(c=>coilTypes.includes(c.type)),modules=components.filter(c=>(['transformer','plcDO'].includes(c.type)||defs[c.type].model?.supply||defs[c.type].model?.sensor||defs[c.type].model?.poweredSwitch||defs[c.type].model?.coupled));
 const rules=modules.filter(c=>c.type==='plcDO'&&c.plcRule?.enabled).map(output=>{
  const input=byId[output.plcRule.inputId];
  return {output,input,port:plcInputPort(input)};
 });
 let plcRuleInputs=Object.fromEntries(rules.map(({output})=>[output.id,null]));
 const warnings=[...(disableControlDemos&&project.components.some(c=>c.controlDemoId)?['单页控制演示测试源在多图纸工程中已停用']:[]),...moduleSupply.issues.map(i=>i.message),...identity.issues.map(i=>i.message),...supplyPlan.issues.map(i=>i.message)];if(blocked.length)warnings.push(blocked.length+' 个端子编号冲突的元件已隔离，修正前不参与通断求解');let invalid=identity.issues.some(i=>i.kind==='terminal-conflict'||i.kind==='identity-conflict');if(components.some(c=>defs[c.type].model&&(defs[c.type].model.boundary||Object.keys(defs[c.type].model).length===0)))warnings.push('含接口边界元件：内部功能未建模，端子不会自行产生信号或供电');const tags=new Set(),owners=new Map();for(const c of coils){if(tags.has(key(c))&&(owners.get(key(c))||[]).some(owner=>!identity.shared(owner,c))){warnings.push(`线圈位号重复：${c.tag}；已停止本电路求解，请为不同线圈使用唯一位号`);invalid=true;}tags.add(key(c));owners.set(key(c),[...owners.get(key(c))||[],c]);}
 // The override changes the mechanical contact state only. Electrical drive is still measured at A1/A2.
 const requestedForces=new Set(forcedCoilIds);
 const forcedKeys=new Set(coils.filter(c=>requestedForces.has(c.id)&&canForceCoil(c)).map(c=>key(c)));
 const appliedForceIds=coils.filter(c=>canForceCoil(c)&&forcedKeys.has(key(c))).map(c=>c.id);
 for(const c of components.filter(c=>referenceTypes.includes(c.type)))if(!tags.has(key(c,true)))warnings.push(`${c.tag} 的关联线圈 ${c.ref||c.tag} 不存在`);
 for(const c of components)if(defs[c.type].model?.numberedMotor&&!['1-2','1-3','2-3'].includes(c.powerPair))warnings.push(c.tag+' 的供电端尚未确认，暂不判定运转');
 let coilState=Object.fromEntries(coils.map(c=>[key(c),!!previous.coils?.[key(c)]]));
 // Converted supplies must prove an external energy path anew; previous output cannot bootstrap its own input.
 let moduleState=Object.fromEntries(modules.map(c=>[c.id,false]));
 const starts={...(previous.starts||{})},releases={...(previous.releases||{})};
 let skipResistors=false;let contactState={},closed={},activeSources=[],adj=new Map(),unstable=false;const signatures=new Set();let sourceRoots=new Set(),pathTrees=new Map(),reversePaths=null;
 function timerContacts(){const result={};for(const c of coils){const powered=!!coilState[key(c)],delay=Math.max(0,Number(c.delay)||0)*1000;
  if(forcedKeys.has(key(c)))result[key(c)]=true;
  else if((c.type==='timerON'||!!defs[c.type].model?.chargeDelay)){const since=previous.coils?.[key(c)]?starts[c.id]??now:now;result[key(c)]=powered&&now-since>=delay;}
  else if(c.type==='timerOFF'){const release=previous.coils?.[key(c)]?now:releases[c.id]??-Infinity;result[key(c)]=powered||previous.contacts?.[key(c)]&&now-release<delay;}
  else result[key(c)]=powered;
 }return result;}
 function build(){adj=new Map();closed={};const join=(a,b,directed=false)=>{if(!adj.has(a))adj.set(a,[]);adj.get(a).push(b);if(!directed){if(!adj.has(b))adj.set(b,[]);adj.get(b).push(a);}};
 for(const w of project.wires){if(w.simulationOnly&&[w.from,w.to].some(e=>moduleSupply.claimed.has(e.component)&&['P','M'].includes(e.port))||disableControlDemos&&w.controlDemoId||w.confirmed===false||w.medium==='optical'||[w.from,w.to].some(e=>defs[byId[e.component]?.type]?.model?.medium==='optical'))continue;if(byId[w.from.component]&&byId[w.to.component])join(w.from.component+':'+w.from.port,w.to.component+':'+w.to.port);}
 for(const [a,b]of [...identity.aliases,...moduleSupply.aliases])join(a,b);
 const edge=(c,a,b,on=true,directed=false)=>{if(on)join(...pair(c,a,b),directed);closed[c.id]=closed[c.id]||!!on;};
 for(const c of components){const on=(c.type==='thermal'||defs[c.type]?.model?.brakingThermal)?thermalTripped(project,c,identity):!!c.state,ref=!!contactState[key(c,true)],m=defs[c.type].model;
 if(m){let enabled=m.threshold?(m.threshold==='below'?Number(c.value)<Number(c.setpoint):Number(c.value)>=Number(c.setpoint)):m.switch?(m.invert?!on:on):true;
 if(m.poweredSwitch)enabled=enabled&&moduleState[c.id];
 if(m.coupled)enabled=!!moduleState[c.id];
 if(m.linkedEmergency){const owner=components.find(q=>defs[q.type]?.model?.emergencyOwner&&key(q)===key(c,true));if(owner)enabled=!!owner.state;}
 if(m.linkedBreaker){const owner=components.find(q=>(q.type==='motorBreaker'||defs[q.type]?.model?.breakerOwner)&&key(q)===key(c,true));enabled=!!owner&&(m.linkedBreaker==='NC'?!owner.state:!!owner.state);}
 if(m.twistCam){edge(c,'11','12',(c.position??0)!==-1);edge(c,'21','22',(c.position??0)!==1);}
 if(m.estopPoles){const k=c.poleKinds||c.sourceGeometry?.poleKinds||['NC','NC','NC'];for(let i=1;i<=6;i++)if(k[i-1])edge(c,i+'A',i+'B',k[i-1]==='NO'?on:!on);}
 if(m.selectorLR){edge(c,'3A','4A',c.position===-1);edge(c,'4B','3B',c.position===1);}
 if(m.positionTable){const t=c.positionTable||c.sourceGeometry?.positionTable||[],p=c.position??0;if(m.changeoverPoles)for(let k=1;k<=6;k++){edge(c,k+'C',k+'NC',t[2*k-2]?.[p]===true);edge(c,k+'C',k+'NO',t[2*k-1]?.[p]===true);}else for(let k=1;k<=6;k++)m.rotary?edge(c,'C',String(k),t[k-1]?.[p]===true):edge(c,k+'A',k+'B',t[k-1]?.[p]===true);}
 if(m.changeover){const owner=components.find(q=>(q.type==='motorBreaker'||defs[q.type]?.model?.breakerOwner)&&key(q)===key(c,true));if(owner)edge(c,m.changeover[0],m.changeover[owner.state?2:1]);}
 for(const [a,b]of m.alwaysPairs||[])edge(c,a,b);for(const [a,b]of m.resistorPairs||[])edge(c,a,b,!skipResistors);for(const [a,b]of m.pairs||[])edge(c,a,b,enabled);for(const [a,b]of m.nc||[])edge(c,a,b,m.poweredSwitch?!enabled:!on);
 if(m.relay)for(let i=1;i<=m.relay;i++)edge(c,i+'1',i+(contactState[key(c)]?'4':'2'));
 for(const [a,b,z]of m.stateChangeovers||[])edge(c,a,on?z:b);
 for(const [a,b]of m.coilPairs||[])edge(c,a,b,!!contactState[key(c)]);
 for(const [a,b]of m.coilNC||[])edge(c,a,b,!contactState[key(c)]);
 for(const [a,b]of m.directedPairs||[])edge(c,a,b,true,true);
 for(const [i,[a,b]]of (m.fusePairs||[]).entries())edge(c,a,b,!((c.blownPoles||0)&(1<<i)));
 if(m.thresholdChangeover)edge(c,m.thresholdChangeover[0],m.thresholdChangeover[enabled?2:1]);
 if(m.status)edge(c,'11',on?'12':'14');
 if(m.statusChangeover){const owner=m.statusOwner?c:components.find(q=>defs[q.type]?.model?.statusOwner&&key(q)===key(c,true));if(owner)edge(c,'11',owner.state?'14':'12');}
 if(m.supply&&defs[c.type].ports.some(p=>p[0]==='11'))edge(c,'11',moduleState[c.id]?'14':'12');
 if(m.sensor)edge(c,'P','Q',on&&moduleState[c.id]);
 }
 switch(c.type){
 case 'terminal':edge(c,'1','2');break;
 case 'diode':edge(c,'A','K',true,true);break;
 case 'switch':case 'breaker':edge(c,'1','2',on);break;
 case 'buttonNO':edge(c,'13','14',on);break;
 case 'buttonNC':edge(c,'21','22',!on);break;
 case 'estop':edge(c,'11','12',!on);break;
 case 'fuse':edge(c,'1','2',!on);break;
 case 'breaker3':for(const[a,b]of[['1','2'],['3','4'],['5','6']])edge(c,a,b,on);break;
 case 'thermal':edge(c,'95','96',!on);edge(c,'97','98',on);break;
 case 'selector':edge(c,'C',on?'2':'1');break;
 case 'contactNO':edge(c,'13','14',ref);break;
 case 'contactNC':edge(c,'21','22',!ref);break;
 case 'changeover':edge(c,'11',ref?'14':'12');break;
 case 'contactor3':for(const[a,b]of[['1','2'],['3','4'],['5','6']])edge(c,a,b,ref);break;
 case 'plcDO':edge(c,'P','Q',plcOutputRequested(c,plcRuleInputs)&&moduleState[c.id]);break;
 }}
 activeSources=[];for(const c of components){if(suppressedSources.has(c.id))continue;if((c.type==='dc'||c.type==='ac')&&c.state)activeSources.push({id:c.id,positive:node(c,'P'),negative:node(c,'N'),kind:c.type});
 if(c.type==='threephase'&&c.state){for(const phase of ['L1','L2','L3'])activeSources.push({id:c.id,positive:node(c,phase),negative:node(c,'N'),phase,kind:'threephase'});for(const [a,b]of [['L1','L2'],['L2','L3'],['L3','L1']])activeSources.push({id:c.id,positive:node(c,a),negative:node(c,b),kind:'phasepair'});}
 if(defs[c.type].model?.supply&&moduleState[c.id]){const a=defs[c.type].model.supply;activeSources.push({id:c.id,positive:node(c,a[2]),negative:node(c,a[3]),kind:a[4]});for(const o of defs[c.type].model.extraOutputs||[])activeSources.push({id:c.id,positive:node(c,o[0]),negative:node(c,o[1]),kind:o[2]});}
 if(defs[c.type].model?.storage&&c.state)activeSources.push({id:c.id,positive:node(c,'P'),negative:node(c,'N'),kind:'dc'});
 if(c.type==='transformer'&&moduleState[c.id])activeSources.push({id:c.id,positive:node(c,'S1'),negative:node(c,'S2'),kind:'ac'});
 } sourceRoots=new Set(activeSources.flatMap(s=>[s.positive,s.negative]));pathTrees=new Map();reversePaths=null;
 }
 function path(a,b){if(a===b)return [a];
  // Each solve iteration has a fixed graph. Reuse source-rooted reachability,
  // including a reversed graph for returns, so a full PDF does not repeat a BFS
  // for every coil and I/O terminal. Directed diode edges remain directional.
  if(sourceRoots.has(a)||sourceRoots.has(b)){
   const reverse=!sourceRoots.has(a),root=reverse?b:a,target=reverse?a:b,cacheKey=(reverse?'R:':'F:')+root;let parents=pathTrees.get(cacheKey);
   if(!parents){if(reverse&&!reversePaths){reversePaths=new Map();for(const [n,edges]of adj)for(const next of edges){if(!reversePaths.has(next))reversePaths.set(next,[]);reversePaths.get(next).push(n);}}const graph=reverse?reversePaths:adj;parents=new Map([[root,null]]);const todo=[root];for(let i=0;i<todo.length;i++)for(const next of graph.get(todo[i])||[])if(!parents.has(next)){parents.set(next,todo[i]);todo.push(next);}pathTrees.set(cacheKey,parents);}
   if(!parents.has(target))return null;const out=[];for(let n=target;n!==null;n=parents.get(n))out.push(n);return reverse?out:out.reverse();
  }
  const parents=new Map([[a,null]]),todo=[a];for(let i=0;i<todo.length;i++){const n=todo[i];for(const next of adj.get(n)||[]){if(parents.has(next))continue;parents.set(next,n);if(next===b){const result=[next];let v=n;while(v!==null){result.push(v);v=parents.get(v);}return result.reverse();}todo.push(next);}}return null;
 }
 const conflictSources=new Set();
 function drive(a,b,polarized=false){for(const s of activeSources){if(conflictSources.has(s.id)||polarized&&s.kind!=='dc')continue;let p=path(s.positive,a),n=path(b,s.negative);if(p&&n)return {source:s,p,n};if(polarized)continue;p=path(s.positive,b);n=path(a,s.negative);if(p&&n)return {source:s,p,n};}return null;}
 function readPlcInput({input,port}){
  if(!port)return null;
  const signal=node(input,port),common=node(input,'M');
  if(!adj.has(signal))return null;
  if(input.type==='signalInterface1'){
   // A selected DIO is read only with a confirmed module group supply and common.
   if(!drive(node(input,'P'),common,true))return null;
  }else if(!activeSources.some(s=>s.kind==='dc'&&!conflictSources.has(s.id)&&path(common,s.negative)))return null;
  return drive(signal,common,true)?1:0;
 }
 function detectConflicts(){conflictSources.clear();
 // Opposite rails or distinct phases becoming the same conductive node is a fault.
 for(const s of activeSources)if(path(s.positive,s.negative))conflictSources.add(s.id);
 for(let a=0;a<activeSources.length;a++)for(let b=a+1;b<activeSources.length;b++){const x=activeSources[a],y=activeSources[b];if(x.kind==='threephase'&&y.kind==='threephase'&&x.id===y.id&&x.phase!==y.phase&&path(x.positive,y.positive))conflictSources.add(x.id);}
 // Independent ideal sources sharing both rails require voltage/phase data this logic model does not have.
 for(let a=0;a<activeSources.length;a++)for(let b=a+1;b<activeSources.length;b++){const x=activeSources[a],y=activeSources[b];if(x.id===y.id)continue;const same=path(x.positive,y.positive)&&path(x.negative,y.negative),opposite=path(x.positive,y.negative)&&path(x.negative,y.positive);if(same||opposite){conflictSources.add(x.id);conflictSources.add(y.id);warnings.push('独立理想电源并联或反接：缺少电压/相位匹配模型，已停止相关电源供电判定');}}
}
 const phaseStates={};
 function phaseCheck(c){const m=defs[c.type].model;let best='未接入三相';
  for(const s of components.filter(s=>s.type==='threephase'&&s.state&&!suppressedSources.has(s.id)&&!conflictSources.has(s.id))){const phases=m.phaseMonitor.map(t=>['L1','L2','L3'].find(p=>path(node(s,p),node(c,t))));
   if(!phases.some(Boolean))continue;if(!phases.every(Boolean)){best='缺相';continue;}if(new Set(phases).size<3){best='相线重复';continue;}
   if(m.checkOrder){const o=phases.map(p=>Number(p.slice(1)));let inv=0;for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)if(o[i]>o[j])inv++;if(inv%2){best='相序错误';continue;}}
   if(m.window){const v=Number(c.value);if(v<Number(c.low)){best='欠压';continue;}if(v>Number(c.high)){best='过压';continue;}}
   return '正常';}
  return best;}
 function moduleInputs(){return Object.fromEntries(modules.map(c=>{if(defs[c.type].model?.phaseMonitor){const r=phaseCheck(c);phaseStates[c.id]=r;return [c.id,r==='正常'];}const inputs=defs[c.type].model?.inputPorts||defs[c.type].model?.supply?.slice(0,2)||(c.type==='transformer'?['P1','P2']:['P','M']);if(defs[c.type].model?.inputPairs)return [c.id,defs[c.type].model.inputPairs.some(q=>!!drive(...pair(c,...q)))];return [c.id,!!drive(...pair(c,...inputs),c.type==='plcDO'||!!defs[c.type].model?.sensor||!!defs[c.type].model?.poweredSwitch||!!defs[c.type].model?.coupled)];}));}
 // Prove converted supplies from external roots before updating relay memory.
 // Otherwise the temporary bootstrap-off state would incorrectly release a valid self-hold coil.
 if(modules.length){const bootHistory=new Set();let ready=false;for(let i=0;i<modules.length+3;i++){contactState=timerContacts();build();detectConflicts();const next=moduleInputs();if(modules.every(c=>next[c.id]===moduleState[c.id])){moduleState=next;ready=true;break;}const signature=JSON.stringify(next);if(bootHistory.has(signature))break;bootHistory.add(signature);moduleState=next;}if(!ready){unstable=true;warnings.push('电源转换回路无法稳定建立外部供电，已停止求解');}}
 let converged=false;const iterationBudget=Math.max(64,coils.length+modules.length+4);
 for(let iteration=0;iteration<iterationBudget&&!unstable;iteration++){
 contactState=timerContacts();build();detectConflicts();
 const nextCoils=Object.fromEntries(coils.map(c=>[key(c),!!drive(...pair(c,'A1','A2'))]));
 const nextModules=moduleInputs(),nextInputs=Object.fromEntries(rules.map(rule=>[rule.output.id,readPlcInput(rule)]));
 const equal=coils.every(c=>nextCoils[key(c)]===coilState[key(c)])&&modules.every(c=>nextModules[c.id]===moduleState[c.id])&&
  rules.every(({output})=>nextInputs[output.id]===plcRuleInputs[output.id]);
 const signature=JSON.stringify([nextCoils,nextModules,contactState,nextInputs]);
 if(equal){coilState=nextCoils;moduleState=nextModules;plcRuleInputs=nextInputs;converged=true;break;}
 if(signatures.has(signature)){unstable=true;warnings.push('回路没有稳定状态：检查反馈、互锁或 PLC 联动条件');break;}
 signatures.add(signature);coilState=nextCoils;moduleState=nextModules;plcRuleInputs=nextInputs;
 }
 const inrush={};
 if(converged&&!unstable){const caps=components.filter(c=>defs[c.type].model?.inrushCheck&&coilState[key(c)]);if(caps.length){skipResistors=true;build();for(const c of caps)if(previous.inrush?.[c.id]||!previous.contacts?.[key(c)]&&!contactState[key(c)]&&drive(...pair(c,'A1','A2')))inrush[c.id]=true;skipResistors=false;build();detectConflicts();}for(const id in inrush)warnings.push((byId[id]?.tag||id)+'：直流母线未经预充电电阻直接得电（冲击合闸）');}
 if(!converged&&!unstable){unstable=true;warnings.push('求解未收敛：未采用不完整结果，请检查反馈与联锁回路');}if(invalid)unstable=true;
 for(const c of components){if(c.type==='plcDO'||defs[c.type].model?.sensor){if(drive(...pair(c,'P','M'))&&!drive(...pair(c,'P','M'),true))warnings.push(`${c.tag}：直流供电反接或使用了交流电源，未判定为正常供电`);}if(c.type==='plcDI'&&drive(...pair(c,'I','M'))&&!drive(...pair(c,'I','M'),true))warnings.push(`${c.tag}：输入极性或电源类型不匹配，输入保持0`);}
 for(let a=0;a<activeSources.length;a++)for(let b=a+1;b<activeSources.length;b++){const x=activeSources[a],y=activeSources[b];if(x.id!==y.id&&x.kind==='dc'&&y.kind==='dc'&&!conflictSources.has(x.id)&&!conflictSources.has(y.id)&&(path(x.positive,y.negative)||path(x.negative,y.positive)))warnings.push('存在独立电源串联：当前不计算叠加电压，跨源串联负载不能按数值电路判断');}
 if(unstable){plcRuleInputs=Object.fromEntries(rules.map(({output})=>[output.id,null]));closed={};coilState=Object.fromEntries(coils.map(c=>[key(c),false]));contactState=Object.fromEntries(Object.keys(contactState).map(k=>[k,false]));moduleState=Object.fromEntries(modules.map(c=>[c.id,false]));}
 for(const c of coils){const on=!!coilState[key(c)];if((c.type==='timerON'||!!defs[c.type].model?.chargeDelay)){if(on&&!previous.coils?.[key(c)])starts[c.id]=now;if(!on)delete starts[c.id];}
 if(c.type==='timerOFF'){if(!on&&previous.coils?.[key(c)])releases[c.id]=now;if(on)delete releases[c.id];}}
 if(conflictSources.size)warnings.push('电源短接或相间短接：已停止相关电源的负载得电判定');
 const energized=new Set(),returnNodes=new Set(),supplyNodes=new Set(),directions={},remaining={},motorTerminalStates={};
 const remember=d=>{if(!d)return;for(const n of d.p)supplyNodes.add(n);for(const n of d.n)returnNodes.add(n);};
 if(!unstable){for(const c of components){let d=null;
 if(defs[c.type].model?.numberedMotor&&['1-2','1-3','2-3'].includes(c.powerPair))d=drive(...pair(c,...c.powerPair.split('-')));
 else if(defs[c.type].model?.loadPorts)d=drive(...pair(c,...defs[c.type].model.loadPorts));
 else if(coilTypes.includes(c.type))d=drive(...pair(c,'A1','A2'));
 else if(loadTypes.includes(c.type))d=drive(...pair(c,c.type==='solenoid'?'A1':c.type==='plcDI'?'I':'1',c.type==='solenoid'?'A2':c.type==='plcDI'?'M':'2'),c.type==='plcDI');
 else if(defs[c.type].model?.inputPairs){for(const q of defs[c.type].model.inputPairs)if(d=drive(...pair(c,...q)))break;}
 else if(defs[c.type].model?.supply)d=drive(...pair(c,...defs[c.type].model.supply.slice(0,2)));
 else if(defs[c.type].model?.phaseMonitor){if(moduleState[c.id])energized.add(c.id);}
 else if(defs[c.type].model?.poweredSwitch&&c.state)d=drive(...pair(c,...defs[c.type].model.inputPorts),true);
 else if(defs[c.type].model?.coupled)d=drive(...pair(c,...defs[c.type].model.inputPorts),true);
 else if(defs[c.type].model?.sensor)d=drive(...pair(c,'P','M'),true);
 else if(c.type==='transformer')d=drive(...pair(c,'P1','P2'));
 else if(c.type==='plcDO')d=drive(...pair(c,'P','M'),true);
 if(d){energized.add(c.id);remember(d);}
 if(defs[c.type].model?.sixTerminalMotor){const sources=components.filter(s=>s.type==='threephase'&&s.state&&!suppressedSources.has(s.id)&&!conflictSources.has(s.id)),groups=[1,2].map(group=>{const pins=['U','V','W'].map(p=>group+p),feeds=sources.map(s=>({s,phases:pins.map(pin=>['L1','L2','L3'].find(p=>path(node(s,p),node(c,pin))))})),full=feeds.find(f=>f.phases.every(Boolean)&&new Set(f.phases).size===3),any=feeds.some(f=>f.phases.some(Boolean)),common=!!path(node(c,pins[0]),node(c,pins[1]))&&!!path(node(c,pins[1]),node(c,pins[2]));return {pins,full,any,common};});
  const fed=groups.filter(g=>g.full);motorTerminalStates[c.id]=groups.map(g=>g.full?'三相已接入':g.any?'相线接入未齐或重复':g.common?'三端短接（未接相线）':'未接入三相');if(fed.length===1&&!groups.some(g=>!g.full&&g.any)){energized.add(c.id);const f=fed[0].full;for(let i=0;i<3;i++)for(const n of path(node(f.s,f.phases[i]),node(c,fed[0].pins[i]))||[])supplyNodes.add(n);}if(fed.length>1||fed.length===1&&groups.some(g=>!g.full&&g.any))warnings.push(c.tag+'：两组端子同时接入相线，绕组接法未确认，不判定正常运行');
 }
 if(c.type==='motor3'||defs[c.type].model?.threephaseLoad){const phasePorts=defs[c.type].model?.threephaseLoad?(defs[c.type].model.phasePorts||['1','2','3']):['U','V','W'];
 for(const source of components.filter(s=>s.type==='threephase'&&s.state&&!suppressedSources.has(s.id)&&!conflictSources.has(s.id))){const phases=phasePorts.map(t=>['L1','L2','L3'].find(p=>path(node(source,p),node(c,t))));
 if(phases.every(Boolean)&&new Set(phases).size===3){energized.add(c.id);const order=phases.map(p=>Number(p.slice(1)));let inversions=0;for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)if(order[i]>order[j])inversions++;if(c.type==='motor3')directions[c.id]=inversions%2?'反向相序':'正向相序';for(let i=0;i<3;i++)for(const n of path(node(source,phases[i]),node(c,phasePorts[i]))||[])supplyNodes.add(n);break;}}
 }
 }}
 // Highlight supply up to the open point even when the load circuit is incomplete.
 for(const s of activeSources.filter(s=>!unstable&&!conflictSources.has(s.id))){const visited=new Set(),todo=[s.positive];while(todo.length){const n=todo.pop();if(visited.has(n))continue;visited.add(n);supplyNodes.add(n);for(const next of adj.get(n)||[])todo.push(next);}}
 const reverseAdj=new Map();for(const [a,bs]of adj)for(const b of bs){if(!reverseAdj.has(b))reverseAdj.set(b,[]);reverseAdj.get(b).push(a);}
 for(const s of activeSources.filter(s=>!unstable&&!conflictSources.has(s.id))){const todo=[s.negative],seen=new Set();while(todo.length){const n=todo.pop();if(seen.has(n))continue;seen.add(n);returnNodes.add(n);todo.push(...reverseAdj.get(n)||[]);}}
 const wireStates=Object.fromEntries(project.wires.map(w=>{const a=w.from.component+':'+w.from.port,b=w.to.component+':'+w.to.port;return [w.id,w.simulationOnly&&[w.from,w.to].some(e=>moduleSupply.claimed.has(e.component)&&['P','M'].includes(e.port))||disableControlDemos&&w.controlDemoId||w.confirmed===false||unstable||w.medium==='optical'||[w.from,w.to].some(e=>defs[byId[e.component]?.type]?.model?.medium==='optical')?'off':supplyNodes.has(a)&&supplyNodes.has(b)?'supply':returnNodes.has(a)&&returnNodes.has(b)?'return':'off'];}));
 for(const c of coils){if((c.type==='timerON'||!!defs[c.type].model?.chargeDelay)&&coilState[key(c)]&&!contactState[key(c)])remaining[c.id]=Math.max(0,(c.delay*1000-(now-(starts[c.id]??now)))/1000);if(c.type==='timerOFF'&&!coilState[key(c)]&&contactState[key(c)])remaining[c.id]=Math.max(0,(c.delay*1000-(now-(releases[c.id]??now)))/1000);}
 const plcInputValues=Object.fromEntries(rules.filter(({port})=>port).map(({output,input})=>[input.id,plcRuleInputs[output.id]]));
 return {plcRuleInputs,plcInputValues,forcedCoilIds:appliedForceIds,inrush,phaseStates,coils:coilState,modules:moduleState,contacts:contactState,starts,releases,energized:[...energized],closed,wireStates,directions,remaining,motorTerminalStates,moduleSupplyBindings:moduleSupply.bindings,warnings:[...new Set(warnings)],unstable,shorts:[...conflictSources],shortPaths:activeSources.filter(s=>conflictSources.has(s.id)&&path(s.positive,s.negative)).map(s=>({source:s.id,kind:s.kind,path:path(s.positive,s.negative)})),suppressedSources:[...suppressedSources]};
}
export function validateProject(p){
 if(p?.referencePages!==undefined||p?.referenceArchive!==undefined){const a=p.referenceArchive;if(!Array.isArray(p.referencePages)||p.referencePages.length>256||!a||typeof a!=='object'||Array.isArray(a)||['components','wires','links'].some(k=>!Array.isArray(a[k]))||a.components.length>6000||a.wires.length>24000||a.links.length>2000||['componentOrder','wireOrder'].some(k=>a[k]!==undefined&&(!Array.isArray(a[k])||a[k].length>30000||a[k].some(v=>typeof v!=='string')))||['sourceLabels','notes','pageBackgrounds'].some(k=>a[k]!==undefined&&(!Array.isArray(a[k])||a[k].length>10000)))throw Error('图纸资料归档数据无效');validateProject(restoreDocumentSections(p));}
 for(const page of p?.pages||[])for(const s of [page.documentSection,page.automaticSection]){if(page.sectionOverride!==undefined&&!['circuit','reference'].includes(page.sectionOverride)||s!==undefined&&(!s||!['circuit','reference'].includes(s.kind)||!['cover','revision','contents','parts','bom','layout','manual','circuit'].includes(s.category)||typeof s.label!=='string'||s.label.length>100||typeof s.reason!=='string'||s.reason.length>300))throw Error('图页分区数据无效');}

 const systemNames=new Set(['','all','power','pitch','yaw','generator','gearbox','hydraulic','environment','safety','communication','control','reference','other']);
 const ov=p?.documentRecognition?.overview;if(ov!==undefined&&(!ov||typeof ov!=='object'||Array.isArray(ov)||!systemNames.has(ov.system)||typeof ov.query!=='string'||ov.query.length>160||typeof ov.related!=='boolean'))throw Error('总图筛选条件无效');
 if(p?.documentRecognition?.view!==undefined&&!['page','overview'].includes(p.documentRecognition.view))throw Error('图页显示模式无效');
 for(const page of p?.pages||[])if(page.overviewSystem!==undefined&&!systemNames.has(page.overviewSystem)||page.overviewTitle!==undefined&&(typeof page.overviewTitle!=='string'||page.overviewTitle.length>120)||page.source?.drawingTitle!==undefined&&(typeof page.source.drawingTitle!=='string'||page.source.drawingTitle.length>160))throw Error('图页系统归类无效');

 if(p?.controlDemos!==undefined&&(!Array.isArray(p.controlDemos)||p.controlDemos.length>100||p.controlDemos.some(d=>!d||['id','coil','output','source'].some(k=>typeof d[k]!=='string'||!d[k]||d[k].length>200)||!Array.isArray(d.wires)||d.wires.length>20||d.wires.some(id=>typeof id!=='string'||id.length>200))))throw Error('单页控制演示数据无效');
 if(p?.documentRecognition&&['complete','fullScope'].some(k=>p.documentRecognition[k]!==undefined&&typeof p.documentRecognition[k]!=='boolean'))throw Error('整份识别范围字段无效');
 for(const page of p?.pages||[]){const es=page.source?.externalPowerEvidence;if(es!==undefined&&(!Array.isArray(es)||es.length>20||es.some(e=>!e||e.kind!=='ac'||e.voltageV!==230||typeof e.text!=='string'||e.text.length>10000||![e.box?.x,e.box?.y,e.box?.w,e.box?.h].every(Number.isFinite))))throw Error('外部供电原图依据无效');}
 const whole=p?.documentRecognition?.engine==='whole-document-1';if(p?.documentRecognition&&(!whole||typeof p.documentRecognition.documentId!=='string'||p.documentRecognition.documentId.length>200))throw Error('整份PDF工程来源无效');
 if(p?.pages){if(!Array.isArray(p.pages)||p.pages.length>(whole?256:100)||new Set(p.pages.map(v=>v.id)).size!==p.pages.length||p.pages.some(v=>typeof v.id!=='string'||typeof v.name!=='string'||![v.x,v.y,v.width,v.height].every(Number.isFinite)))throw Error('图页元数据无效');}
 if(p?.crossPage&&(!Array.isArray(p.crossPage.links)||p.crossPage.links.length>2000||p.crossPage.links.some(l=>typeof l.id!=='string'||typeof l.a!=='string'||typeof l.b!=='string'||typeof l.signature!=='string'||typeof l.confirmed!=='boolean')))throw Error('跨页关联数据无效');
 for(const c of p?.components||[]){
  const rule=c.plcRule;
  if(rule!==undefined&&(c.type!=='plcDO'||!rule||typeof rule!=='object'||Array.isArray(rule)||
   typeof rule.enabled!=='boolean'||typeof rule.inputId!=='string'||!rule.inputId||rule.inputId.length>200||
   ![0,1].includes(rule.when)))throw Error('PLC 联动规则数据无效');
 }
 for(const c of p?.components||[]){const ms=c.sourceGeometry?.moduleSupply;if(ms&&(!['DO','DIO','GND'].includes(ms.kind)||typeof ms.module!=='string'||!/^\d+A\d+$/.test(ms.module)||typeof ms.pin!=='string'||!/^(?:U\d+|-)_[123]$/.test(ms.pin)||ms.kind!=='GND'&&(!Array.isArray(ms.range)||ms.range.length!==2||!ms.range.every(n=>Number.isInteger(n)&&n>=1&&n<=128)||ms.range[0]>ms.range[1])))throw Error('模块供电端证据无效');const bridges=c.sourceGeometry?.terminalBridges;if(bridges!==undefined&&(!Array.isArray(bridges)||bridges.length>100||bridges.some(b=>!b||!['a','b','number'].every(k=>typeof b[k]==='string')||b.evidence!=='solid_vector_bridge_between_terminal_contours'||!Array.isArray(b.segments)||!b.segments.length||b.segments.length>128||b.segments.some(l=>![l.a?.x,l.a?.y,l.b?.x,l.b?.y].every(Number.isFinite)))))throw Error('原图端子桥接证据无效');if(c.requiresDocumentSupply!==undefined&&typeof c.requiresDocumentSupply!=='boolean')throw Error('跨页供电策略无效');if(['installation','location','terminalNumber','terminalLayer','contactPair','pageId'].some(k=>c[k]!==undefined&&(typeof c[k]!=='string'||c[k].length>200)))throw Error('器件身份字段无效');for(const map of [c.terminalNumbers,c.terminalLayers])if(map&&(typeof map!=='object'||Array.isArray(map)||Object.entries(map).some(([k,v])=>!/^\d+$/.test(k)||typeof v!=='string'||v.length>100)))throw Error('端子编号或层号无效');if(c.pageId&&p.pages&&!p.pages.some(v=>v.id===c.pageId))throw Error('器件图页来源不存在');}

 if(p?.sourceLabels&&(!Array.isArray(p.sourceLabels)||p.sourceLabels.length>5000||p.sourceLabels.some(t=>typeof t.text!=='string'||![t.x,t.y,t.size].every(Number.isFinite))))throw Error('原图文字坐标无效');
 for(const c of p?.components||[]){const l=c.sourceLayout;if(!l)continue;if(![l.width,l.height].every(n=>Number.isFinite(n)&&n>0&&n<40000)||!Array.isArray(l.ports)||l.ports.length>50||l.ports.some(t=>!Array.isArray(t)||typeof t[0]!=='string'||![t[1],t[2]].every(Number.isFinite)||t[3]!==undefined&&typeof t[3]!=='string')||!Array.isArray(l.paths)||l.paths.length>1000||l.paths.some(p=>!Array.isArray(p.commands)||p.commands.length>2000||p.commands.some(v=>!Array.isArray(v)||!({M:3,L:3,C:7,Q:5,Z:1}[v[0]]===v.length)||!v.slice(1).every(Number.isFinite)))||(l.labels||[]).some(t=>typeof t.text!=='string'||![t.x,t.y,t.h].every(Number.isFinite)||t.width!==undefined&&(!Number.isFinite(t.width)||t.width<0)||t.role!==undefined&&!['tag','port'].includes(t.role)||t.port!==undefined&&(typeof t.port!=='string'||!l.ports.some(p=>p[0]===t.port)))||(l.blades||[]).some(b=>![b.a?.x,b.a?.y,b.b?.x,b.b?.y].every(Number.isFinite)||b.selectorPosition!==undefined&&![-1,1].includes(b.selectorPosition)||b.fuseLink!==undefined&&(b.fuseLink!==true||![b.gapCenter?.x,b.gapCenter?.y,b.gap].every(Number.isFinite)||b.gap<=0||b.gap>100)||b.thresholdContact!==undefined&&(b.thresholdContact!==true||!['a','b'].includes(b.movingEnd)||![b.closedPoint?.x,b.closedPoint?.y,b.openPoint?.x,b.openPoint?.y].every(Number.isFinite))||b.changeover!==undefined&&(b.changeover!==true||!['a','b'].includes(b.movingEnd)||![b.restPoint?.x,b.restPoint?.y,b.activePoint?.x,b.activePoint?.y].every(Number.isFinite))))throw Error('原图符号几何无效');}

 if(p?.pageBackgrounds&&(!Array.isArray(p.pageBackgrounds)||p.pageBackgrounds.length>(whole?256:100)))throw Error('图页底图列表无效');for(const b of [p?.background,...p?.pageBackgrounds||[]].filter(Boolean)){if(typeof b.data!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(b.data)||b.data.length>8000000||![b.x,b.y,b.width,b.height].every(Number.isFinite)||b.width<=0||b.height<=0||b.width>40000||b.height>40000||b.opacity!==undefined&&(!Number.isFinite(b.opacity)||b.opacity<0||b.opacity>1))throw Error('原图底图数据无效');}
 if(p?.traceDraft){const t=p.traceDraft;if(!Array.isArray(t.lines)||t.lines.length>5000||!Array.isArray(t.candidates)||t.candidates.length>2000||t.lines.some(l=>typeof l.id!=='string'||![l.a?.x,l.a?.y,l.b?.x,l.b?.y].every(Number.isFinite))||t.candidates.some(c=>typeof c.id!=='string'||typeof c.code!=='string'||typeof c.kind!=='string'||![c.x,c.y].every(Number.isFinite)))throw Error('识别草稿数据无效');}
if(p?.schema!=='circuit-builder/1'||!Array.isArray(p.components)||!Array.isArray(p.wires)||p.components.length>(whole?6000:1000)||p.wires.length>(whole?24000:4000))throw Error('不是有效电路工程或超过大小限制');const ids=new Set();for(const c of p.components){if(!defs[c.type]||typeof c.id!=='string'||!c.id||ids.has(c.id)||!Number.isFinite(c.x)||!Number.isFinite(c.y)||!Number.isFinite(c.rotation||0)||typeof c.tag!=='string'||!Number.isFinite(Number(c.delay??2))||['value','setpoint'].some(k=>c[k]!==undefined&&!Number.isFinite(Number(c[k]))))throw Error('元件数据无效');if(defs[c.type].model?.selectorLR&&c.position!==undefined&&![-1,0,1].includes(c.position))throw Error('选择开关档位无效');if(defs[c.type].model?.positionTable){const names=c.positions||c.sourceGeometry?.positions,t=c.positionTable||c.sourceGeometry?.positionTable;if(names!==undefined&&(!Array.isArray(names)||names.length<2||names.length>8||names.some(n=>typeof n!=='string'||n.length>20))||t!==undefined&&(!Array.isArray(t)||t.length>(defs[c.type].model.changeoverPoles?12:6)||t.some(r=>!Array.isArray(r)||r.length!==(names?.length??r.length)||r.some(v=>typeof v!=='boolean')))||c.position!==undefined&&!(Number.isInteger(c.position)&&c.position>=0&&c.position<(names?.length??8)))throw Error('多位置选择开关的位置表无效');}if(defs[c.type].model?.estopPoles){const k=c.poleKinds??c.sourceGeometry?.poleKinds;if(k!==undefined&&(!Array.isArray(k)||k.length<1||k.length>6||k.some(t=>t!=='NC'&&t!=='NO')))throw Error('急停触点组设置无效');}if(defs[c.type].model?.numberedMotor&&c.powerPair!==undefined&&!['','1-2','1-3','2-3'].includes(c.powerPair))throw Error('电机供电端配置无效');if(defs[c.type].model?.fusePairs&&(!Number.isInteger(c.blownPoles??0)||(c.blownPoles??0)<0||(c.blownPoles??0)>=2**defs[c.type].model.fusePairs.length))throw Error('熔断器状态无效');ids.add(c.id);}const wireIds=new Set();for(const w of p.wires){if(w.confirmed!==undefined&&typeof w.confirmed!=='boolean')throw Error('导线确认状态无效');if(typeof w.id!=='string'||!w.id||wireIds.has(w.id))throw Error('导线标识重复或无效');wireIds.add(w.id);for(const end of [w.from,w.to]){const c=p.components.find(c=>c.id===end?.component);if(!c||!defs[c.type].ports.some(port=>port[0]===end.port))throw Error('导线端子不存在');}if(w.points&&!w.points.every(pt=>Number.isFinite(pt.x)&&Number.isFinite(pt.y)))throw Error('导线坐标无效');}if(p.notes!==undefined&&(!Array.isArray(p.notes)||!p.notes.every(n=>Number.isFinite(n.x)&&Number.isFinite(n.y)&&typeof n.text==='string')))throw Error('说明文字数据无效');return true;}
