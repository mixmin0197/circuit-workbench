import {circularContours} from './motor-connection-recognition.js?v=cross-page-repair-v1';
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const inside=(p,b,pad=0)=>p.x>=b.x-pad&&p.x<=b.x+b.w+pad&&p.y>=b.y-pad&&p.y<=b.y+b.h+pad;
const bounds=pts=>({x:Math.min(...pts.map(p=>p.x)),y:Math.min(...pts.map(p=>p.y)),w:Math.max(...pts.map(p=>p.x))-Math.min(...pts.map(p=>p.x)),h:Math.max(...pts.map(p=>p.y))-Math.min(...pts.map(p=>p.y))});
function metadata(blocks,candidates,box,kind,pattern,unit){
 const model=blocks.filter(b=>pattern.test(b.text)&&b.x<box.x+10&&box.x-b.x<150&&b.y>box.y-10&&b.y<box.y+box.h+15).sort((a,b)=>dist(a,box)-dist(b,box))[0];
 const tag=candidates.filter(c=>new RegExp('^\\d+'+kind+'\\d+$').test(c.code)&&c.x<box.x+10&&box.x-c.x<70&&Math.abs(c.y-box.y)<22).sort((a,b)=>dist(a,box)-dist(b,box))[0]?.code;
 if(!model||!tag)return null;
 const nearby=blocks.filter(b=>b.x<box.x+5&&box.x-b.x<150&&b.y>=model.y-2&&b.y<model.y+30),setting=nearby.filter(b=>/^SETTINGS:/i.test(b.text)&&b.text.includes(unit)).sort((a,b)=>dist(a,model)-dist(b,model))[0],range=nearby.filter(b=>/^RANGE:/i.test(b.text)&&b.text.includes(unit)).sort((a,b)=>dist(a,model)-dist(b,model))[0],setpoint=setting&&Number(setting.text.match(/SETTINGS:\s*(-?\d+(?:\.\d+)?)/i)?.[1]);
 if(!Number.isFinite(setpoint))return null;
 return {tag,modelName:model.text,setpoint,ratings:{model:model.text,setting:setpoint,unit:unit==='%'?'%RH':'°C',sourceText:[model.text,range?.text,setting.text].filter(Boolean)}};
}
export function recognizeClimateDevices(g,blocks,candidates=[]){
 const out=[],lines=(g.primitives||[]).filter(l=>!l.dashed),vs=lines.filter(l=>Math.abs(l.a.x-l.b.x)<.4),hs=lines.filter(l=>Math.abs(l.a.y-l.b.y)<.4),diags=lines.filter(l=>Math.abs(l.a.x-l.b.x)>2&&Math.abs(l.a.y-l.b.y)>7);
 const add=d=>out.push({id:'climate-'+out.length,geometryDetected:true,confirmed:false,review:true,...d});
 // Thermal sensor rectangle, mechanical link, two numbered tails and a moving blade.
 for(const r of g.rectangles||[]){
  if(r.w<7||r.w>20||r.h<8||r.h>22||!blocks.some(b=>b.text==='t°'&&inside(b,r)))continue;
  const top=vs.find(l=>l.a.x>r.x+r.w+5&&l.a.x<r.x+r.w+22&&Math.abs(hi(l,'y')-r.y)<.6&&lo(l,'y')<r.y-4),bottom=top&&vs.find(l=>Math.abs(l.a.x-top.a.x)<.4&&Math.abs(lo(l,'y')-r.y-r.h)<.6&&hi(l,'y')>r.y+r.h+4);if(!top||!bottom)continue;
  const ports=[{id:'1',label:'1',x:top.a.x,y:lo(top,'y')},{id:'2',label:'2',x:bottom.a.x,y:hi(bottom,'y')}];
  if(!ports.every(p=>blocks.some(b=>b.text===p.id&&Math.abs(b.x-p.x)<3&&Math.abs(b.y-p.y)<6)))continue;
  const blade=diags.find(l=>Math.abs(hi(l,'y')-r.y-r.h)<.7&&lo(l,'y')>r.y-3&&lo(l,'y')<r.y+1&&Math.abs((l.a.y>l.b.y?l.a:l.b).x-top.a.x)<.5);
  const links=hs.filter(l=>l.a.y>r.y+3&&l.a.y<r.y+r.h-3&&lo(l,'x')>=r.x+r.w-.5&&hi(l,'x')<top.a.x+3);if(!blade||links.length<2)continue;
  const box=bounds([{x:r.x,y:ports[0].y},{x:Math.max(hi(blade,'x'),top.a.x+4),y:ports[1].y}]),meta=metadata(blocks,candidates,box,'S',/K[T][OS]0?11/i,'℃');if(!meta)continue;const nc=/KTO/i.test(meta.modelName),movingEnd=blade.a.y<blade.b.y?'a':'b';if(nc?blade[movingEnd].x<top.a.x+1:blade[movingEnd].x>top.a.x-2)continue;
  add({...meta,type:nc?'thermostatNC':'thermostatNO',displayName:nc?'低温加热温控器（NC）':'高温通风温控器（NO）',box,maskBoxes:[box],ports,value:20,blades:[{...blade,thresholdContact:true,movingEnd,closedPoint:{x:top.a.x,y:hi(top,'y')},openPoint:{x:top.a.x-Math.max(4,r.h*.35),y:hi(top,'y')}}],description:meta.modelName+'；原图设定'+meta.setpoint+'℃，'+(nc?'低于设定值时1–2闭合':'达到设定值时1–2闭合')+'。仅演示阈值通断，不模拟回差、热惯性。',evidence:[{feature:'temperature_sensor_rectangle_mechanical_link_blade_numbered_tails_and_setting',count:2}]});
 }
 // MFR humidity changeover: L common, terminal 2 for heating on rising RH,
 // terminal 3 complementary. Detect its RH sensor and complete three-tail geometry.
 for(const rh of blocks.filter(b=>b.text==='RH')){
  const sensor=(g.paths||[]).find(p=>p.commands.length===5&&p.w>4&&p.w<12&&p.h>5&&p.h<15&&inside(rh,p));if(!sensor)continue;
  const top=vs.find(l=>l.a.x>sensor.x+sensor.w+3&&l.a.x<sensor.x+sensor.w+10&&lo(l,'y')<sensor.y-2&&hi(l,'y')>sensor.y-4&&hi(l,'y')<sensor.y+1&&hi(l,'y')-lo(l,'y')>4);if(!top)continue;
  const common={id:'L',label:'L',x:top.a.x,y:lo(top,'y')},two=vs.find(l=>Math.abs(l.a.x-top.a.x)<.4&&lo(l,'y')>sensor.y+sensor.h&&lo(l,'y')<sensor.y+sensor.h+6&&hi(l,'y')-lo(l,'y')>5),three=vs.find(l=>l.a.x>top.a.x+8&&l.a.x<top.a.x+20&&lo(l,'y')>sensor.y+sensor.h-1&&lo(l,'y')<sensor.y+sensor.h+5&&hi(l,'y')-lo(l,'y')>5);if(!two||!three)continue;
  const ports=[common,{id:'2',label:'2',x:two.a.x,y:hi(two,'y')},{id:'3',label:'3',x:three.a.x,y:hi(three,'y')}];if(!ports.every(p=>blocks.some(b=>b.text===p.id&&Math.abs(b.x-p.x)<3&&Math.abs(b.y-p.y)<5)))continue;
  const blade=diags.find(l=>Math.abs(lo(l,'y')-hi(top,'y'))<.5&&Math.abs((l.a.y<l.b.y?l.a:l.b).x-top.a.x)<.5&&hi(l,'y')>lo(two,'y')-1&&hi(l,'y')<lo(two,'y')+1),right=hs.find(l=>Math.abs(hi(l,'x')-three.a.x)<.5&&Math.abs(l.a.y-lo(three,'y'))<.5&&lo(l,'x')>top.a.x&&lo(l,'x')<three.a.x-5);if(!blade||!right)continue;
  const left=vs.find(l=>l.a.x<sensor.x&&l.a.x>sensor.x-6&&lo(l,'y')<sensor.y&&hi(l,'y')>sensor.y+sensor.h),enclosureBase=left&&hs.find(l=>Math.abs(lo(l,'x')-left.a.x)<.5&&Math.abs(l.a.y-hi(left,'y'))<.5&&hi(l,'x')>three.a.x+2),enclosureSide=enclosureBase&&vs.find(l=>Math.abs(l.a.x-hi(enclosureBase,'x'))<.5&&Math.abs(lo(l,'y')-lo(left,'y'))<.5&&Math.abs(hi(l,'y')-hi(left,'y'))<.5);if(!enclosureSide)continue;
  const frame={x:left.a.x,y:lo(left,'y'),w:enclosureSide.a.x-left.a.x,h:hi(left,'y')-lo(left,'y')},cap=hs.filter(l=>Math.abs(l.a.y-frame.y)<.4&&lo(l,'x')>=frame.x-.4&&hi(l,'x')<=frame.x+frame.w+.4);if(cap.reduce((s,l)=>s+hi(l,'x')-lo(l,'x'),0)<frame.w-.5)continue;
  const box=bounds([{x:frame.x,y:common.y},{x:frame.x+frame.w,y:Math.max(...ports.map(p=>p.y))}]),meta=metadata(blocks,candidates,frame,'S',/MFR\s*0?12/i,'%');if(!meta)continue;
  add({...meta,type:'hygrostat3',displayName:'湿度转换控制器（L/2/3）',box,maskBoxes:[box],ports,value:45,blades:[{...blade,changeover:true,movingEnd:blade.a.y>blade.b.y?'a':'b',restPoint:{x:lo(right,'x'),y:right.a.y},activePoint:{x:two.a.x,y:lo(two,'y')}}],description:meta.modelName+'；原图设定'+meta.setpoint+'%RH，达到设定值时L–2接通用于加热除湿，低于时L–3接通；未使用端子仍独立保留。不模拟回差与湿度变化。',evidence:[{feature:'RH_sensor_enclosure_three_numbered_tails_changeover_and_setting',count:3}]});
 }
 // Complete fan-heater enclosure: M circle, AC wave, vertical resistor grid,
 // L/N parallel internal branches and a separate case-to-PE lead.
 for(const c of circularContours(g)){
  if(c.r<9||!blocks.some(b=>b.text==='M'&&inside(b,c.box)))continue;
  const waves=(g.paths||[]).filter(p=>p.w>c.r*.3&&p.w<c.r*.6&&p.h>c.r*.1&&p.h<c.r*.35&&p.commands.length>12&&p.y>c.y&&inside({x:p.x,y:p.y},c.box)&&inside({x:p.x+p.w,y:p.y+p.h},c.box));if(!blocks.some(b=>b.text==='~'&&inside(b,c.box))&&waves.length<2)continue;
  const frame=(g.rectangles||[]).filter(r=>r.x<c.box.x-4&&r.x+r.w>c.box.x+c.box.w+4&&r.y<c.box.y-4&&r.y+r.h>c.box.y+c.box.h+4&&r.w<c.r*5&&r.h<c.r*5).sort((a,b)=>a.w*a.h-b.w*b.h)[0];if(!frame)continue;
  const grid=hs.filter(l=>lo(l,'x')>frame.x&&hi(l,'x')<c.box.x&&hi(l,'x')-lo(l,'x')>3&&hi(l,'x')-lo(l,'x')<10&&l.a.y>c.box.y&&l.a.y<c.box.y+c.box.h);if(grid.length<6)continue;
  const center=(lo(grid[0],'x')+hi(grid[0],'x'))/2,gridYs=grid.map(l=>l.a.y),gridSides=[lo(grid[0],'x'),hi(grid[0],'x')].every(x=>vs.some(l=>Math.abs(l.a.x-x)<.4&&lo(l,'y')<Math.min(...gridYs)+.2&&hi(l,'y')>Math.max(...gridYs)-.2));if(!gridSides)continue;
  const top=vs.find(l=>Math.abs(l.a.x-c.x)<.3&&lo(l,'y')<frame.y-2&&Math.abs(hi(l,'y')-c.box.y)<1),bottom=vs.find(l=>Math.abs(l.a.x-c.x)<.3&&Math.abs(lo(l,'y')-c.box.y-c.box.h)<.6&&Math.abs(hi(l,'y')-frame.y-frame.h)<.6),earth=vs.find(l=>l.a.x>frame.x+2&&l.a.x<c.box.x&&Math.abs(lo(l,'y')-frame.y-frame.h)<.6&&hi(l,'y')>frame.y+frame.h+8);if(!top||!bottom||!earth)continue;
  const joins=hs.filter(l=>Math.abs(lo(l,'x')-center)<.5&&Math.abs(hi(l,'x')-c.x)<.4&&l.a.y>frame.y&&l.a.y<frame.y+frame.h);if(joins.length<2||!joins.some(l=>l.a.y<Math.min(...gridYs))||!joins.some(l=>l.a.y>Math.max(...gridYs)))continue;
  const ports=[{id:'L',label:'L',x:top.a.x,y:frame.y},{id:'N',label:'N',x:bottom.a.x,y:frame.y+frame.h},{id:'PE',label:'PE',x:earth.a.x,y:frame.y+frame.h}];if(!ports.every(p=>blocks.some(b=>b.text===p.id&&Math.abs(b.x-p.x)<6&&Math.abs(b.y-p.y)<25)))continue;
  const tag=candidates.filter(t=>/^\d+E\d+$/.test(t.code)&&t.x<frame.x&&frame.x-t.x<60&&Math.abs(t.y-frame.y)<12).sort((a,b)=>dist(a,frame)-dist(b,frame))[0]?.code,model=blocks.filter(b=>/CS0(?:28|50)/i.test(b.text)&&b.x<frame.x&&frame.x-b.x<130&&b.y>frame.y-5&&b.y<frame.y+25).sort((a,b)=>dist(a,frame)-dist(b,frame))[0];if(!tag||!model)continue;
  const watts=model.text.replace(/^.*?CS\d+[.\s]+/i,'').match(/^(\d+(?:\.\d+)?)\s*W\b/i),ratings={model:model.text,sourceText:[model.text],...(watts?{powerW:Number(watts[1]),powerKW:Number(watts[1])/1000}:{})};
  add({type:'lnHeaterFan',tag,modelName:model.text,displayName:'L/N风扇加热器（带PE）',box:frame,maskBoxes:[frame],ports,ratings,description:model.text+'；圆形交流风扇与电阻栅格为一体器件，共用L/N供电，PE只连接外壳；得电显示加热/风扇运行，不计算温升和电流。',evidence:[{feature:'M_circle_AC_wave_resistor_grid_parallel_branches_enclosure_and_independent_PE',count:3}]});
 }
 return out;
}
