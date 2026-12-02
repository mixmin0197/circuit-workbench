import {recognizeEarthSymbols} from './earth-symbol-recognition.js?v=earth-terminal-v1';
import {recoverOffsetHeaterCores} from './offset-cable-core.js?v=offset-core-v1';
import {isProximityCoreStroke,proximityCableLeads} from './proximity-recognition.js?v=shaft-sensor-v1';
import {recognizeGeneric} from './generic-recognition.js?v=public-generic-symbols-v2';
import {encoderHarnessRoutes} from './segmented-signal-routes.js?v=encoder-harness-v1';
import {recognizeFieldContacts} from './field-contact-recognition.js?v=field-feedback-v1';
import {recognizeTerminalBridges} from './terminal-bridges.js?v=document-linkage-v2';
import {sixMotorCableBends} from './six-terminal-motor-recognition.js?v=cross-page-repair-v1';
import {psuNeutralInlet} from './psu-recognition.js?v=document-linkage-v2';
import {referenceDevices} from './document-network.js?v=public-generic-symbols-v2';
import {signalPageSymbols,screenCableRows,compactCableScreens,isCableScreenRail} from './signal-page-recognition.js?v=continuous-shield-v1';
// Geometry + terminal semantics. No page number, fixed coordinates or document ID rules.
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),min=(l,k)=>Math.min(l.a[k],l.b[k]),max=(l,k)=>Math.max(l.a[k],l.b[k]);
const inBox=(p,b,pad=0)=>p.x>b.x-pad&&p.x<b.x+b.w+pad&&p.y>b.y-pad&&p.y<b.y+b.h+pad;
const union=boxes=>({x:Math.min(...boxes.map(b=>b.x)),y:Math.min(...boxes.map(b=>b.y)),w:Math.max(...boxes.map(b=>b.x+b.w))-Math.min(...boxes.map(b=>b.x)),h:Math.max(...boxes.map(b=>b.y+b.h))-Math.min(...boxes.map(b=>b.y))});
const pointBox=p=>({x:p.x,y:p.y,w:0,h:0});
// Distance from a tag to a device's drawn box (0 when printed against it); the box corner alone favours the neighbour.
const tagBoxDistance=(t,b)=>Math.hypot(Math.max(0,b.x-t.x,t.x-b.x-b.w),Math.max(0,b.y-t.y,t.y-b.y-b.h));
// The box header may be at the bottom of an upward-facing I/O symbol.
function plcLeadAtOppositeEdge(box,channel,blocks,lines,horizontal){
 if(box.w>160||box.h>110)return null;
 const bottom=box.y+box.h,headerAtTop=channel.y<box.y+box.h*.2;
 if(!headerAtTop&&channel.y<bottom-box.h*.2)return null;
 const header=headerAtTop?box.y:bottom,edge=headerAtTop?bottom:box.y;
 const left=box.x,right=box.x+box.w;
 const modules=blocks.filter(b=>/^\d+A\d+$/.test(b.text)&&Math.abs(b.y-header)<7)
  .map(b=>({text:b.text,gap:Math.min(Math.abs(left-(b.x+b.w)),Math.abs(b.x-right))}))
  .filter(b=>b.gap<4).sort((a,b)=>a.gap-b.gap);
 const divided=horizontal.some(l=>Math.abs(min(l,'x')-box.x)<1&&Math.abs(max(l,'x')-box.x-box.w)<1&&
  Math.abs(l.a.y-header)>6&&Math.abs(l.a.y-header)<box.h*.4);
 if(!modules.length||modules[1]&&modules[1].gap-modules[0].gap<1||!divided)return null;
 const leads=lines.filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)<.85&&
  (headerAtTop?max(l,'y')>edge+8:min(l,'y')<edge-8))
  .flatMap(l=>[l.a,l.b].filter(p=>Math.abs(p.y-edge)<1&&p.x>box.x&&p.x<box.x+box.w));
 if(leads.length!==1)return null;
 const pins=blocks.filter(b=>(/^\d+$/.test(b.text)||b!==channel&&b.text===channel.text)&&inBox(b,box,1)&&Math.abs(b.y-edge)<11&&
  Math.abs(b.x+b.w/2-leads[0].x)<5);
 if(pins.length!==1)return null;
 return {module:modules[0].text,pin:pins[0].text,x:leads[0].x,y:edge};
}
export function recognizePageCircuit(g,blocks,candidates,initial,cables,options={}){
 g={...g,cableScreens:[...screenCableRows(g,blocks),...compactCableScreens(g,blocks,options),...initial.flatMap(d=>d.cableScreens||[])]};const signalSymbols=signalPageSymbols(g,blocks,initial,options).filter(d=>!(d.type==='pageBoundary'&&initial.some(i=>i.ports?.some(a=>d.ports.some(b=>Math.hypot(a.x-b.x,a.y-b.y)<3))))).filter(d=>!['fieldSignal2','fieldSignal3'].includes(d.type)||!initial.some(i=>i.type==='fieldCable5'&&Math.abs(d.box.x-i.box.x)<1&&Math.abs(d.box.y-i.box.y)<1||d.box.w*d.box.h>i.box.w*i.box.h*2&&inBox({x:i.box.x+i.box.w/2,y:i.box.y+i.box.h/2},d.box))),devices=[...structuredClone(initial),...signalSymbols.filter(d=>d.type!=='dc'||!blocks.some(b=>/^DO\d+$/.test(b.text)))],lines=g.primitives||[],vertical=lines.filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)<.4),horizontal=lines.filter(l=>!l.dashed&&Math.abs(l.a.y-l.b.y)<.4),diags=lines.filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)>2&&Math.abs(l.a.y-l.b.y)>2),rects=g.shapes.filter(r=>r.detected==='rectangle'),annotations=[],boundaries=[];
 const add=d=>{d.id??='page-device-'+devices.length;d.geometryDetected=true;d.confirmed=false;d.review=true;d.parts??=[];d.evidence??=[{feature:'symbol_geometry_and_terminal_labels',count:d.ports.length}];devices.push(d);return d;};
 const closestTag=(box,pattern)=>candidates.filter(c=>pattern.test(c.code)&&Math.abs(c.x-box.x)<box.w+80&&Math.abs(c.y-box.y)<box.h+35).sort((a,b)=>tagBoxDistance(a,box)-tagBoxDistance(b,box)||dist(a,{x:box.x+box.w/2,y:box.y+box.h/2})-dist(b,{x:box.x+box.w/2,y:box.y+box.h/2}))[0]?.code;
 // Three equally spaced power contacts must have matching L/T terminal labels.
 const bladeGroups=[];for(const a of diags.filter(l=>max(l,'y')-min(l,'y')>7&&max(l,'y')-min(l,'y')<30&&max(l,'x')-min(l,'x')<12)){
 const row=diags.filter(l=>Math.abs(min(l,'y')-min(a,'y'))<.5&&Math.abs(max(l,'y')-max(a,'y'))<.5).sort((a,b)=>min(a,'x')-min(b,'x'));
 if(row.length!==3)continue;const xs=row.map(l=>(l.a.y>l.b.y?l.a:l.b).x),pitch=(xs[2]-xs[0])/2;if(pitch<4||Math.abs(xs[1]-xs[0]-pitch)>pitch*.1)continue;
 const top=min(a,'y')-pitch*.6,bottom=max(a,'y')+pitch*.6,box={x:xs[0]-pitch*.65,y:top,w:pitch*3.3,h:bottom-top};if(bladeGroups.some(b=>Math.abs(b.y-top)<1)||devices.some(d=>d.type==='motorBreaker'&&inBox({x:xs[1],y:top+10},d.box)))continue;
 if(!['1L1','3L2','5L3'].every(t=>blocks.some(b=>b.text===t&&Math.abs(b.y-top)<10&&b.x>box.x&&b.x<box.x+box.w+10)))continue;
 const tag=closestTag(box,/^\d*(?:K|KM|KA|KT)\d+$/);if(!tag)continue;bladeGroups.push(box);add({type:'contactor3',tag,box,ref:tag,blades:row,ports:xs.flatMap((x,i)=>[{id:String(i*2+1),x,y:top,label:['1L1','3L2','5L3'][i]},{id:String(i*2+2),x,y:bottom,label:['2T1','4T2','6T3'][i]}])});
 }
 // A1/A2 may be drawn in either order. Require both labels and independent
 // centered leads; preserve the printed terminal names rather than guessing polarity.
 for(const r of rects.filter(r=>r.w>8&&r.w<50&&r.h>4&&r.h<24)){
 const at=side=>blocks.filter(b=>/^A[12]$/.test(b.text)&&b.x>r.x-8&&b.x<r.x+r.w+8&&(side==='top'?b.y<r.y&&b.y>r.y-25:b.y>r.y+r.h&&b.y<r.y+r.h+25)).sort((a,b)=>Math.abs(a.y-(side==='top'?r.y:r.y+r.h))-Math.abs(b.y-(side==='top'?r.y:r.y+r.h)))[0];
 const above=at('top'),below=at('bottom');if(!above||!below||above.text===below.text)continue;
 const tag=closestTag(r,/^\d*(?:K|KM|KA|KT)\d+$/);if(!tag)continue;const x=r.x+r.w/2,top=vertical.filter(l=>Math.abs(l.a.x-x)<.5&&Math.abs(max(l,'y')-r.y)<.5).sort((a,b)=>min(a,'y')-min(b,'y'))[0],bottom=vertical.find(l=>Math.abs(l.a.x-x)<.5&&Math.abs(min(l,'y')-r.y-r.h)<.5);if(!top||!bottom)continue;
 const models=blocks.filter(b=>b.x>r.x-85&&b.x<r.x+r.w+5&&b.y>r.y-38&&b.y<r.y+r.h+24&&/^(?:RFT\S+|SRU\S+|SR20T)$/.test(b.text)).sort((a,b)=>a.y-b.y).map(b=>b.text),legacyModel=blocks.filter(b=>b.y>r.y+r.h&&b.y<r.y+r.h+24&&b.x>r.x-40&&b.x<r.x+r.w&&!/^A[12]$/.test(b.text)).map(b=>b.text).join(' ');
 add({type:'contactorCoil',tag,...(models.some(s=>s.startsWith('RFT'))?{displayName:'继电器线圈'}:{}),box:{x:r.x,y:min(top,'y'),w:r.w,h:max(bottom,'y')-min(top,'y')},ports:[{id:above.text,label:above.text,x,y:min(top,'y')},{id:below.text,label:below.text,x,y:max(bottom,'y')}],ratings:{model:models.length?models.join(' / '):legacyModel},description:'继电器/接触器线圈；A1、A2按原图标注接入，关联同位号触点'});
 }
 // A shunt-release coil has its own designator and C1/C2 leads. A plain
 // rectangle or a breaker model number alone is not evidence for a coil.
 if(!options.legacyDeviceCoverage)for(const r of rects.filter(r=>r.w>8&&r.w<50&&r.h>4&&r.h<24)){
 const x=r.x+r.w/2;
 const tags=blocks.filter(b=>/^\d*Q\d+\.YO$/i.test(b.text)&&Math.abs(b.y-r.y)<r.h+3&&
  Math.min(Math.abs(b.x+b.w-r.x),Math.abs(b.x-r.x-r.w))<9);
 if(tags.length!==1)continue;
 const sides=[r.y,r.y+r.h],ports=sides.map((edge,i)=>{
  const labels=blocks.filter(b=>/^C[12]$/.test(b.text)&&Math.abs(b.x-x)<r.w*.7&&Math.abs(b.y-edge)<24&&(i?b.y>edge:b.y<edge));
  const leads=vertical.filter(l=>Math.abs(l.a.x-x)<.65&&Math.abs((i?min:max)(l,'y')-edge)<.5&&max(l,'y')-min(l,'y')>3);
  if(labels.length!==1||leads.length!==1)return null;
  return {id:labels[0].text,label:labels[0].text,x:leads[0].a.x,y:edge};
 });
 if(ports.some(p=>!p)||ports[0].id===ports[1].id||devices.some(d=>d.ports?.some(a=>ports.some(b=>dist(a,b)<.85))))continue;
 add({type:'shuntRelease',tag:tags[0].text,tagAnchor:tags[0],box:r,ports,
  description:'原图分励脱扣线圈，按 C1/C2 接线并显示得电。主断路器脱扣可在主器件上操作。',
  evidence:[{feature:'shunt_release_designator_enclosure_and_two_numbered_leads',count:2}]});
 }
 for(const r of rects.filter(r=>r.w>35&&r.h>30)){
 const channel=blocks.find(b=>inBox(b,r)&&/^(DI|DO)\d+$/.test(b.text));if(channel){const module=blocks.filter(b=>/^\d+A\d+$/.test(b.text)&&dist(b,r)<45).sort((a,b)=>dist(a,r)-dist(b,r))[0]?.text;
 const pin=blocks.filter(b=>/^\d+$/.test(b.text)&&inBox(b,r)&&b.y>r.y+r.h*.7).sort((a,b)=>b.y-a.y)[0]?.text,tail=vertical.filter(l=>Math.abs(min(l,'y')-(r.y+r.h))<1.5&&l.a.x>r.x&&l.a.x<r.x+r.w&&max(l,'y')-min(l,'y')>15).sort((a,b)=>Math.abs(a.a.x-(r.x+r.w/2))-Math.abs(b.a.x-(r.x+r.w/2)))[0];
 const alternate=tail?null:plcLeadAtOppositeEdge(r,channel,blocks,lines,horizontal);
 if(!tail&&!alternate)continue;
 const ioModule=alternate?.module??module,number=alternate?.pin??pin;
 add({type:channel.text.startsWith('DI')?'plcDI':'plcDO',tag:[ioModule,channel.text].filter(Boolean).join('.'),channel:channel.text,module:ioModule,pin:number,box:r,ports:[{id:channel.text.startsWith('DI')?'I':'Q',label:number||channel.text,x:alternate?.x??tail.a.x,y:alternate?.y??r.y+r.h}],hiddenPorts:channel.text.startsWith('DI')?['M']:['P','M'],...alternate&&{evidence:[{feature:'plc_box_header_and_labeled_external_lead',count:1}]},description:blocks.filter(b=>inBox(b,r)&&!/^\d+$/.test(b.text)).map(b=>b.text).join(' ')});continue;}
 // An explicitly labeled safety controller I/O or bidirectional DIO is
 // an interface; preserve the lead and its printed terminal without guessing direction.
 const interfaceChannel=blocks.find(b=>inBox(b,r)&&/^(?:IN|OUT|DIO)\d+$/.test(b.text));
 if(interfaceChannel){
  if(devices.some(d=>Math.abs(d.box.x-r.x)<1&&Math.abs(d.box.y-r.y)<1))continue;
  const lead=plcLeadAtOppositeEdge(r,interfaceChannel,blocks,lines,horizontal);
  if(lead)add({type:'signalInterface1',tag:lead.module+'.'+interfaceChannel.text,module:lead.module,channel:interfaceChannel.text,
   pin:lead.pin,box:r,ports:[{id:'1',label:lead.pin,x:lead.x,y:lead.y}],description:blocks.filter(b=>inBox(b,r)).map(b=>b.text).join(' ')});
  continue;
 }
 const power=blocks.find(b=>b.text==='24VDC'&&inBox(b,r)),output=blocks.find(b=>b.text==='OUTPUT'&&inBox(b,r));if(!power||!output)continue;
 const tails=vertical.filter(l=>Math.abs(max(l,'y')-r.y)<1&&l.a.x>r.x&&l.a.x<r.x+r.w&&min(l,'y')<r.y-2).sort((a,b)=>a.a.x-b.a.x);if(tails.length!==2)continue;
 add({type:'pressureOutput2',tag:'压差高反馈',box:r,temporaryTag:true,ports:[{id:'P',label:'24VDC',x:tails[0].a.x,y:r.y},{id:'Q',label:'OUTPUT',x:tails[1].a.x,y:r.y}],description:'原图两线压差高反馈装置；点击手动模拟输出，不推断器件内部实现'});
 }
 // Labeled cross-sheet conductors: preserve incoming and outgoing endpoints, never equate 400VAC-L3 with control L3.
 const labels=blocks.filter(b=>/^400VAC-(?:L[123]|N)-\d+$|^GB-24V$|^GB-0V$|^L\d+$|^M\d+$/.test(b.text));
 for(const b of labels){const h=horizontal.filter(l=>Math.abs(l.a.y-(b.y+3))<2&&min(l,'x')<b.x+3&&max(l,'x')>b.x+5&&max(l,'x')-min(l,'x')>20).sort((a,c)=>Math.abs(a.a.y-b.y-3)-Math.abs(c.a.y-b.y-3))[0];if(!h)continue;const x=Math.abs(b.x-min(h,'x'))<30?min(h,'x'):max(h,'x'),p={x,y:h.a.y};if(boundaries.some(q=>q.label===b.text&&dist(q,p)<3))continue;boundaries.push({...p,label:b.text,side:Math.abs(x-min(h,'x'))<1?'in':'out',reference:blocks.filter(q=>/^\/\d+-\d+$/.test(q.text)&&dist(q,p)<45).sort((a,b)=>dist(a,p)-dist(b,p))[0]?.text||null});}
 const derivedN=psuNeutralInlet(g,blocks,devices);if(derivedN&&!boundaries.some(b=>dist(b,derivedN)<1))boundaries.push(derivedN);
 const neutral=boundaries.find(b=>(/^400VAC-N-/.test(b.label)||b.derivedNeutral)&&b.side==='in');const phases=boundaries.filter(b=>/^400VAC-L[123]-/.test(b.label)&&b.side==='in').sort((a,b)=>a.y-b.y);if(phases.length===3)add({type:'threephase',tag:'400VAC三相电源边界',box:{x:phases[0].x-9,y:phases[0].y-6,w:18,h:Math.max(phases[2].y,neutral?.y||0)-phases[0].y+12},ports:[...phases.map((b,i)=>({...b,id:'L'+(i+1)})),...(neutral?[{...neutral,id:'N'}]:[])],hiddenPorts:neutral?[]:['N'],state:true,boundary:true,ratings:{voltageV:400},description:'原图跨页三相供电接口；在本页仿真中作为理想外部源'});
 // Single drawn phase plus neutral feeds an identified L/N heater. This is an explicit
 // standalone-page test source; document linkage suppresses it when upstream pages connect.
 if(phases.length===1&&neutral&&devices.some(d=>['immersionHeater','lnHeaterFan'].includes(d.type)))add({type:'ac',tag:phases[0].label+' / '+neutral.label+'供电接口',box:{x:phases[0].x-8,y:Math.min(phases[0].y,neutral.y)-6,w:16,h:Math.abs(neutral.y-phases[0].y)+12},ports:[{...phases[0],id:'P'},{...neutral,id:'N'}],state:true,boundary:true,simulationBoundary:'external-ac-supply',description:'原图单相与中性线跨页供电接口；本页采用理想交流测试源，多页工程由实际跨页来线供电。'});
 const gbP=boundaries.find(b=>b.label==='GB-24V'&&b.side==='in'),gbN=boundaries.find(b=>b.label==='GB-0V'&&b.side==='in'),controlP=boundaries.filter(b=>/^L\d+$/.test(b.label)&&b.side==='in'),controlN=boundaries.filter(b=>/^M\d+$/.test(b.label)&&b.side==='in'),ctlP=controlP.length===1?controlP[0]:null,ctlN=controlN.length===1?controlN[0]:null;
 for(const [a,b,tag,isControl]of [[gbP,gbN,'GB-24V / GB-0V',false],[ctlP,ctlN,ctlP&&ctlN?ctlP.label+' / '+ctlN.label+'控制接口':'',true]])if(a&&b&&(!isControl||Math.abs(a.y-b.y)<50))add({type:'dc',tag,box:{x:a.x-8,y:Math.min(a.y,b.y)-6,w:16,h:Math.abs(b.y-a.y)+12},ports:[{...a,id:'P'},{...b,id:'N'}],state:true,boundary:true,simulationBoundary:isControl?'ideal-control-supply':'external-dc-supply',description:isControl?'图示跨页控制供电接口；通断演示采用理想测试源，不推断实际电压和交流直流类型。':'图示跨页电源接口；外部电源作为理想边界，非本页实体电源'});
 for(const b of boundaries.filter(b=>b.side==='out'&&b.label!=='L3'&&b.label!=='M6'))add({type:'pageBoundary',tag:b.label,box:{x:b.x-5,y:b.y-5,w:10,h:10},ports:[{...b,id:'1'}],boundary:true,description:'跨页延续 '+(b.reference||'')+'；只保留本页连接，不推断另一页'});
 // Associate every actually drawn auxiliary contact, including the small unconnected reference table.
 const statusOwner=tag=>initial.some(d=>(['spdACSingle','spdACThree'].includes(d.type)||d.statusFeedbackVerified===true)&&d.tag===tag);
 const localFContact=b=>!b.text.includes('F')||initial.some(d=>(/^thermalBreaker/.test(d.type)||statusOwner(b.text))&&d.tag===b.text);
 const contactTags=blocks.filter(b=>/^\d+[QKF]\d+$/.test(b.text)&&(localFContact(b)||!options.legacyCrossPageGeometry));const labelsBy=t=>blocks.filter(b=>b.text.split(/\s+/)[0]===t);
 // A three-terminal conversion symbol is one group, not two unrelated contacts.
 const conversionBlades=[],conversionPins=[...new Set(blocks.map(b=>b.text.split(/\s+/)[0]).filter(t=>/^[1-9]1$/.test(t)))].sort((a,b)=>Number(a)-Number(b)).map(t=>[t,String(Number(t)+1),String(Number(t)+3)]).filter(p=>p.every(t=>labelsBy(t).length));
 for(const pins of conversionPins)for(const common of labelsBy(pins[0])){
 const nc=labelsBy(pins[1]).find(t=>t.x<common.x&&common.x-t.x<45&&t.y>common.y+5&&t.y<common.y+30),no=labelsBy(pins[2]).find(t=>nc&&Math.abs(t.x-nc.x)<2&&Math.abs(t.y-common.y)<2);if(!nc||!no)continue;
 const region={x:Math.min(nc.x,no.x)-3,y:no.y-3,w:common.x-Math.min(nc.x,no.x)+18,h:nc.y-no.y+10};
 const blade=diags.find(l=>inBox(l.a,region,1)&&inBox(l.b,region,1)&&Math.abs(l.a.x-l.b.x)>7&&Math.abs(l.a.y-l.b.y)>2);if(!blade)continue;
 const hs=horizontal.filter(l=>inBox(l.a,region,1)&&inBox(l.b,region,1));const commonTail=hs.find(l=>max(l,'x')>common.x&&Math.abs(l.a.y-(common.y+1.5))<2),ncTail=hs.find(l=>Math.abs(l.a.y-(nc.y+1.5))<2&&Math.abs(min(l,'x')-nc.x)<2),noTail=hs.find(l=>Math.abs(l.a.y-(no.y+1.5))<2&&Math.abs(min(l,'x')-no.x)<2);if(!commonTail||!ncTail||!noTail)continue;
 const stem=vertical.find(l=>inBox(l.a,region,1)&&inBox(l.b,region,1)&&Math.abs(max(l,'y')-ncTail.a.y)<1&&min(l,'y')<max(l,'y')-5);if(!stem)continue;
 const tag=contactTags.filter(t=>(/[QK]/.test(t.text)||initial.some(d=>(/^thermalBreaker/.test(d.type)||['spdACSingle','spdACThree'].includes(d.type))&&d.tag===t.text))&&Math.abs(t.x-region.x)<80&&t.y<region.y&&region.y-t.y<75).sort((a,b)=>dist(a,region)-dist(b,region))[0]?.text;if(!tag||statusOwner(tag)&&pins[0]!=='11'||!tag.includes('K')&&!['11','21'].includes(pins[0]))continue;
 const ports=[{id:pins[0],label:pins[0],x:max(commonTail,'x'),y:commonTail.a.y},{id:pins[1],label:pins[1],x:min(ncTail,'x'),y:ncTail.a.y},{id:pins[2],label:pins[2],x:min(noTail,'x'),y:noTail.a.y}];
 const external=ports.some(p=>lines.some(l=>!l.dashed&&dist(l.a,l.b)>8&&((dist(l.a,p)<.8&&!inBox(l.b,region,1))||(dist(l.b,p)<.8&&!inBox(l.a,region,1)))));
 conversionBlades.push(blade);add({type:statusOwner(tag)?'spdAuxChangeover':tag.includes('K')?'changeover':pins[0]==='11'?'breakerAuxChangeover':'breakerAuxChangeover2',tag,ref:tag,...(tag.includes('K')?{displayName:'继电器转换触点 · '+pins.join('/')} :{}),box:region,ports:ports.map((p,i)=>({...p,id:tag.includes('K')?['11','12','14'][i]:p.id})),blades:[{...blade,changeover:true,movingEnd:dist(blade.a,{x:max(commonTail,'x'),y:commonTail.a.y})>dist(blade.b,{x:max(commonTail,'x'),y:commonTail.a.y})?'a':'b',restPoint:dist(blade.a,{x:max(commonTail,'x'),y:commonTail.a.y})>dist(blade.b,{x:max(commonTail,'x'),y:commonTail.a.y})?blade.a:blade.b,activePoint:{x:max(noTail,'x'),y:noTail.a.y}}],referenceOnly:!external,contactPair:pins.join('/'),description:external?'原图三端转换辅助触点，关联同位号器件':'原图三端转换触点索引，无本页外接线；关联同位号器件',evidence:[{feature:'three_terminal_conversion_contact_with_blade_and_nc_stem',count:3}]});
 }
 // Match both vertical orientations using one geometric rule. Reflection also
 // transforms text baselines; the original terminal identities and blade are retained.
 for(const reflection of [1,-1])for(const direction of [1,-1]){
 const physical=p=>({x:p.x*reflection,y:p.y*direction}),orient=l=>direction===1&&reflection===1?l:{...l,a:physical(l.a),b:physical(l.b),original:l},orientLabel=b=>({...b,original:b,x:reflection===1?b.x:-b.x-b.w,y:direction===1?b.y:-b.y+b.h}),vs=vertical.map(orient),hs=horizontal.map(orient),ds=diags.map(orient),orientedLabels=t=>labelsBy(t).map(orientLabel);
 for(const pins of conversionPins)for(const common of orientedLabels(pins[0])){
  const no=orientedLabels(pins[2]).filter(t=>Math.abs(t.x-common.x)<5&&common.y-t.y>16&&common.y-t.y<40).sort((a,b)=>Math.abs(a.x-common.x)-Math.abs(b.x-common.x))[0];
  const nc=no&&orientedLabels(pins[1]).find(t=>Math.abs(t.y-no.y)<2&&no.x-t.x>7&&no.x-t.x<28);if(!nc)continue;
  const nearTail=(label,base)=>vs.filter(l=>Math.abs(l.a.x-label.x+1.2)<3&&max(l,'y')-min(l,'y')>4&&max(l,'y')-min(l,'y')<13&&Math.abs((base==='top'?min(l,'y'):max(l,'y'))-label.y)<4).sort((a,b)=>Math.abs(a.a.x-label.x+1.2)-Math.abs(b.a.x-label.x+1.2))[0];
  const noTail=nearTail(no,'top'),ncTail=nearTail(nc,'top'),commonTail=nearTail(common,'bottom');if(!noTail||!ncTail||!commonTail||Math.abs(noTail.a.x-commonTail.a.x)>1||Math.abs(max(noTail,'y')-max(ncTail,'y'))>1)continue;
  const pivot={x:commonTail.a.x,y:min(commonTail,'y')},tip={x:noTail.a.x,y:max(noTail,'y')},pitch=noTail.a.x-ncTail.a.x;
  if(pitch<7||pitch>28)continue;
  const overhang=hs.find(l=>Math.abs(l.a.y-max(ncTail,'y'))<.6&&Math.abs(min(l,'x')-ncTail.a.x)<.6&&max(l,'x')>ncTail.a.x+pitch*.6&&max(l,'x')<noTail.a.x-1);if(!overhang)continue;
  const blade=ds.find(l=>[l.a,l.b].some(p=>dist(p,pivot)<.6)&&[l.a,l.b].some(p=>p.x>ncTail.a.x+pitch*.4&&p.x<noTail.a.x-1&&Math.abs(p.y-max(ncTail,'y'))<3));if(!blade||conversionBlades.includes(blade.original||blade))continue;
  const box={x:ncTail.a.x-2,y:Math.min(min(ncTail,'y'),min(noTail,'y')),w:pitch+4,h:max(commonTail,'y')-Math.min(min(ncTail,'y'),min(noTail,'y'))};
  const physicalBox={...box,x:reflection===1?box.x:-box.x-box.w,y:direction===1?box.y:-box.y-box.h};
  const scored=contactTags.filter(t=>pins[0]==='11'||localFContact(t)).map(orientLabel).filter(t=>t.y>box.y&&t.y<box.y+box.h).map(t=>({tag:t.text,anchor:t.original,gap:Math.max(box.x-t.x-t.w,t.x-box.x-box.w,0),dy:Math.abs(t.y-t.h/2-box.y-box.h/2)})).filter(t=>t.gap<32).map(t=>({...t,score:t.gap+t.dy*.25})).sort((a,b)=>a.score-b.score);
  // A label may sit on either side. Competing different identifiers remain unresolved.
  const best=scored[0],tag=best&&!scored.some(t=>t.tag!==best.tag&&t.score-best.score<3)?best.tag:null;if(!tag||statusOwner(tag)&&pins[0]!=='11'||!tag.includes('K')&&!['11','21'].includes(pins[0]))continue;
  const ports=[{id:pins[0],label:pins[0],x:commonTail.a.x,y:max(commonTail,'y')},{id:pins[1],label:pins[1],x:ncTail.a.x,y:min(ncTail,'y')},{id:pins[2],label:pins[2],x:noTail.a.x,y:min(noTail,'y')}].map(p=>({...p,...physical(p)}));
  const external=ports.some(p=>lines.some(l=>!l.dashed&&dist(l.a,l.b)>8&&((dist(l.a,p)<.8&&!inBox(l.b,physicalBox,.5))||(dist(l.b,p)<.8&&!inBox(l.a,physicalBox,.5)))));
  conversionBlades.push(blade.original||blade);add({type:statusOwner(tag)?'spdAuxChangeover':tag.includes('K')?'changeover':pins[0]==='11'?'breakerAuxChangeover':'breakerAuxChangeover2',tag,ref:tag,...(tag.includes('K')?{displayName:'继电器转换触点 · '+pins.join('/')} :{}),box:physicalBox,tagAnchor:best.anchor,ports:ports.map((p,i)=>({...p,id:tag.includes('K')?['11','12','14'][i]:p.id})),blades:[{...(blade.original||blade),changeover:true,movingEnd:dist(blade.a,pivot)>dist(blade.b,pivot)?'a':'b',restPoint:dist(blade.a,pivot)>dist(blade.b,pivot)?physical(blade.a):physical(blade.b),activePoint:physical(tip)}],referenceOnly:!external,contactPair:pins.join('/'),description:'原图竖向三端转换触点；公共端接常闭或常开端，关联同位号'+(statusOwner(tag)?'防雷器':tag.includes('K')?'线圈':'保护开关'),evidence:[{feature:'vertical_changeover_numbered_stubs_blade_and_nc_overhang',count:3}]});
 }
 }
 // Numbered NC auxiliary contacts: require both stubs and the physical NC overhang.
 for(let group=3;group<=9;group++)for(const upper of labelsBy(group+'1'))for(const lower of labelsBy(group+'2')){
  if(Math.abs(upper.x-lower.x)>2||lower.y-upper.y<22||lower.y-upper.y>40)continue;
  const blade=diags.find(l=>min(l,'y')>upper.y+3&&max(l,'y')<lower.y-3&&max(l,'y')-min(l,'y')>10&&max(l,'x')-min(l,'x')<8&&!conversionBlades.some(b=>dist(b.a,l.a)<1&&dist(b.b,l.b)<1));if(!blade)continue;const pivot=blade.a.y>blade.b.y?blade.a:blade.b,tip=blade.a.y<blade.b.y?blade.a:blade.b;
  const top=vertical.find(l=>Math.abs(l.a.x-pivot.x)<.5&&Math.abs(min(l,'y')-upper.y)<2&&max(l,'y')>tip.y&&max(l,'y')<tip.y+4),bottom=vertical.find(l=>Math.abs(l.a.x-pivot.x)<.5&&Math.abs(min(l,'y')-pivot.y)<.5&&Math.abs(max(l,'y')-lower.y)<6),cap=top&&horizontal.find(l=>Math.abs(l.a.y-max(top,'y'))<.5&&Math.abs(min(l,'x')-pivot.x)<.5&&max(l,'x')>=tip.x&&max(l,'x')-min(l,'x')<6);if(!top||!bottom||!cap||Math.abs(pivot.x-upper.x)>5)continue;
  const box={x:pivot.x-5,y:min(top,'y'),w:18,h:max(bottom,'y')-min(top,'y')},tags=contactTags.filter(t=>/K/.test(t.text)&&t.y>=box.y-4&&t.y<=box.y+box.h+4&&Math.min(Math.abs(t.x+t.w-box.x),Math.abs(t.x-box.x-box.w))<35).sort((a,b)=>dist(a,box)-dist(b,box));if(!tags.length||tags[1]&&tags[1].text!==tags[0].text&&Math.abs(dist(tags[1],box)-dist(tags[0],box))<3)continue;const tag=tags[0].text,pins=[group+'1',group+'2'];
  add({type:'contactNC',tag,ref:tag,displayName:'继电器常闭触点 · '+pins.join('/'),contactPair:pins.join('/'),box,ports:[{id:'21',label:pins[0],x:pivot.x,y:min(top,'y')},{id:'22',label:pins[1],x:pivot.x,y:max(bottom,'y')}],blades:[{...blade,thresholdContact:true,movingEnd:tip===blade.a?'a':'b',closedPoint:tip,openPoint:{x:tip.x+7,y:tip.y}}],referenceOnly:false,description:'原图'+pins.join('–')+'常闭辅助触点；关联同位号线圈，线圈失电时闭合、得电时断开；保留实际端子编号。',evidence:[{feature:'numbered_NC_pair_two_stubs_overhang_and_blade',count:2}]});
 }
 const seen=[];for(const [a,b,kind]of [['13','14','NO'],['21','22','NC'],['1L1','2T1','NO'],['3L2','4T2','NO'],['5L3','6T3','NO']])for(const x of labelsBy(a))for(const y of labelsBy(b)){
 if(kind==='NC'&&/^[1-9]1$/.test(a)&&blocks.some(t=>t.text===String(Number(a)+3)&&(Math.abs(t.x-x.x)<5&&Math.abs(t.y-y.y)<2&&Math.abs(t.y-x.y)>12||Math.abs(t.x-y.x)<2&&Math.abs(t.y-x.y)<2&&Math.abs(t.y-y.y)>5)))continue;
 if(dist(x,y)>45||dist(x,y)<8)continue;const box={x:Math.min(x.x,y.x)-11,y:Math.min(x.y,y.y)-3,w:Math.abs(x.x-y.x)+29,h:Math.abs(x.y-y.y)+15};if(devices.some(d=>['motorBreaker','contactor3'].includes(d.type)&&inBox(x,d.box,3)))continue;
 const blade=diags.filter(l=>inBox(l.a,box,1)&&inBox(l.b,box,1)).sort((p,q)=>dist(p.a,x)-dist(q.a,x))[0];if(!blade||conversionBlades.some(l=>dist(l.a,blade.a)<1&&dist(l.b,blade.b)<1)||seen.some(l=>dist(l.a,blade.a)<1&&dist(l.b,blade.b)<1))continue;
 const tag=contactTags.filter(t=>!statusOwner(t.text)&&Math.abs(t.x-box.x)<70&&Math.abs(t.y-box.y)<85).sort((p,q)=>dist(p,box)-dist(q,box))[0]?.text;if(!tag)continue;
 const verticalContact=Math.abs(x.y-y.y)>Math.abs(x.x-y.x),axis=verticalContact?max(blade,'x'):null;
 const ports=verticalContact?[{id:a,label:a,x:axis,y:x.y},{id:b,label:b,x:axis,y:y.y-4.2}]:[{id:a,label:a,x:x.x,y:max(blade,'y')},{id:b,label:b,x:y.x,y:kind==='NC'?max(blade,'y'):min(blade,'y')}];
 seen.push(blade);const referenceOnly=!verticalContact;add({type:(tag.includes('Q')||initial.some(d=>/^thermalBreaker/.test(d.type)&&d.tag===tag))?(kind==='NO'?'breakerAuxNO':'breakerAuxNC'):(kind==='NO'?'contactNO':'contactNC'),tag,ref:tag,box:union([box,...ports.map(pointBox)]),ports:ports.map((p,i)=>({...p,id:tag.includes('K')?(kind==='NO'?['13','14']:['21','22'])[i]:p.id})),blades:[blade],referenceOnly,description:referenceOnly?'原图触点索引表示，无外接线路；关联同位号器件':'原图实际接线辅助触点；关联同一保护开关'});
 }
 devices.push(...recognizeFieldContacts(g,blocks,devices));
 // CAN field rectangles keep their printed function; they are external three-wire
 // interfaces, with no inferred transceiver, supply or protocol state.
 for(const d of devices.filter(d=>d.type==='fieldSignal3'&&/CAN/.test(d.description||''))){const owner=devices.find(c=>c.type==='canChannel9'&&d.box.x<c.box.x+c.box.w&&d.box.x+d.box.w>c.box.x&&d.box.y>c.box.y+c.box.h);if(owner){d.displayName='CAN现场接口';d.tag=owner.tag+'现场接口（临时）';d.description+='；CAN现场三线接入边界，原图未标独立设备位号，不推断内部电路或通信状态';}}
 // Extract endpoint paths on partial pages too; complete system recognition remains a separate claim.
 const powerPage=devices.some(d=>d.type==='contactor3')&&devices.some(d=>d.type==='contactorCoil')&&devices.some(d=>d.type==='plcDO');const signalPage=signalSymbols.some(d=>d.type==='signalChannel5')&&signalSymbols.some(d=>d.type==='fieldSignal2');const partial=!powerPage&&!signalPage;
 // Multiple detectors may find the same drawn supply boundary. Keep one physical
 // set of ports, so an arrow has one endpoint and cannot create parallel test sources.
 for(let i=devices.length-1;i>=0;i--){const d=devices[i];if(!['dc','ac','threephase'].includes(d.type)||!d.boundary)continue;if(devices.some((q,j)=>j<i&&q.type===d.type&&q.boundary&&q.ports.length===d.ports.length&&d.ports.every(a=>q.ports.some(b=>a.id===b.id&&dist(a,b)<.85))))devices.splice(i,1);}
 // Keep one terminal at each external arrow; specialized supply ports take precedence.
 for(let i=devices.length-1;i>=0;i--){const d=devices[i];if(d.type!=='pageBoundary')continue;if(devices.some((q,j)=>j!==i&&q.ports?.some(a=>d.ports.some(b=>dist(a,b)<.85))&&(q.type!=='pageBoundary'||j<i)))devices.splice(i,1);}
 if(options.whole||initial.some(d=>d.type==='signalSPD'))devices.push(...referenceDevices(g,blocks,devices,options));
 for(const d of devices){
  if(d.type==='motorBreaker'){const snap=p=>{const ys=vertical.filter(l=>Math.abs(l.a.x-p.x)<.4).flatMap(l=>[l.a.y,l.b.y]).sort((a,b)=>Math.abs(a-p.y)-Math.abs(b-p.y));return {...p,y:Math.abs(ys[0]-p.y)<d.pitch*.3?ys[0]:p.y};};d.ports=d.ports.map(snap);const mechanism={x:d.box.x-d.pitch*2,y:d.ports[0].y,w:d.box.w+d.pitch*2,h:d.ports[1].y-d.ports[0].y};d.maskBoxes=[mechanism];d.drawingBox=mechanism;d.blades=diags.filter(l=>inBox(l.a,d.box)&&inBox(l.b,d.box)&&max(l,'y')-min(l,'y')>10&&max(l,'x')-min(l,'x')<8);}
  if(d.type==='motor3'){d.ports=d.ports.map(p=>{const lead=vertical.filter(l=>Math.abs(l.a.x-p.x)<.4&&Math.abs(min(l,'y')-p.y)<.3&&max(l,'y')-p.y>2&&max(l,'y')-p.y<d.box.h).sort((a,b)=>max(a,'y')-max(b,'y'))[0];return lead?{...p,y:max(lead,'y')}:p;});d.box=union([d.box,...d.ports.map(pointBox)]);}
  if(d.type==='terminalBank'){d.terminalBridges=recognizeTerminalBridges(g,d);d.ports=d.nodes.flatMap(n=>[{id:n.slot+'A',label:n.label,x:n.x,y:n.y-n.r},{id:n.slot+'B',label:n.label,x:n.x,y:n.y+n.r},...(d.nodes.length>9?[{id:n.slot+'C',label:n.label,x:n.x-n.r,y:n.y},{id:n.slot+'D',label:n.label,x:n.x+n.r,y:n.y}]:[])]);d.maskBoxes=d.nodes.map(n=>({x:n.x-n.r,y:n.y-n.r,w:n.r*2,h:n.r*2}));}
  if(d.blades&&d.ports.length===2&&!d.referenceOnly&&d.type!=='fieldContactNO')d.maskBoxes=[{x:d.box.x,y:Math.min(...d.ports.map(p=>p.y)),w:d.box.w,h:Math.max(...d.ports.map(p=>p.y))-Math.min(...d.ports.map(p=>p.y))}];if(d.boundary)d.maskBoxes=[];d.maskBoxes??=[d.box];d.drawingBox??=union([d.box,...d.ports.map(pointBox)]);
 }
 for(const b of blocks.filter(b=>/短接|出厂/.test(b.text))){const next=blocks.filter(t=>t.x>b.x&&Math.abs(t.y-b.y)<3&&/短接|出厂/.test(t.text)).sort((a,b)=>a.x-b.x)[0],sourceText=blocks.filter(t=>t.x>=b.x&&t.x<Math.min(next?.x??Infinity,b.x+100)&&Math.abs(t.y-b.y)<2).sort((a,b)=>a.x-b.x).map(t=>t.text).join('');annotations.push({...b,kind:'conditional_jumper_note',sourceText,text:'原图配置说明（文字提取，需核对）：'+sourceText+'；保留原文，不自动增加短接线。'});}
 // Do not let a collinear dashed cable run continue through an identified heater's
 // internal resistor rungs or case mark. Stop only at its actually drawn L/N border port.
 for(const cable of cables)for(const core of cable.cores){const d=devices.find(d=>d.type==='immersionHeater'&&inBox(core.b,d.box,1)&&d.ports.some(p=>Math.abs(p.x-core.a.x)<.85&&p.y>=core.a.y&&p.y<=core.b.y+1));if(!d)continue;const port=d.ports.find(p=>Math.abs(p.x-core.a.x)<.85&&p.y>=core.a.y&&p.y<=core.b.y+1);core.b={...core.b,y:port.y};core.segments=core.segments?.filter(l=>Math.min(l.a.y,l.b.y)<port.y+1);core.evidence=[...core.evidence||[],'stopped_at_recognized_device_boundary'];}
 if(!options.legacyOffsetCableGeometry)recoverOffsetHeaterCores(cables,devices,blocks,vertical);
 if(!options.legacyProximityGeometry)for(const sensor of proximityCableLeads(g,blocks,devices,cables))add(sensor);
 // The supply core cannot run through a vertical heater's resistor into its return.
 for(const d of devices.filter(d=>d.type==='standstillHeater'))for(const cable of cables)for(const core of cable.cores){const port=d.ports[0];if(Math.abs(port.x-core.a.x)>.85||core.a.y>=port.y||core.b.y<port.y-8||core.b.y>d.box.y+d.box.h+15)continue;core.b={...core.b,y:port.y};core.segments=core.segments?.filter(l=>Math.max(l.a.y,l.b.y)<=port.y+.5);core.evidence=[...core.evidence||[],'stopped_at_recognized_device_boundary'];}
 // A phase cable must stop at the load border, never continue through resistor
 // rungs into the collinear case PE lead. Preserve the separately drawn PE bend.
 for(const d of devices.filter(d=>d.type==='heater3')){
  for(const cable of cables)for(const core of cable.cores){const port=d.ports.find(p=>p.id!=='PE'&&Math.abs(p.x-core.a.x)<.85&&core.a.y<p.y&&core.b.y>=p.y-8&&core.b.y<d.box.y+d.box.h+20);if(!port)continue;core.b={...core.b,y:port.y};core.segments=core.segments?.filter(l=>Math.max(l.a.y,l.b.y)<=port.y+.5);core.evidence=[...core.evidence||[],'stopped_at_recognized_device_boundary'];}
  const pe=d.ports.find(p=>p.id==='PE'),tails=vertical.filter(l=>Math.abs(l.a.x-pe.x)<.4&&min(l,'y')>=pe.y-.5&&max(l,'y')<pe.y+25).sort((a,b)=>min(a,'y')-min(b,'y'));let end=pe.y;for(const l of tails){if(min(l,'y')-end>.5)break;end=Math.max(end,max(l,'y'));}if(end-pe.y<4)continue;
  const cores=cables.flatMap(c=>c.cores).filter(c=>c.label==='PE'&&c.b.x>d.box.x+d.box.w&&c.b.x<d.box.x+d.box.w+35&&Math.abs(c.b.y-end)<.7);if(cores.length!==1)continue;const core=cores[0],pieces=horizontal.filter(l=>Math.abs(l.a.y-end)<.4&&min(l,'x')>=pe.x-.4&&max(l,'x')<=core.b.x+.4).sort((a,b)=>min(a,'x')-min(b,'x'));if(pieces.length<2||Math.abs(min(pieces[0],'x')-pe.x)>.5||Math.abs(max(pieces.at(-1),'x')-core.b.x)>.5||pieces.slice(1).some((l,i)=>min(l,'x')-max(pieces[i],'x')>10))continue;
  const covered=pieces.reduce((sum,l)=>sum+max(l,'x')-min(l,'x'),0);if(covered<(core.b.x-pe.x)*.5)continue;
  d.externalLeadLines=[{a:{x:pe.x,y:pe.y},b:{x:pe.x,y:end}},{a:{x:pe.x,y:end},b:{x:core.b.x,y:end}}];d.evidence.push({feature:'separate_PE_cable_core_and_drawn_case_bend',count:pieces.length});
 }
 for(const d of devices.filter(d=>d.type==='motor6')){d.externalLeadLines=sixMotorCableBends(g,d,cables);for(const cable of cables)for(const core of cable.cores){const p=d.ports.find(p=>/^1[UVW]$/.test(p.id)&&Math.abs(p.x-core.a.x)<.85&&core.a.y<p.y&&core.b.y>=p.y-8&&core.b.y<d.box.y+d.box.h+15);if(p){core.b={...core.b,y:p.y};core.segments=core.segments?.filter(l=>Math.max(l.a.y,l.b.y)<=p.y+.5);}}}
 for(const d of devices.filter(d=>d.type==='microswitch'))for(const cable of cables)for(const core of cable.cores){const p=d.ports[0];if(Math.abs(core.a.x-p.x)<.85&&core.a.y<p.y&&core.b.y>=p.y-8){core.b={...core.b,y:p.y};core.segments=core.segments?.filter(l=>Math.max(l.a.y,l.b.y)<=p.y+.5);}}

 // End each independent segmented core at the external contact border. The
 // contact's arms and blade are symbol artwork, never permanent conductors.
 for(const d of devices.filter(d=>d.type==='fieldContactNO'))for(const cable of cables)for(const core of cable.cores){const p=d.ports.find(p=>Math.abs(p.x-core.a.x)<.85&&core.a.y<p.y&&core.b.y>=p.y-.5&&core.b.y<=d.box.y+d.box.h+1);if(p){core.b={x:p.x,y:p.y};core.segments=core.segments?.filter(l=>Math.min(l.a.y,l.b.y)<p.y+.3);core.target={deviceId:d.id,port:p.id};}}

 const harness=encoderHarnessRoutes(g,devices);
 if(harness?.runs){const inScope=p=>p.x>=harness.box.x-1&&p.x<=harness.box.right+1&&p.y>=harness.box.y-1&&p.y<=harness.box.bottom+1;g={...g,primitives:[...g.primitives.filter(l=>!((Math.abs(l.a.x-l.b.x)<.25||Math.abs(l.a.y-l.b.y)<.25)&&inScope(l.a)&&inScope(l.b))),...harness.runs]};for(const cable of cables)cable.cores=cable.cores.filter(c=>!([c.a,c.b].every(p=>p.x>=harness.box.x&&p.x<=harness.box.right&&p.y>=harness.box.y&&p.y<=harness.box.bottom)));}
 for(const earth of recognizeEarthSymbols(g,blocks,devices))add(earth);
 devices.push(...recognizeGeneric(g,blocks,candidates,devices,options));const connections=extractPortConnections(g,devices,cables);
 // Replace fragmentary optical geometry with independently proved, end-to-end fiber routes.
 const opticalIds=new Set(devices.filter(d=>d.medium==='optical').map(d=>d.id));
 // Generic fibre ports carry their own runs to the coupler; a route counts only when both of its devices are on the page.
 const fibreRoutes=[...(options.opticalRoutes||[]),...devices.flatMap(d=>d.opticalRoutes||[])].filter(l=>opticalIds.has(l.from.deviceId)&&opticalIds.has(l.to.deviceId));
 if(opticalIds.size){connections.links=connections.links.filter(l=>!opticalIds.has(l.from.deviceId)&&!opticalIds.has(l.to.deviceId));connections.links.push(...fibreRoutes);const onFiber=p=>fibreRoutes.some(l=>Math.abs(p.x-l.points[0].x)<.65&&p.y>=Math.min(...l.points.map(q=>q.y))-.65&&p.y<=Math.max(...l.points.map(q=>q.y))+.65);connections.unresolved=connections.unresolved.filter(u=>!u.points.every(onFiber));connections.unconnectedPorts=connections.unconnectedPorts.filter(p=>!opticalIds.has(p.deviceId));for(const d of devices.filter(d=>opticalIds.has(d.id)))for(const p of d.ports)if(!connections.links.some(l=>[l.from,l.to].some(e=>e.deviceId===d.id&&e.port===p.id)))connections.unconnectedPorts.push({deviceId:d.id,port:p.id,x:p.x,y:p.y});}
