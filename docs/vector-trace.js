import {recognizeEncoderInterfaces} from './encoder-recognition.js?v=encoder-harness-v1';
import {recognizeModuleSupply,recognizeSafetyRelay} from './module-supply.js?v=public-generic-symbols-v2';
import {recognizeThreePhaseSPD,recognizeCartridgeFuses} from './threephase-spd-recognition.js?v=document-linkage-v2';
import {recognizeBrakingResistors,recognizeBrakingThermals} from './braking-resistor-recognition.js?v=document-linkage-v2';
import {recognizeDeltaRC} from './delta-rc-recognition.js?v=document-linkage-v2';
import {recognizeOverloadRelays} from './overload-recognition.js?v=document-linkage-v2';
import {recognizeSelectorSnubber} from './selector-snubber-recognition.js?v=document-linkage-v2';
import {recognizeMicroswitches,splitMicroswitchCables} from './microswitch-recognition.js?v=document-linkage-v2';
import {recognizeFusedDetection} from './fused-detection-recognition.js?v=cross-page-repair-v1';
import {recognizeSixTerminalMotors} from './six-terminal-motor-recognition.js?v=cross-page-repair-v1';
import {recognizeStandstillHeaters} from './standstill-heater-recognition.js?v=document-linkage-v2';
import {recognizeEmergency} from './emergency-recognition.js?v=document-linkage-v2';
import {recognizeCAN} from './can-recognition.js?v=document-linkage-v2';
import {recognizeOptical} from './optical-recognition.js?v=document-linkage-v2';
import {recognizeDataSurges} from './data-surge-recognition.js?v=document-linkage-v2';
import {recognizePSUs} from './psu-recognition.js?v=document-linkage-v2';
import {recognizeClimateDevices} from './climate-recognition.js?v=cross-page-repair-v1';
import {recognizeACSurge} from './ac-surge-recognition.js?v=document-linkage-v2';
import {recognizePowerInterfaces} from './power-interface-recognition.js?v=document-linkage-v2';
import {recognizeImmersionHeaters} from './heater-recognition.js?v=document-linkage-v2';
import {recognizeMaintenanceSymbols} from './maintenance-recognition.js?v=document-linkage-v2';
import {recognizeThermalBreakers} from './thermal-breaker-recognition.js?v=document-linkage-v2';
import {recognizeDCSurge} from './surge-recognition.js?v=cross-page-repair-v1';
import {recognizeSignalInterfaces} from './signal-interface-recognition.js?v=document-linkage-v2';
import {recognizeLNMotors} from './ln-motor-recognition.js?v=cross-page-repair-v1';
import {recognizeNumberedMotors} from './numbered-motor-recognition.js?v=cross-page-repair-v1';
import {recognizeThermalContacts} from './thermal-contact-recognition.js?v=thermal-contacts';
import {recognizeBrakeLoads} from './brake-load-recognition.js?v=document-linkage-v2';
import {identifierTokens,mergedIdentifierBlocks,auditDeviceLabels,unmatchedSymbolRegions} from './label-recognition.js?v=generic-release-v1';
import {recognizePageCircuit} from './page-circuit-recognition.js?v=public-generic-symbols-v2';
import {isCableScreenRail} from './signal-page-recognition.js?v=shielded-cable-v1';
import {recognizeMotorConnections} from './motor-connection-recognition.js?v=cross-page-repair-v1';
import {recognizeProtectionDevices} from './symbol-recognition.js';
// Conservative geometric trace candidates, never a confirmed electrical netlist.
const arr=a=>Array.isArray(a)||ArrayBuffer.isView(a)?Array.from(a):Object.values(a||{});
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
const point=(m,x,y)=>({x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]});
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const on=(p,s,t=.8)=>{const dx=s.b.x-s.a.x,dy=s.b.y-s.a.y,l=dx*dx+dy*dy;if(!l)return false;const u=((p.x-s.a.x)*dx+(p.y-s.a.y)*dy)/l;return u>=0&&u<=1&&dist(p,{x:s.a.x+u*dx,y:s.a.y+u*dy})<=t;};
export function extractGeometry(ops,OPS,viewport,width,height){
 let m=viewport.slice(),dash=[],stack=[],segments=[],shapes=[],dots=[],contours=[],primitives=[],paths=[],skipped=0;
 for(let i=0;i<ops.fnArray.length;i++){const f=ops.fnArray[i],a=ops.argsArray[i];
 if(f===OPS.save)stack.push({m:m.slice(),dash:dash.slice()});
 else if(f===OPS.restore){const s=stack.pop();if(s){m=s.m;dash=s.dash;}}
 else if(f===OPS.transform)m=mul(m,a);
 else if(f===OPS.setDash)dash=arr(a[0]);
 else if(f===OPS.paintFormXObjectBegin){stack.push({m:m.slice(),dash:dash.slice()});if(a[0])m=mul(m,a[0]);}
 else if(f===OPS.paintFormXObjectEnd){const s=stack.pop();if(s){m=s.m;dash=s.dash;}}
 else if(f===OPS.constructPath){
  // PDF.js bundled format: [paintOperation, packed Float32 paths, bounds].
  if(typeof a[0]!=='number'){skipped++;continue;}
  for(const raw of a[1]||[]){const p=arr(raw);let at=0,last=null,first=null,lines=[],points=[],curved=false,closed=false,commands=[];
   while(at<p.length){const cmd=p[at++];if(cmd===0){last=point(m,p[at++],p[at++]);first=last;points.push(last);commands.push(['M',last.x,last.y]);}
    else if(cmd===1){const q=point(m,p[at++],p[at++]);if(last)lines.push({a:last,b:q});last=q;points.push(q);commands.push(['L',q.x,q.y]);}
    else if(cmd===2){curved=true;const v=['C'];for(let k=0;k<3;k++){last=point(m,p[at++],p[at++]);points.push(last);v.push(last.x,last.y);}commands.push(v);}
    else if(cmd===3){curved=true;const v=['Q'];for(let k=0;k<2;k++){last=point(m,p[at++],p[at++]);points.push(last);v.push(last.x,last.y);}commands.push(v);}
    else if(cmd===4){commands.push(['Z']);closed=true;if(last&&first&&dist(last,first)>.01)lines.push({a:last,b:first});last=first;}
    else{skipped++;break;}
   }
   if(!points.length)continue;let xs=points.map(p=>p.x),ys=points.map(p=>p.y),box={x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)};
   const filled=[OPS.fill,OPS.eoFill,OPS.fillStroke,OPS.eoFillStroke].includes(a[0]);
   paths.push({...box,commands,filled,dashed:dash.some(x=>x>0)});
   if(points.length>=5)contours.push({...box,filled,points:points.map(p=>({...p})),closed,dashed:dash.some(x=>x>0)});
   if(!filled)for(const l of lines)if(dist(l.a,l.b)>.25)primitives.push({...l,dashed:dash.some(x=>x>0)});if(filled&&Math.min(box.w,box.h)<1.5&&(Math.max(box.w,box.h)>8||Math.max(box.w,box.h)>3&&Math.max(box.w,box.h)>Math.min(box.w,box.h)*4&&commands.every((v,i)=>i===0||v[0]==='Z'||v[0]==='L'&&commands[i-1][0]!=='Z'&&(Math.abs(v[1]-commands[i-1][1])<.05||Math.abs(v[2]-commands[i-1][2])<.05)))){const a=box.w<box.h?{x:box.x+box.w/2,y:box.y}:{x:box.x,y:box.y+box.h/2},b=box.w<box.h?{x:a.x,y:box.y+box.h}:{x:box.x+box.w,y:a.y};const stroke={a,b,dashed:dash.some(x=>x>0),fromFilledStroke:true};primitives.push(stroke);if(!stroke.dashed&&[a,b].every(p=>p.x>width*.045&&p.x<width*.97&&p.y>height*.065&&p.y<height*.86))segments.push({...stroke,id:'s'+segments.length});}
   if(filled&&box.w>0&&box.h>0&&box.w<=4&&box.h<=4)dots.push({x:box.x+box.w/2,y:box.y+box.h/2});
   if(closed||curved){if(box.w>2&&box.h>2)shapes.push({...box,curved,filled});continue;}
   if(filled||dash.some(x=>x>0))continue;
   for(const line of lines){if(dist(line.a,line.b)<8)continue;const inside=p=>p.x>width*.045&&p.x<width*.97&&p.y>height*.065&&p.y<height*.86;if(inside(line.a)&&inside(line.b))segments.push({...line,id:'s'+segments.length});}
  }
 }
 }
 const hs=segments.filter(s=>Math.abs(s.a.y-s.b.y)<.3),vs=segments.filter(s=>Math.abs(s.a.x-s.b.x)<.3),rectangles=[];
 for(let i=0;i<hs.length;i++)for(let j=i+1;j<hs.length;j++){const a=hs[i],b=hs[j],x=Math.min(a.a.x,a.b.x),right=Math.max(a.a.x,a.b.x),y=Math.min(a.a.y,b.a.y),bottom=Math.max(a.a.y,b.a.y);if(right-x<10||right-x>width*.95||bottom-y<6||bottom-y>height*.9||Math.abs(Math.min(b.a.x,b.b.x)-x)>.4||Math.abs(Math.max(b.a.x,b.b.x)-right)>.4)continue;const side=xx=>vs.some(v=>Math.abs(v.a.x-xx)<.4&&Math.abs(Math.min(v.a.y,v.b.y)-y)<.4&&Math.abs(Math.max(v.a.y,v.b.y)-bottom)<.4);if(side(x)&&side(right))rectangles.push({x,y,w:right-x,h:bottom-y,curved:false,filled:false,detected:'rectangle'});}
 shapes.push(...rectangles);const boundary=s=>rectangles.some(r=>[r.x,r.x+r.w].some(x=>Math.abs(s.a.x-x)<.4&&Math.abs(s.b.x-x)<.4&&Math.min(s.a.y,s.b.y)>=r.y-.4&&Math.max(s.a.y,s.b.y)<=r.y+r.h+.4)||[r.y,r.y+r.h].some(y=>Math.abs(s.a.y-y)<.4&&Math.abs(s.b.y-y)<.4&&Math.min(s.a.x,s.b.x)>=r.x-.4&&Math.max(s.a.x,s.b.x)<=r.x+r.w+.4));
 return {width,height,primitives,contours,paths,rectangles,segments:segments.filter(s=>!boundary(s)),shapes:shapes.filter(r=>r.w<width*.3&&r.h<height*.35),dots,skipped,removedBoundaries:segments.filter(boundary).length};
}
export function analyzeGeometry(g,textItems,viewport,options={}){
 const blocks=textItems.filter(t=>t.str?.trim()).map(t=>{const p=point(viewport,t.transform[4],t.transform[5]),a=point(viewport,t.transform[4]+t.transform[0],t.transform[5]+t.transform[1]),n=point(viewport,t.transform[4]+t.transform[2],t.transform[5]+t.transform[3]),len=Math.hypot(a.x-p.x,a.y-p.y)||1;return {text:t.str,direction:{x:(a.x-p.x)/len,y:(a.y-p.y)/len},x:p.x,y:p.y,w:t.width,h:Math.hypot(t.transform[2],t.transform[3]),center:{x:p.x+(a.x-p.x)*t.width/len/2+(n.x-p.x)/2,y:p.y+(a.y-p.y)*t.width/len/2+(n.y-p.y)/2}};});
 const candidates=[];for(const b of [...blocks,...mergedIdentifierBlocks(blocks)]){const matches=identifierTokens(b.text);for(const token of matches){const code=token.code;if(token.role==='terminal'||b.y<g.height*.08||b.y>g.height*.86)continue;if(/^(?:L[123]|M\d+)$/.test(code)&&blocks.some(t=>/^\/\d+(?:\.\d+)?-\d+$/.test(t.text)&&Math.abs(t.x-b.x)<50&&Math.abs(t.y-b.y)<15))continue;const nearby=blocks.filter(t=>Math.abs(t.x-b.x)<100&&Math.abs(t.y-b.y)<65).map(t=>t.text).join(' ');let kind='位号候选，类型待确认';if(/^DI/.test(code))kind='PLC输入通道';else if(/^DO/.test(code))kind='PLC输出通道';else if(/Q/.test(code))kind='保护开关候选';else if(/K/.test(code))kind=/A1|A2/.test(nearby)?'线圈候选':'触点或交叉引用候选';else if(/X/.test(code))kind='端子排候选';
 const nearShapes=g.shapes.filter(s=>s.x<b.x+100&&s.x+s.w>b.x-60&&s.y<b.y+90&&s.y+s.h>b.y-40);
 if(/^\d+X\d+$/.test(code)&&/\d+[X×]\d+(?:[.,]\d+)?/.test(b.text)&&!b.text.trim().match(/^\d+X\d+$/))continue;
 candidates.push({code,kind,x:b.x+(b.w||0)*token.at/Math.max(1,b.text.length),y:b.y,shapeEvidence:nearShapes.length,originalText:b.text,textEvidence:b.source==='joined_text'?'joined_text':'exact_text',confirmed:false});}}
 const refs=blocks.filter(b=>/^\/?\d{1,3}(?:\.\d+)?[/-]\d/.test(b.text)).map(b=>({...b,confirmed:false}));
 const optical=recognizeOptical(g,blocks);const secondary=recognizeMotorConnections(g,blocks,candidates,options);const devices=[...recognizeEncoderInterfaces(g,blocks),...recognizeSafetyRelay(g,blocks),...recognizeModuleSupply(g,blocks),...recognizeEmergency(g,blocks,candidates),...recognizeCAN(g,blocks,candidates),...optical.devices,...recognizeProtectionDevices(g,blocks,candidates),...secondary.motors,...secondary.terminals,...secondary.cableEnds,...recognizeBrakeLoads(g,blocks),...recognizeBrakingResistors(g,blocks,candidates),...recognizeBrakingThermals(g,blocks,candidates),...recognizeThermalContacts(g,blocks),...recognizeOverloadRelays(g,blocks,candidates),...recognizeNumberedMotors(g,blocks,candidates),...recognizeLNMotors(g,blocks,candidates),...recognizeThermalBreakers(g,blocks,candidates),...recognizeMaintenanceSymbols(g,blocks,candidates),...recognizeImmersionHeaters(g,blocks,candidates),...recognizeStandstillHeaters(g,blocks),...recognizeSixTerminalMotors(g,blocks,candidates),...recognizeFusedDetection(g,blocks,candidates),...recognizeSelectorSnubber(g,blocks,candidates),...recognizeDeltaRC(g,blocks,candidates),...recognizeMicroswitches(g,blocks,candidates,secondary.terminals),...recognizePowerInterfaces(g,blocks,candidates),...recognizeACSurge(g,blocks,candidates),...recognizeThreePhaseSPD(g,blocks,candidates),...recognizeCartridgeFuses(g,blocks,candidates),...recognizeClimateDevices(g,blocks,candidates),...recognizePSUs(g,blocks,candidates),...recognizeDataSurges(g,blocks,candidates)];
 devices.push(...recognizeSignalInterfaces(g,blocks,candidates,devices),...recognizeDCSurge(g,blocks,candidates,options));
 secondary.cables=splitMicroswitchCables(secondary.cables,devices);
 const pageResult=recognizePageCircuit(g,blocks,candidates,devices,secondary.cables,{...options,opticalRoutes:optical.routes}),recognizedDevices=pageResult?.devices||devices,pageCircuit=pageResult?.partial?null:pageResult,partialCircuit=pageResult?.partial?pageResult:null,labelAudit=auditDeviceLabels(recognizedDevices,blocks,candidates);
 for(let i=0;i<recognizedDevices.length;i++)if(recognizedDevices[i].tagInference){const temporary=recognizedDevices[i].tagInference.tagIsTemporary;labelAudit[i].status=temporary?'temporary':'inferred';if(temporary)labelAudit[i].tag=recognizedDevices[i].tag;labelAudit[i].reason=temporary?'端子图形及电缆归属已检出；原图未标独立位号，使用临时组名，不与其他同号端子合并。':'由同排连续端子号和共用电缆轮廓推定位号，仍需核对。';}
 const cableScreens=pageResult?.cableScreens||[],runs=secondary.cables.flatMap(c=>c.cores.map(core=>({...core,id:'cable-run-'+c.id+'-'+core.slot,cableId:c.id})));
 const inRun=(s,c)=>{const x=c.axis??c.a.x;return Math.abs(s.a.x-x)<1.2&&Math.abs(s.b.x-x)<1.2&&Math.min(s.a.y,s.b.y)>=c.a.y-4&&Math.max(s.a.y,s.b.y)<=c.b.y+1;};
 const screenLine=s=>cableScreens.some(b=>isCableScreenRail(s,b,.4));
 const shieldRuns=recognizedDevices.flatMap(d=>(d.screenDrainLines||[]).map((l,i)=>({...l,id:'screen-route-'+d.id+'-'+i}))),onShield=(p,l)=>{const v=Math.abs(l.a.x-l.b.x)<.4,k=v?'y':'x',j=v?'x':'y';return Math.abs(p[j]-l.a[j])<1.2&&p[k]>=Math.min(l.a[k],l.b[k])-1&&p[k]<=Math.max(l.a[k],l.b[k])+1;};
 const coreSegments=runs.flatMap(c=>{
  const route=c.path||[c.a,c.b];
  return route.slice(1).map((b,i)=>({id:i?c.id+'-'+i:c.id,a:route[i],b,cableCore:true,cableId:c.cableId,slot:c.slot})).filter(s=>dist(s.a,s.b)>.05);
 });
 const traceSegments=[...g.segments.filter(s=>!screenLine(s)&&!runs.some(c=>inRun(s,c))&&!shieldRuns.some(l=>onShield(s.a,l)&&onShield(s.b,l))),...shieldRuns,...coreSegments];
 const segments=traceSegments.map(s=>({...s})),parent=segments.map((_,i)=>i),joins=[],crossings=[];
 const find=i=>parent[i]===i?i:parent[i]=find(parent[i]);const unite=(a,b)=>parent[find(a)]=find(b);
 for(let i=0;i<segments.length;i++)for(let j=i+1;j<segments.length;j++){const a=segments[i],b=segments[j];let endpoints=[a.a,a.b].filter(p=>on(p,b)).concat([b.a,b.b].filter(p=>on(p,a)));
  if(endpoints.length){const p=endpoints[0],tip=[a.a,a.b].some(x=>dist(x,p)<.8)&&[b.a,b.b].some(x=>dist(x,p)<.8),dot=g.dots.some(d=>dist(d,p)<2);unite(i,j);if(!tip)joins.push({x:p.x,y:p.y,reason:dot?'连接点候选':'T形接入，待核对',review:!dot});}
  else{const ax=a.b.x-a.a.x,ay=a.b.y-a.a.y,bx=b.b.x-b.a.x,by=b.b.y-b.a.y,den=ax*by-ay*bx;if(Math.abs(den)<1e-6)continue;const dx=b.a.x-a.a.x,dy=b.a.y-a.a.y,t=(dx*by-dy*bx)/den,u=(dx*ay-dy*ax)/den;if(t>0&&t<1&&u>0&&u<1){const p={x:a.a.x+t*ax,y:a.a.y+t*ay},dot=g.dots.some(d=>dist(d,p)<2);if(dot){unite(i,j);joins.push({...p,reason:'交叉处连接点候选',review:true});}else crossings.push({...p,reason:'无连接点交叉：保持分离'});}}
 }
 const groups=new Map();segments.forEach((s,i)=>{const k=find(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(s.id);});
 const nets=[...groups.values()].map((ids,i)=>({id:'N'+(i+1),segments:ids,confirmed:false}));
 return {...g,cableScreens,segments,nets,joins,crossings,candidates,refs,blocks,devices:recognizedDevices,labelAudit,unmatchedSymbols:unmatchedSymbolRegions(g,recognizedDevices),cables:secondary.cables,pageCircuit,partialCircuit,warnings:['所有追线分组均为几何候选，尚未确认电气连接。',pageCircuit?'导线不跨触点间隙；各电缆芯独立连接，PE及备用端子空端保留。':'不跨越触点间隙、端子圆圈、电缆虚线；未识别的符号可能导致分段或误连。',pageCircuit?'已生成本页端子连接草稿；跨页和PLC内部供电仍为外部边界。':'当前符号模板尚未覆盖整页，完整端子连接仍需核对。',...(g.skipped?['存在不支持的路径指令，已跳过。']:[])]};
}
export async function tracePage(page,OPS,options={}){const v=page.getViewport({scale:1}),ops=await page.getOperatorList(),text=await page.getTextContent();return analyzeGeometry(extractGeometry(ops,OPS,v.transform,v.width,v.height),text.items,v.transform,options);}
