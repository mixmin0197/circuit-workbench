// AC/DC supply: require the conversion diagonal, AC wave, DC symbol, actual
// L/N/PE leads, two positive and three negative outputs, and feedback terminals.
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const inside=(p,b)=>p.x>=b.x&&p.x<=b.x+b.w&&p.y>=b.y&&p.y<=b.y+b.h;
export function recognizePSUs(g,blocks,candidates=[]){
 const out=[],lines=(g.primitives||[]).filter(l=>!l.dashed),hs=lines.filter(l=>Math.abs(l.a.y-l.b.y)<.4),vs=lines.filter(l=>Math.abs(l.a.x-l.b.x)<.4);
 for(const r of g.rectangles||[]){
  if(r.w<35||r.w>100||r.h<r.w*.9||r.h>r.w*1.5)continue;
  const diagonal=lines.find(l=>dist(l.a,{x:r.x+r.w,y:r.y})<.6&&dist(l.b,{x:r.x,y:r.y+r.h})<.6||dist(l.b,{x:r.x+r.w,y:r.y})<.6&&dist(l.a,{x:r.x,y:r.y+r.h})<.6);if(!diagonal)continue;
  const waves=(g.paths||[]).filter(p=>p.filled&&p.commands.length>15&&p.w>r.w*.1&&p.w<r.w*.2&&p.h>r.h*.035&&p.h<r.h*.09&&p.x>r.x+r.w*.1&&p.x+p.w<r.x+r.w*.5&&p.y>r.y+r.h*.15&&p.y+p.h<r.y+r.h*.4);if(waves.length<2)continue;
  const dc=hs.find(l=>lo(l,'x')>r.x+r.w*.6&&hi(l,'x')<r.x+r.w&&hi(l,'x')-lo(l,'x')>r.w*.2&&hi(l,'x')-lo(l,'x')<r.w*.35&&l.a.y>r.y+r.h*.55&&l.a.y<r.y+r.h*.75),dash=dc&&hs.filter(l=>lo(l,'x')>lo(dc,'x')-1&&hi(l,'x')<hi(dc,'x')+1&&l.a.y>dc.a.y+1&&l.a.y<dc.a.y+5&&hi(l,'x')-lo(l,'x')<r.w*.08);if(!dc||dash.length!==3)continue;
  const feeds=['L','N','PE'].map(id=>{const label=blocks.find(b=>b.text===id&&b.x>r.x&&b.x<r.x+r.w&&Math.abs(b.y-r.y)<3),tail=label&&vs.find(l=>l.a.x>r.x&&l.a.x<r.x+r.w&&Math.abs(l.a.x-label.x)<5&&Math.abs(hi(l,'y')-r.y)<.5&&lo(l,'y')<r.y-4&&lo(l,'y')>r.y-12);return tail?{id,label:id,x:tail.a.x,y:lo(tail,'y')}:null;});if(feeds.some(p=>!p)||feeds.some((p,i)=>i&&p.x-feeds[i-1].x<5))continue;
  const tails=hs.filter(l=>Math.abs(lo(l,'x')-r.x-r.w)<.4&&hi(l,'x')-lo(l,'x')>4&&hi(l,'x')-lo(l,'x')<12&&l.a.y>r.y+2&&l.a.y<r.y+r.h-2).sort((a,b)=>a.a.y-b.a.y);if(tails.length!==5)continue;
  const pitch=(tails.at(-1).a.y-tails[0].a.y)/4;if(pitch<8||tails.some((l,i)=>Math.abs(l.a.y-tails[0].a.y-pitch*i)>.5))continue;
  if(!tails.every((l,i)=>blocks.some(b=>b.text===(i<2?'+':'-')&&Math.abs(b.x-r.x-r.w)<5&&Math.abs(b.y-l.a.y)<1.5)))continue;
  const outputs=tails.map((l,i)=>({id:['P','P2','M','M2','M3'][i],label:i<2?'+':'−',x:hi(l,'x'),y:l.a.y}));
  const feedback=['11','12','14'].map(id=>{const b=blocks.find(b=>b.text===id&&b.x>r.x+r.w*.2&&b.x<r.x+r.w*.8&&b.y>r.y+r.h&&b.y<r.y+r.h+8),tail=b&&vs.find(l=>Math.abs(l.a.x-b.x)<1&&Math.abs(hi(l,'y')-r.y-r.h-7.08)<.6&&lo(l,'y')<r.y+r.h-3);return tail?{id,label:id,x:tail.a.x,y:hi(tail,'y')}:null;});if(feedback.some(p=>!p))continue;
  const common=feedback[0],nc=feedback[1],no=feedback[2],blade=lines.find(l=>Math.abs(l.a.x-l.b.x)>2&&Math.abs(l.a.y-l.b.y)>5&&inside(l.a,r)&&inside(l.b,r)&&lo(l,'x')>common.x+3&&hi(l,'x')<nc.x&&hi(l,'y')>r.y+r.h-10&&hi(l,'y')<r.y+r.h-3);if(!blade||!vs.some(l=>Math.abs(l.a.x-no.x)<.4&&lo(l,'y')<r.y+r.h-3&&hi(l,'y')>r.y+r.h+3))continue;
  const model=blocks.filter(b=>/^[A-Z]+-1AC\/(\d+(?:\.\d+)?)DC\/(\d+(?:\.\d+)?)$/i.test(b.text)&&b.x<r.x&&r.x-(b.x+b.w)<12&&r.x-b.x<150&&b.y>r.y&&b.y<r.y+r.h*.5).sort((a,b)=>dist(a,r)-dist(b,r))[0],tag=candidates.filter(c=>/^\d+G\d+$/.test(c.code)&&c.x<r.x+5&&r.x-c.x<45&&Math.abs(c.y-r.y)<10).sort((a,b)=>dist(a,r)-dist(b,r))[0]?.code;if(!model||!tag)continue;
  const near=blocks.filter(b=>b.x<r.x&&r.x-(b.x+b.w)<12&&r.x-b.x<150&&b.y>model.y&&b.y<r.y+r.h),input=near.find(b=>/^\d+(?:\.\d+)?-\d+(?:\.\d+)?\s*V\s*AC$/i.test(b.text)),v=near.find(b=>/^\d+(?:\.\d+)?\s*V\s*DC$/i.test(b.text)),a=near.find(b=>/^\d+(?:\.\d+)?A$/i.test(b.text)),tol=near.find(b=>/^\d+(?:\.\d+)?\s*V\s*DC\s*±\s*\d+(?:\.\d+)?\s*%$/i.test(b.text));if(!input||!v||!a||!tol)continue;
  const modelValues=model.text.match(/1AC\/([\d.]+)DC\/([\d.]+)$/i),voltageV=Number(v.text.match(/[\d.]+/)[0]),currentA=Number(a.text.match(/[\d.]+/)[0]);if(voltageV!==Number(modelValues[1])||currentA!==Number(modelValues[2]))continue;
  const inputValues=input.text.match(/([\d.]+)-([\d.]+)/),ratings={model:model.text,inputMinV:Number(inputValues[1]),inputMaxV:Number(inputValues[2]),voltageV,outputKind:'DC',currentA,tolerancePercent:Number(tol.text.match(/±\s*([\d.]+)/)[1]),sourceText:[model.text,input.text,v.text,a.text,tol.text]},ports=[...feeds,...outputs,...feedback],drawingBox={x:r.x,y:Math.min(...ports.map(p=>p.y)),w:Math.max(...ports.map(p=>p.x))-r.x,h:Math.max(...ports.map(p=>p.y))-Math.min(...ports.map(p=>p.y))},movingEnd=blade.a.y>blade.b.y?'a':'b';
  out.push({id:'psu-'+out.length,type:'psuACDC5',tag,displayName:'单相AC/DC开关电源（2+/3−）',modelName:model.text,box:r,drawingBox,maskBoxes:[drawingBox],ports,ratings,blades:[{...blade,changeover:true,movingEnd,restPoint:blade[movingEnd],activePoint:{x:no.x,y:blade[movingEnd].y}}],description:model.text+'；输入'+ratings.inputMinV+'–'+ratings.inputMaxV+'VAC，输出'+voltageV+'VDC/'+currentA+'A，公差±'+ratings.tolerancePercent+'%。两路+同极贯通，三路−同极贯通，输入与输出隔离；PE是否与−连接仅按外部原图接线。11/12/14按输入供电模拟反馈，不计算稳压、功率和电流。',evidence:[{feature:'AC_wave_DC_bars_conversion_diagonal_LNPE_2plus_3minus_and_feedback',count:11}],geometryDetected:true,confirmed:false,review:true});
 }
 return out;
}
// Recover an unlabeled neutral inlet only when two independently recognized N
// terminals share the actual drawn bus, with an incoming triangle and printed reference.
export function psuNeutralInlet(g,blocks,devices){
 const ns=devices.filter(d=>d.type==='psuACDC5').map(d=>d.ports.find(p=>p.id==='N'));if(ns.length<2)return null;
 const lines=(g.primitives||[]).filter(l=>!l.dashed),vs=lines.filter(l=>Math.abs(l.a.x-l.b.x)<.4),hs=lines.filter(l=>Math.abs(l.a.y-l.b.y)<.4);
 for(const n of ns){const stem=vs.find(l=>Math.abs(l.a.x-n.x)<.4&&Math.abs(hi(l,'y')-n.y)<.6&&lo(l,'y')<n.y-30);if(!stem)continue;const y=lo(stem,'y'),row=hs.filter(l=>Math.abs(l.a.y-y)<.4);let left=n.x,right=n.x,changed=true;while(changed){changed=false;for(const l of row)if(lo(l,'x')<=right+.5&&hi(l,'x')>=left-.5){const a=Math.min(left,lo(l,'x')),b=Math.max(right,hi(l,'x'));if(a<left-.1||b>right+.1){left=a;right=b;changed=true;}}}
  if(ns.filter(p=>p.x>=left-.4&&p.x<=right+.4&&vs.some(l=>Math.abs(l.a.x-p.x)<.4&&Math.abs(hi(l,'y')-p.y)<.6&&Math.abs(lo(l,'y')-y)<.4)).length<2)continue;
  const arrow=(g.paths||[]).some(p=>p.filled&&p.commands.length===4&&p.w>3&&p.h>3&&p.w<15&&p.h<15&&Math.abs(p.x+p.w-left)<.5&&Math.abs(p.y+p.h/2-y)<1),ref=blocks.filter(b=>/^\/\d+(?:\.\d+)?-\d+$/.test(b.text)&&b.x<left&&left-b.x<40&&Math.abs(b.y-y)<7).sort((a,b)=>dist(a,{x:left,y})-dist(b,{x:left,y}))[0];
  if(arrow&&ref)return {x:left,y,label:'N（电源N端连续来线）',side:'in',reference:ref.text,derivedNeutral:true};
 }
 return null;
}
