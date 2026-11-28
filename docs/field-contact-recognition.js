// Unnumbered, horizontal dry contacts inside external system enclosures.
// Require the blade, fixed stem, two return arms, separate incoming leads and
// a nearby feedback caption. Enclosure borders and cable crossbars are not contacts.
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]);
const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.65;
export function recognizeFieldContacts(g,blocks,known=[]){
 const lines=g.primitives||[],hs=lines.filter(l=>!l.dashed&&Math.abs(l.a.y-l.b.y)<.3),vs=lines.filter(l=>Math.abs(l.a.x-l.b.x)<.3),out=[];
 for(const blade of lines.filter(l=>!l.dashed&&hi(l,'x')-lo(l,'x')>6&&hi(l,'x')-lo(l,'x')<35&&hi(l,'y')-lo(l,'y')>2&&hi(l,'y')-lo(l,'y')<14)){
  const pivot=blade.a.x<blade.b.x?blade.a:blade.b,tip=pivot===blade.a?blade.b:blade.a;
  if(pivot.y<=tip.y)continue;
  const left=hs.find(l=>near({x:hi(l,'x'),y:l.a.y},pivot)&&hi(l,'x')-lo(l,'x')>4&&hi(l,'x')-lo(l,'x')<30);
  const right=hs.find(l=>Math.abs(l.a.y-pivot.y)<.4&&lo(l,'x')>pivot.x+3&&lo(l,'x')<tip.x-2&&hi(l,'x')>tip.x+3&&hi(l,'x')-lo(l,'x')<40);
  if(!left||!right)continue;
  const stem=vs.find(l=>!l.dashed&&Math.abs(l.a.x-lo(right,'x'))<.4&&Math.abs(hi(l,'y')-pivot.y)<.4&&Math.abs(lo(l,'y')-tip.y)<.5);
  const arm=x=>vs.find(l=>!l.dashed&&Math.abs(l.a.x-x)<.4&&Math.abs(hi(l,'y')-pivot.y)<.4&&Math.abs(lo(l,'y')-tip.y)<.5);
  if(!stem||!arm(lo(left,'x'))||!arm(hi(right,'x')))continue;
  const ports=[{id:'1',label:'接线端1（功能）',x:lo(left,'x'),y:tip.y},{id:'2',label:'接线端2（功能）',x:hi(right,'x'),y:tip.y}];
  if(ports[1].x-ports[0].x>100||!ports.every(p=>vs.some(l=>Math.abs(l.a.x-p.x)<.4&&hi(l,'y')<=p.y+.5&&hi(l,'y')>p.y-18&&lo(l,'y')<p.y-15)))continue;
  const captionBlocks=blocks.filter(b=>b.x>=ports[0].x-35&&b.x+b.w<=ports[1].x+35&&b.y>pivot.y+3&&b.y<pivot.y+55);
  if(!captionBlocks.some(b=>/反|馈|FEEDBACK|报警|火警|故障|消防/i.test(b.text)))continue;
  const box={x:ports[0].x-1,y:tip.y-1,w:ports[1].x-ports[0].x+2,h:pivot.y-tip.y+2};
  if([...known,...out].some(d=>d.blades?.some(b=>near(b.a,blade.a)&&near(b.b,blade.b))||d.ports?.some(p=>ports.some(q=>near(p,q)))))continue;
  const cable=blocks.filter(b=>/^\d+W\d+(?:\.\d+)?$/.test(b.text)&&b.x<ports[0].x+5&&ports[0].x-b.x<300&&(ports[0].x-b.x<70||hs.some(l=>Math.abs(l.a.y-b.y+3)<3&&lo(l,'x')<=ports[0].x&&hi(l,'x')>=ports[1].x))&&b.y<tip.y&&tip.y-b.y<180).sort((a,b)=>ports[0].x-a.x-(ports[0].x-b.x))[0];
  const rows=[];for(const b of captionBlocks.sort((a,b)=>a.y-b.y||a.x-b.x)){let row=rows.find(r=>Math.abs(r.y-b.y)<2);if(!row)rows.push(row={y:b.y,items:[]});row.items.push(b);}const caption=rows.map(r=>r.items.sort((a,b)=>a.x-b.x).map(b=>b.text).join('')).join('；');
  const functionName=caption.match(/(?:启动|一级报警|二级报警)反馈|感温热缆(?:故障|火警)反馈/)?.[0]||'现场反馈'+(out.length+1);
  out.push({id:'field-contact-'+out.length,type:'fieldContactNO',tag:(cable?.text||'现场')+'·'+functionName+'（临时）',temporaryTag:true,displayName:functionName+'·常开触点',box,maskBoxes:[box],ports,blades:[{...blade,thresholdContact:true,movingEnd:pivot===blade.a?'b':'a',closedPoint:{x:stem.a.x,y:lo(stem,'y')},openPoint:tip}],sourceCable:cable?.text,sourceCaption:caption,description:caption+'；按图示初始断开，可手动模拟反馈闭合/断开。不推断消防系统内部逻辑、报警方向或选配设备实际安装状态；原图未标独立位号和触点端子号，使用临时名称及功能端口。',geometryDetected:true,confirmed:false,review:true,evidence:[{feature:'horizontal_open_blade_fixed_stem_two_separate_leads_and_feedback_caption',count:5}]});
 }
 return out;
}
