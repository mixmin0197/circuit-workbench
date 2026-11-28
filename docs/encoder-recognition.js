// Pin labels and independent drawn leads identify encoder interfaces. These
// boundaries do not synthesize pulses, speed, power, or internal common pins.
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]);
const inside=(b,r)=>b.x>=r.x-1&&b.x<=r.x+r.w+1&&b.y>=r.y-1&&b.y<=r.y+r.h+1;
export function recognizeEncoderInterfaces(g,blocks){
 const out=[],vs=(g.primitives||[]).filter(l=>Math.abs(l.a.x-l.b.x)<.3),rects=g.rectangles||[];
 for(const r of rects){const text=blocks.filter(b=>inside(b,r));
  const numbers=blocks.filter(b=>/^\d+$/.test(b.text)&&b.x>r.x&&b.x<r.x+r.w&&b.y>r.y-9&&b.y<r.y+r.h*.2).sort((a,b)=>a.x-b.x);
  const functions=text.filter(b=>['A-','NC','+N','-N','+Z','-Z','+B','-B','+A','GND','+24V'].includes(b.text));
  const caption=blocks.filter(b=>b.x>r.x&&b.x<r.x+r.w&&b.y>r.y+r.h&&b.y<r.y+r.h+40).sort((a,b)=>a.x-b.x).map(b=>b.text).join('');
  if(numbers.length===12&&numbers.every((b,i)=>b.text===String(i+1))&&functions.length===12&&functions.filter(b=>b.text==='NC').length===4&&/编码/.test(caption)){
   const ports=numbers.map(n=>{const axis=vs.filter(l=>Math.abs(l.a.x-n.x)<4&&Math.abs(hi(l,'y')-r.y)<.4&&lo(l,'y')>r.y-12).sort((a,b)=>Math.abs(a.a.x-n.x)-Math.abs(b.a.x-n.x))[0];if(!axis)return null;const fn=functions.filter(b=>Math.abs(b.x-axis.a.x)<4).sort((a,b)=>Math.abs(a.x-axis.a.x)-Math.abs(b.x-axis.a.x))[0];return fn?{id:n.text,label:n.text+' · '+fn.text,x:axis.a.x,y:lo(axis,'y'),function:fn.text}:null;});
   if(ports.some(p=>!p))continue;const name=caption.match(/编码器\d+/)?.[0]||'编码器',box={...r,y:Math.min(...ports.map(p=>p.y)),h:r.y+r.h-Math.min(...ports.map(p=>p.y))};
   out.push({type:'encoder12',tag:name+'（临时）',temporaryTag:true,displayName:'十二针编码器接口',box:r,drawingBox:box,maskBoxes:[box],ports,sourceCaption:caption,description:'原图十二针编码器接口；保留1～12针及A/N/B、GND、+24V、NC标记。针脚各自独立，不将NC接通，也不生成脉冲或模拟速度。原图未标独立器件位号，使用临时名称。'});continue;
  }
  const cms=blocks.find(b=>b.text==='CMS'&&b.x<r.x&&r.x-b.x<45&&b.y>r.y&&b.y<r.y+r.h),cmsLabels=text.filter(b=>['B+','GND','Z+'].includes(b.text)).sort((a,b)=>a.x-b.x);
  if(cms&&cmsLabels.map(b=>b.text).join('|')==='B+|GND|Z+|GND'){
   const ports=cmsLabels.map((b,i)=>{const candidates=vs.filter(l=>Math.min(Math.abs(l.a.x-b.x),Math.abs(l.a.x-b.x-b.w/2))<8&&Math.abs(hi(l,'y')-r.y)<1&&lo(l,'y')<r.y-4);if(candidates.length!==1)return null;return{id:['B','G1','Z','G2'][i],label:b.text+(b.text==='GND'?' · '+(i===1?'B通道':'Z通道'):''),x:candidates[0].a.x,y:r.y};});
   if(ports.some(p=>!p))continue;out.push({type:'cmsEncoder4',tag:'CMS编码器监测接口（临时）',temporaryTag:true,displayName:'CMS编码器监测接口',box:r,ports,sourceCaption:'CMS',description:'原图B+、GND、Z+、GND四根监测线；两个GND分别保留，不凭同名短接，不推断CMS内部测量和通信。'});continue;
  }
  const channel=text.find(b=>/^INC\d+$/.test(b.text));if(!channel)continue;
  const nums=text.filter(b=>/^\d+$/.test(b.text)&&b.y>r.y+r.h*.8).sort((a,b)=>a.x-b.x),module=blocks.find(b=>/^\d+A\d+$/.test(b.text)&&b.x<r.x&&r.x-b.x<40&&Math.abs(b.y-r.y)<8);
  if(nums.length!==9||!nums.every((b,i)=>b.text===String(i+1))||!module)continue;
  const ports=nums.map(b=>{const lead=vs.filter(l=>Math.abs(l.a.x-b.x-b.w/2)<4&&Math.abs(lo(l,'y')-r.y-r.h)<1&&hi(l,'y')>r.y+r.h+4);return lead.length===1?{id:b.text,label:b.text,x:lead[0].a.x,y:r.y+r.h}:null;});
  if(ports.some(p=>!p))continue;out.push({type:'encoderInput9',tag:module.text+'.'+channel.text,displayName:'九针增量编码器输入接口',box:r,ports,description:text.map(b=>b.text).join(' ')+'；保留九根独立接线，不推断PLC内部供电、脉冲或超速判断。'});
 }
 return out.map((d,i)=>({...d,id:'encoder-interface-'+i,geometryDetected:true,confirmed:false,review:true,evidence:[{feature:'encoder_channel_or_function_pin_labels_with_separate_leads',count:d.ports.length}]}));
}
