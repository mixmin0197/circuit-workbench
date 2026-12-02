import {configurableDio} from './plc-rules.js?v=plc-rules-v1';
import {defs,node} from './symbols.js?v=public-generic-symbols-v2';
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]);
export function recognizeModuleSupply(g,blocks){const out=[],vertical=(g.primitives||[]).filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)<.4);
 for(const box of (g.shapes||[]).filter(b=>b.detected==='rectangle'&&b.w>45&&b.w<120&&b.h>40&&b.h<100)){
  const inside=blocks.filter(b=>b.x>=box.x&&b.x<box.x+box.w&&b.y>=box.y&&b.y<=box.y+box.h),range=inside.find(b=>/^(?:DIO|DO)\d+-\d+$|^GND$/.test(b.text)),pin=inside.find(b=>/^(?:U\d+|-)_[123]$/.test(b.text)&&b.y>box.y+box.h-12),module=blocks.filter(b=>/^\d+A\d+$/.test(b.text)&&Math.abs(b.y-box.y)<5&&b.x<box.x&&box.x-b.x<35).sort((a,b)=>b.x-a.x)[0];
  if(!range||!pin||!module)continue;const tails=vertical.filter(l=>l.a.x>box.x&&l.a.x<box.x+box.w&&Math.abs(lo(l,'y')-box.y-box.h)<.6&&hi(l,'y')>box.y+box.h+8);if(tails.length!==1||Math.abs(tails[0].a.x-(pin.x+pin.w/2))>6)continue;
  const match=range.text.match(/^(DIO|DO)(\d+)-(\d+)$/);out.push({id:'module-supply-'+out.length,type:'signalInterface1',tag:module.text+'.'+pin.text,module:module.text,moduleSupply:{module:module.text,pin:pin.text,kind:match?match[1]:'GND',range:match?[Number(match[2]),Number(match[3])]:null},tagAnchor:module,displayName:'PLC模块供电端 · '+pin.text,box,ports:[{id:'1',label:pin.text,x:tails[0].a.x,y:box.y+box.h}],description:module.text+' '+range.text+' 的原图供电端 '+pin.text+'；仅按图示导线及通道分组关联供电，不产生电源，不推断PLC程序。',geometryDetected:true,parts:[],evidence:[{feature:'printed_module_channel_range_supply_pin_and_external_lead',count:1}]});
 }return out;
}
export function recognizeSafetyRelay(g,blocks){const out=[],lines=(g.primitives||[]).filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)<.4);
 for(const model of blocks.filter(b=>/^3SK\d+-[A-Z0-9]+$/.test(b.text))){const box=(g.rectangles||[]).find(b=>b.w>250&&b.w<500&&b.h>100&&b.h<220&&model.x>b.x&&model.x< b.x+b.w&&model.y>b.y&&model.y<b.y+b.h);if(!box)continue;
  const tag=blocks.find(b=>/^\d+U\d+$/.test(b.text)&&b.x<box.x&&box.x-b.x<40&&Math.abs(b.y-box.y)<8),ports=[];if(!tag)continue;
  const top=['A1','T1','IN1','T2','IN2','T3','IN3','T4','IN F/S','13','23','33','41'],bottom=['A2','14','24','34','42'];
  for(const [names,side]of [[top,'top'],[bottom,'bottom']])for(const name of names){const edge=side==='top'?box.y:box.y+box.h,b=blocks.find(b=>b.text===name&&b.x>=box.x&&b.x<box.x+box.w&&Math.abs(b.y-edge)<12);if(!b)continue;const tails=lines.filter(l=>Math.abs(l.a.x-(/^\d+$/.test(name)?b.x-b.h*1.35:b.x+b.w/2))<5&&(side==='top'?lo(l,'y')<edge-5&&hi(l,'y')>=edge-.6:hi(l,'y')>edge+5&&lo(l,'y')<=edge+.6));if(tails.length!==1)continue;ports.push({id:name==='IN F/S'?'INFS':name,label:name,x:tails[0].a.x,y:edge});}
  if(ports.length!==18)continue;out.push({id:'safety-relay-'+out.length,type:'safetyRelayBoundary',tag:tag.text,box,ports,state:false,manualBoundary:true,tagAnchor:tag,displayName:'安全继电器 · 手动许可边界',ratings:{model:model.text,sourceText:[model.text]},description:model.text+'；A1/A2及全部T/IN、输出端按原图保留。许可状态由你手动设定，并受实际供电影响；不自动推断安全双通道、故障诊断或复位程序。',evidence:[{feature:'safety_relay_model_full_input_output_labels_and_external_leads',count:18}],geometryDetected:true,parts:[]});
 }return out;
}
// Map a channel only to explicitly drawn supply pins of that exact module and
// printed range. Multiple terminals must already share the same physical net;
// this mapping never bridges distinct feeds, safety contacts, or earth conductors.
export function moduleSupplyPlan(p,identity){
 const pins=p.components.filter(c=>c.sourceGeometry?.moduleSupply),aliases=[],bindings=[],issues=[],claimed=new Set();if(!p.documentRecognition||!pins.length)return {aliases,bindings,issues,claimed};
 const byId=new Map(p.components.map(c=>[c.id,c])),adj=new Map(),join=(a,b)=>{if(!adj.has(a))adj.set(a,new Set());if(!adj.has(b))adj.set(b,new Set());adj.get(a).add(b);adj.get(b).add(a);},isIOEnd=e=>['plcDO','plcDI'].includes(byId.get(e.component)?.type)&&['P','M'].includes(e.port);
 for(const w of p.wires)if(w.confirmed!==false&&w.medium!=='optical'&&!(w.simulationOnly&&[w.from,w.to].some(isIOEnd))&&![w.from,w.to].some(e=>defs[byId.get(e.component)?.type]?.model?.medium==='optical'))join(w.from.component+':'+w.from.port,w.to.component+':'+w.to.port);
 for(const [a,b]of identity.aliases)join(a,b);for(const c of p.components){const m=defs[c.type]?.model;for(const [a,b]of m?.alwaysPairs||[])join(node(c,a),node(c,b));if(c.type==='terminal')join(node(c,'1'),node(c,'2'));if(m&&!m.switch&&!m.threshold&&!m.supply&&!m.sensor&&!m.linkedBreaker)for(const [a,b]of m.pairs||[])join(node(c,a),node(c,b));}
 const reachMemo=new Map(),reach=start=>{if(reachMemo.has(start))return reachMemo.get(start);const seen=new Set(),todo=[start];for(let i=0;i<todo.length;i++){const n=todo[i];if(seen.has(n))continue;seen.add(n);todo.push(...adj.get(n)||[]);}for(const n of seen)reachMemo.set(n,seen);return seen;},sameNet=list=>list.length&&list.every(c=>reach(node(list[0],'1')).has(node(c,'1')));
 const selectedInputs=new Set(p.components.filter(c=>c.type==='plcDO'&&c.plcRule?.enabled).map(c=>c.plcRule.inputId));
 for(const io of p.components){
  const dio=selectedInputs.has(io.id)?configurableDio(io):null;
  if(!dio&&!['plcDO','plcDI'].includes(io.type))continue;
  const module=dio?.module??io.sourceGeometry?.module,match=io.sourceGeometry?.channel?.match(/^(DO|DI)(\d+)$/);
  const number=dio?.number??Number(match?.[2]),kind=dio?'DIO':match?.[1];
  if(!module||!kind)continue;
  const own=pins.filter(c=>c.sourceGeometry.moduleSupply.module===module&&
   (c.installation||'')===(io.installation||'')&&(c.location||'')===(io.location||''));
  if(!own.length)continue;
  claimed.add(io.id);
  const needsPositive=kind!=='DI';
  const commons=own.filter(c=>c.sourceGeometry.moduleSupply.kind==='GND');
  const positive=needsPositive?own.filter(c=>{
   const m=c.sourceGeometry.moduleSupply;
   return m.kind===kind&&number>=m.range[0]&&number<=m.range[1];
  }):[];
  const commonPages=new Set(commons.map(c=>c.pageId)),positivePages=new Set(positive.map(c=>c.pageId));
  if(commonPages.size!==1||!sameNet(commons)||needsPositive&&(positivePages.size!==1||positive.length!==2||!sameNet(positive))){
   issues.push({kind:'module-supply',component:io.id,pageId:io.pageId,message:io.tag+'：模块供电端或公共端不唯一/未按原图连通，未补接供电'});
   continue;
  }
  aliases.push([node(io,'M'),node(commons[0],'1')]);
  if(needsPositive)aliases.push([node(io,'P'),node(positive[0],'1')]);
  bindings.push({component:io.id,module,positive:positive.map(c=>c.id),commons:commons.map(c=>c.id),
   evidence:'exact_module_printed_channel_range_and_already_connected_supply_terminals'});
 }
 return {aliases,bindings,issues,claimed};
}