for(const cable of cables)for(const core of cable.cores){const l=connections.links.find(l=>l.from.deviceId===cable.bankId&&l.from.port===core.slot+'B'&&l.to.deviceId||l.to.deviceId===cable.bankId&&l.to.port===core.slot+'B'&&l.from.deviceId);if(l){const e=l.from.deviceId===cable.bankId?l.to:l.from,d=devices.find(d=>d.id===e.deviceId);core.target={deviceId:e.deviceId,port:e.port,label:d?.ports.find(p=>p.id===e.port)?.label||e.port,evidence:'terminal_and_continuous_geometry'};}}
 const nonElectricalGeometry=connections.unresolved.filter(u=>(g.cableScreens||[]).some(b=>u.points.every(p=>p.x>b.left-20&&p.x<b.left&&Math.abs(p.y-(b.top+b.bottom)/2)<2))||cables.some(c=>{const xs=c.cores.map(q=>q.a.x),ys=c.cores.flatMap(q=>[q.a.y,q.b.y]);return Math.max(...u.points.map(p=>p.y))-Math.min(...u.points.map(p=>p.y))<1&&u.points.every(p=>p.y>Math.min(...ys)&&p.y<Math.max(...ys)&&p.x>Math.min(...xs)-15&&p.x<Math.max(...xs)+15);}));connections.unresolved=connections.unresolved.filter(u=>!nonElectricalGeometry.includes(u));const coverage={symbols:devices.length,connectedSymbols:devices.filter(d=>!d.referenceOnly).length,referenceSymbols:devices.filter(d=>d.referenceOnly).length,connections:connections.links.length,unconnectedPorts:connections.unconnectedPorts};
 return {partial,devices,boundaries,annotations,cableScreens:g.cableScreens,nonElectricalGeometry,connections:connections.links,wireSegments:connections.lines,unresolved:connections.unresolved,coverage,complete:powerPage&&connections.unresolved.length===0,mode:partial?'partial-wiring':signalPage&&!powerPage?'signal-wiring':'power-control',scope:partial?'局部端子接线识别；未识别的元件与悬空线路保留待核对，不推断完整系统':signalPage&&!powerPage?'信号接线识别：通道内部功能、传感器内部电路及模拟量数值未推断':'本页符号与导线几何识别；跨页外部回路和PLC内部供电不在本页中'};
}
export function extractPortConnections(g,devices,cables){
 const tol=.85,terminalPorts=devices.filter(d=>d.type==='terminalBank').flatMap(d=>d.ports),allPorts=devices.filter(d=>!d.referenceOnly).flatMap(d=>d.ports),boxes=devices.flatMap(d=>d.maskBoxes||[d.box]),rects=g.rectangles||[];
 const isBoundary=l=>rects.some(r=>((Math.abs(l.a.x-r.x)<.4&&Math.abs(l.b.x-r.x)<.4||Math.abs(l.a.x-r.x-r.w)<.4&&Math.abs(l.b.x-r.x-r.w)<.4)&&min(l,'y')>=r.y-.4&&max(l,'y')<=r.y+r.h+.4)||((Math.abs(l.a.y-r.y)<.4&&Math.abs(l.b.y-r.y)<.4||Math.abs(l.a.y-r.y-r.h)<.4&&Math.abs(l.b.y-r.y-r.h)<.4)&&min(l,'x')>=r.x-.4&&max(l,'x')<=r.x+r.w+.4));
 const normalizeTail=l=>{if(Math.abs(l.a.x-l.b.x)>.85||Math.abs(l.a.y-l.b.y)<20)return l;const matches=allPorts.filter(p=>[l.a,l.b].some(q=>Math.abs(p.x-q.x)<.85&&Math.abs(p.y-q.y)<(terminalPorts.includes(p)?4:1.25)));if(matches.length===2){const ends=[l.a,l.b].map(q=>matches.filter(p=>Math.abs(p.x-q.x)<.85&&Math.abs(p.y-q.y)<(terminalPorts.includes(p)?4:1.25)));if(ends.some(a=>a.length!==1)||ends[0][0]===ends[1][0]||Math.abs(matches[0].x-matches[1].x)>.85)return l;const x=(matches[0].x+matches[1].x)/2;return {...l,a:{...l.a,x},b:{...l.b,x},axisNormalized:true};}if(matches.length!==1)return l;const port=matches[0];return {...l,a:{...l.a,x:port.x},b:{...l.b,x:port.x},axisNormalized:true};};
 // CAD exports can tilt a long horizontal/vertical vector by a fraction of a point.
 // Normalize only an existing near-axis stroke, within the same endpoint tolerance;
 // this does not fill missing segments or turn diagonal symbol blades into wires.
 const normalizeSkew=l=>{const dx=Math.abs(l.a.x-l.b.x),dy=Math.abs(l.a.y-l.b.y);if(dx>20&&dy>0&&dy<tol){const y=(l.a.y+l.b.y)/2;return {...l,a:{...l.a,y},b:{...l.b,y},axisNormalized:true};}if(dy>20&&dx>0&&dx<tol){const x=(l.a.x+l.b.x)/2;return {...l,a:{...l.a,x},b:{...l.b,x},axisNormalized:true};}return l;};
 let raw=(g.primitives||[]).map(normalizeSkew).map(normalizeTail).filter(l=>!l.dashed&&(Math.abs(l.a.x-l.b.x)<.4||Math.abs(l.a.y-l.b.y)<.4)&&(dist(l.a,l.b)>3||dist(l.a,l.b)>.5&&allPorts.some(p=>dist(p,l.a)<tol||dist(p,l.b)<tol))&&!(g.cableScreens||[]).some(b=>isCableScreenRail(l,b,.3))&&[l.a,l.b].every(p=>p.x>g.width*.055&&p.x<g.width*.95&&p.y>g.height*.09&&p.y<g.height*.87)&&!isBoundary(l));
 // Clip wires at device boundaries; symbols and enclosure lines can never conduct.
 const clip=(l,b)=>{const v=Math.abs(l.a.x-l.b.x)<.4,k=v?'y':'x',j=v?'x':'y';if(l.a[j]<=b[j]-.05||l.a[j]>=b[j]+b[v?'w':'h']+.05)return [l];const start=min(l,k),end=max(l,k),a=Math.max(start,b[k]),z=Math.min(end,b[k]+b[v?'h':'w']);if(z-a<.1)return [l];const out=[];if(a-start>.3)out.push({a:{...l.a,[k]:start},b:{...l.a,[k]:a}});if(end-z>.3)out.push({a:{...l.a,[k]:z},b:{...l.a,[k]:end}});return out;};
 for(const b of boxes)raw=raw.flatMap(l=>clip(l,b));
 // Cable runs are independent conductors; only fill their own collinear break gaps.
 const screenRoutes=devices.flatMap(d=>d.screenDrainLines||[]);const onRoute=(p,l)=>{const v=Math.abs(l.a.x-l.b.x)<.4;return Math.abs(p[v?'x':'y']-l.a[v?'x':'y'])<1.2&&p[v?'y':'x']>=min(l,v?'y':'x')-1&&p[v?'y':'x']<=max(l,v?'y':'x')+1;};raw=raw.filter(l=>!screenRoutes.some(s=>onRoute(l.a,s)&&onRoute(l.b,s)));for(const d of devices)if(d.screenDrain)for(const line of d.screenDrainLines||[d.screenDrain])raw.push({...line,screenDrain:true});
 for(const d of devices.filter(d=>['heater3','motor6','brushContactNC','microswitch'].includes(d.type)))for(const l of d.externalLeadLines||[])raw.push({...l,broken:true});
 for(const cable of cables)for(const c of cable.cores){
  const path=c.path||[c.a,c.b];
  if(c.directConnection)continue;
  for(let i=1;i<path.length;i++)if(dist(path[i-1],path[i])>.05)
   raw.push({a:path[i-1],b:path[i],cable:cable.tag,core:c.label,broken:true});
 }
 const cores=cables.flatMap(c=>c.cores);raw=raw.filter(l=>!cores.some(c=>{
  if(c.directConnection)return !l.broken&&isProximityCoreStroke(l,c);
  const x=c.axis??c.a.x;
  return Math.abs(l.a.x-x)<1.2&&Math.abs(l.b.x-x)<1.2&&min(l,'y')>=c.a.y-4&&max(l,'y')<=c.b.y+1&&!l.broken;
 }));
 const lines=[];for(const l of raw){if(lines.some(x=>dist(x.a,l.a)<.3&&dist(x.b,l.b)<.3||dist(x.a,l.b)<.3&&dist(x.b,l.a)<.3))continue;lines.push({...l,id:'wire-segment-'+lines.length});}
 const dots=[];for(const p of g.dots||[]){const old=dots.find(d=>dist(d,p)<2.5);if(old){old.points.push(p);old.x=old.points.reduce((s,q)=>s+q.x,0)/old.points.length;old.y=old.points.reduce((s,q)=>s+q.y,0)/old.points.length;}else dots.push({...p,points:[p]});}
 const ports=devices.flatMap(d=>d.ports.map(p=>({...p,deviceId:d.id,referenceOnly:d.referenceOnly}))),nodes=[],adj=new Map(),lineNodes=new Map();
 const node=p=>{p=dots.find(d=>dist(d,p)<2)||p;let i=nodes.findIndex(n=>dist(n,p)<tol);if(i<0){i=nodes.length;nodes.push({...p});}return i;},edge=(a,b,id)=>{if(a===b)return;if(!adj.has(a))adj.set(a,[]);if(!adj.has(b))adj.set(b,[]);if(!adj.get(a).some(e=>e.n===b))adj.get(a).push({n:b,id});if(!adj.get(b).some(e=>e.n===a))adj.get(b).push({n:a,id});};
 const on=(p,l)=>{const v=Math.abs(l.a.x-l.b.x)<.4;return Math.abs(p[v?'x':'y']-l.a[v?'x':'y'])<tol&&p[v?'y':'x']>=min(l,v?'y':'x')-tol&&p[v?'y':'x']<=max(l,v?'y':'x')+tol;};
 for(const l of lines){const points=[l.a,l.b,...ports.filter(p=>!p.referenceOnly&&on(p,l))];for(const s of lines)for(const p of [s.a,s.b])if(on(p,l))points.push(p);
  // Unmarked interior crossings remain separate; dot marked crossings join.
 for(const dot of dots)if(on(dot,l))points.push(dot);
 const ids=[...new Set(points.map(node))].sort((a,b)=>Math.abs(l.a.x-l.b.x)<.4?nodes[a].y-nodes[b].y:nodes[a].x-nodes[b].x);lineNodes.set(l.id,ids);for(let i=1;i<ids.length;i++)edge(ids[i-1],ids[i],l.id);}
 const attached=new Map();for(const p of ports.filter(p=>!p.referenceOnly)){const i=nodes.findIndex(n=>dist(n,p)<tol);if(i>=0){if(!attached.has(i))attached.set(i,[]);attached.get(i).push(p);}}
 const links=[],unresolved=[],used=new Set(),visited=new Set(),reachable=new Set(),queue=[...attached.keys()];while(queue.length){const i=queue.pop();if(reachable.has(i))continue;reachable.add(i);for(const e of adj.get(i)||[])queue.push(e.n);}
 // Emit one native wire between adjacent port/junction nodes, retaining every geometric branch and bend.
 const terminals=new Set([...attached.keys(),...adj.keys()].filter(i=>attached.has(i)||(adj.get(i)||[]).length>2));
 const pointsFor=(path)=>path.map(i=>({x:nodes[i].x,y:nodes[i].y}));
 for(const start of [...terminals].filter(i=>reachable.has(i)))for(const first of adj.get(start)||[]){const ek=(a,b)=>[Math.min(a,b),Math.max(a,b)].join('-');if(used.has(ek(start,first.n)))continue;const path=[start],ids=[];let prev=start,current=first.n,nextEdge=first;while(true){used.add(ek(prev,current));path.push(current);ids.push(nextEdge.id);if(terminals.has(current))break;const options=(adj.get(current)||[]).filter(e=>e.n!==prev);if(options.length!==1)break;prev=current;nextEdge=options[0];current=nextEdge.n;if(path.includes(current))break;}
 const end=path.at(-1),a=attached.get(start)?.[0],b=attached.get(end)?.[0];const from=a?{deviceId:a.deviceId,port:a.id}:{junction:'J'+start,...nodes[start]},to=b?{deviceId:b.deviceId,port:b.id}:{junction:'J'+end,...nodes[end]};if(!a&&!b&&path.length<2)continue;
 links.push({id:'connection-'+links.length,from,to,points:pointsFor(path),segmentIds:[...new Set(ids)],confirmed:false,evidence:ids.some(id=>lines.find(l=>l.id===id)?.screenDrain)?'screen_drain_route':ids.some(id=>lines.find(l=>l.id===id)?.broken)?'independent_cable_core':'continuous_vector_wire',review:true});path.forEach(i=>visited.add(i));}
 // Coverage includes open-ended wires, not only closed load circuits.
 for(const [i,edges]of adj)if(!visited.has(i)&&edges.length){const region=[];const todo=[i];visited.add(i);while(todo.length){const n=todo.pop();region.push(n);for(const e of adj.get(n)||[])if(!visited.has(e.n)){visited.add(e.n);todo.push(e.n);}}unresolved.push({kind:'unattached_geometry',points:pointsFor(region),reason:'没有匹配到器件端子，保留为待核对线段'});}
 const unconnectedPorts=ports.filter(p=>!p.referenceOnly&&!nodes.some(n=>dist(n,p)<tol)).map(p=>({deviceId:p.deviceId,port:p.id,x:p.x,y:p.y}));
 // Proven four-core routes have their own pins. Do not merge nearly touching
 // bends on different wires through the generic geometric node tolerance.
 const direct=cables.flatMap(c=>c.cores.filter(core=>core.directConnection).map(core=>({
  from:{deviceId:c.bankId,port:core.slot+'B'},to:{deviceId:core.target.deviceId,port:core.target.port},
  points:core.path,evidence:'independent_cable_core',confirmed:false,review:true,
 })));
 const endKey=e=>JSON.stringify([e.deviceId,e.port]);
 const directPins=new Set(direct.flatMap(w=>[endKey(w.from),endKey(w.to)]));
 const modeledPins=new Set(direct.map(w=>endKey(w.to)));
 const connected=links.filter(w=>![w.from,w.to].some(e=>modeledPins.has(endKey(e))));
 direct.forEach((wire,i)=>{wire.id='direct-core-'+i;});
 return {links:[...connected,...direct],lines,unresolved,
  unconnectedPorts:unconnectedPorts.filter(p=>!directPins.has(endKey(p)))};
}
