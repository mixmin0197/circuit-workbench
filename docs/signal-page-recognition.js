// Signal pages: rectangle, channel/pin labels and physical lead evidence, independent of page numbers.
const inBox=(p,r,pad=0)=>p.x>=r.x-pad&&p.x<=r.x+r.w+pad&&p.y>=r.y-pad&&p.y<=r.y+r.h+pad;
export function signalPageSymbols(g,blocks,knownDevices=[],{legacyDeviceCoverage=false}={}){const out=[],vs=(g.primitives||[]).filter(l=>Math.abs(l.a.x-l.b.x)<.4&&!l.dashed),hs=(g.primitives||[]).filter(l=>Math.abs(l.a.y-l.b.y)<.4&&!l.dashed),rects=(g.shapes||[]).filter(r=>r.detected==='rectangle');const add=d=>out.push({...d,id:'signal-'+out.length,parts:[],geometryDetected:true,review:true,confirmed:false,evidence:[{feature:'rectangle_labels_and_physical_leads',count:d.ports.length}]});
 for(const r of rects){if(knownDevices.some(d=>(d.medium==='optical'||d.type==='spdACThree')&&Math.abs(d.box.x-r.x)<1&&Math.abs(d.box.y-r.y)<1))continue;const inside=blocks.filter(b=>inBox(b,r,1)),channel=inside.find(b=>/^CH\d+$/.test(b.text));if(channel){const nums=inside.filter(b=>/^\d+$/.test(b.text)&&b.y>r.y+r.h*.8).sort((a,b)=>a.x-b.x);if(nums.length!==5)continue;
 const bottom=r.y+r.h;
 const straight=vs.filter(l=>l.a.x>r.x&&l.a.x<r.x+r.w&&Math.abs(Math.min(l.a.y,l.b.y)-bottom)<2&&Math.max(l.a.y,l.b.y)>bottom+5);
 let leadXs=straight.map(l=>l.a.x);
 if(straight.length<3&&!legacyDeviceCoverage&&nums.every((n,i)=>Number(n.text)===Number(nums[0].text)+i)){
  // Slightly tilted CAD leads still meet the same printed pin row.
  leadXs=(g.primitives||[]).filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)<.85)
   .map(l=>l.a.y<l.b.y?[l.a,l.b]:[l.b,l.a])
   .filter(([a,b])=>a.x>r.x&&a.x<r.x+r.w&&Math.abs(a.y-bottom)<1.25&&b.y>bottom+5)
   .map(([a])=>a.x);
 }
 if(leadXs.length<3&&!legacyDeviceCoverage){
  const input=sparseFivePinChannel(g,r,inside,nums,blocks,channel);
  if(input)add(input);
  continue;
 }
 if(leadXs.length<3)continue;
 const axes=[...new Set(leadXs)].sort((a,b)=>a-b);const anchors=nums.map((n,i)=>{const near=axes.filter(x=>Math.abs(x-(n.x+n.w/2))<5).sort((a,b)=>Math.abs(a-(n.x+n.w/2))-Math.abs(b-(n.x+n.w/2)));return near.length===1?{i,x:near[0]}:null;}).filter(Boolean);if(anchors.length<2||new Set(anchors.map(a=>a.x)).size!==anchors.length)continue;const pitches=[];for(let i=0;i<anchors.length;i++)for(let j=i+1;j<anchors.length;j++)pitches.push((anchors[j].x-anchors[i].x)/(anchors[j].i-anchors[i].i));pitches.sort((a,b)=>a-b);const pitch=pitches[Math.floor(pitches.length/2)],origin=anchors.reduce((sum,a)=>sum+a.x-a.i*pitch,0)/anchors.length;if(pitch<5||pitch>30||anchors.some(a=>Math.abs(a.x-(origin+a.i*pitch))>1.5))continue;const module=blocks.filter(b=>/^\d+A\d+$/.test(b.text)&&Math.abs(b.y-r.y)<5&&b.x<r.x&&b.x>r.x-35).sort((a,b)=>b.x-a.x)[0]?.text;
 const ports=nums.map((n,i)=>{const expected=origin+pitch*i,axis=anchors.find(a=>a.i===i)?.x;return {id:String(i+1),label:n.text,x:axis??expected,y:r.y+r.h,review:axis===undefined,evidence:axis===undefined?'pin_number_and_pitch_no_external_lead':'pin_number_and_external_lead'};});add({type:'signalChannel5',tag:[module,channel.text].filter(Boolean).join('.'),channel:channel.text,module,box:r,ports,description:inside.map(b=>b.text).join(' ')+'；通道内部保持隔离，不推断模拟量或复合通道内部功能'});continue;}
 if(inside.some(b=>/^(DI|DO)\d+$/.test(b.text))||inside.some(b=>b.text==='24VDC')&&inside.some(b=>b.text==='OUTPUT')||r.w<40||r.h<20||r.h>65)continue;const tails=vs.filter(l=>l.a.x>r.x&&l.a.x<r.x+r.w&&Math.abs(Math.max(l.a.y,l.b.y)-r.y)<1&&Math.min(l.a.y,l.b.y)<r.y-2);if(!tails.length||tails.length>3)continue;const text=inside.map(b=>b.text).join(' ');if(!text)continue;const pressure=inside.find(b=>/^P\d+$/.test(b.text));add({type:tails.length===3?'fieldSignal3':'fieldSignal2',tag:pressure?pressure.text:'现场反馈'+(out.filter(d=>d.type==='fieldSignal2').length+1)+'（临时）',temporaryTag:!pressure,box:r,ports:tails.sort((a,b)=>a.a.x-b.a.x).map((l,i)=>({id:String(i+1),label:'接线'+(i+1),x:l.a.x,y:r.y})),hiddenPorts:tails.length===1?['2']:[],description:text+'；原图矩形反馈边界，内部触点/测量方式未画出，不自动导通。'});
 }
 const powerLabels=blocks.filter(b=>/^[A-Z][A-Z0-9]*-(?:24V|0V)$/.test(b.text));const boundaries=powerLabels.map(b=>{const line=hs.find(l=>Math.abs(l.a.y-b.y-3)<2&&Math.min(l.a.x,l.b.x)<=b.x+2&&Math.max(l.a.x,l.b.x)>b.x+10&&Math.abs(l.a.x-l.b.x)>25);return line?{label:b.text,side:'in',x:Math.min(line.a.x,line.b.x),y:line.a.y}:null;}).filter(Boolean);
 for(const plus of boundaries.filter(b=>b.label.endsWith('-24V'))){const minus=boundaries.find(b=>b.label===plus.label.replace('-24V','-0V'));if(!minus||out.some(d=>d.tag===plus.label+' / '+minus.label))continue;add({type:'dc',tag:plus.label+' / '+minus.label,boundary:true,state:true,box:{x:Math.min(plus.x,minus.x)-8,y:Math.min(plus.y,minus.y)-6,w:Math.abs(plus.x-minus.x)+16,h:Math.abs(plus.y-minus.y)+12},ports:[{...plus,id:'P'},{...minus,id:'N'}],description:'图示跨页供电，仿真使用理想电源；不是本页实体电源'});}
 for(const ref of blocks.filter(b=>/^\/\d+(?:\.\d+)?-\d+$/.test(b.text)&&b.y>g.height*.2&&b.y<g.height*.5)){const tails=vs.filter(l=>Math.abs(l.a.x-ref.x)<8&&Math.abs(Math.max(l.a.y,l.b.y)-ref.y)<35&&Math.abs(l.a.y-l.b.y)>20).sort((a,b)=>Math.abs(Math.max(a.a.y,a.b.y)-ref.y)-Math.abs(Math.max(b.a.y,b.b.y)-ref.y));const t=tails[0];if(t)add({type:'pageBoundary',tag:ref.text,boundary:true,box:{x:t.a.x-5,y:Math.max(t.a.y,t.b.y)-5,w:10,h:10},ports:[{id:'1',label:ref.text,x:t.a.x,y:Math.max(t.a.y,t.b.y)}],description:'带跨页坐标的信号延续；不推断另一页连接'});}
 for(const band of screenCableRows(g,blocks)){const mid=(band.top+band.bottom)/2,drains=vs.filter(l=>l.a.x>band.right&&l.a.x<band.right+8&&Math.abs(Math.max(l.a.y,l.b.y)-mid)<2);for(const l of drains){const x=l.a.x,parts=vs.filter(s=>Math.abs(s.a.x-x)<.4&&Math.min(s.a.y,s.b.y)>mid-80&&Math.max(s.a.y,s.b.y)<=mid+1);if(parts.length<3||out.some(d=>d.screenDrain&&Math.abs(d.screenDrain.a.x-x)<.4))continue;const from=Math.min(...parts.flatMap(s=>[s.a.y,s.b.y])),to=Math.max(...parts.flatMap(s=>[s.a.y,s.b.y]));const pe=knownDevices.flatMap(d=>d.nodes||[]).filter(n=>n.label==='PE'&&n.x<x&&x-n.x<n.r*14&&from-n.y>n.r&&from-n.y<n.r*4).sort((a,b)=>x-a.x-(x-b.x))[0];let screenDrainLines=null;
 if(pe){const row=hs.filter(h=>Math.abs(h.a.y-from)<.4&&Math.min(h.a.x,h.b.x)>=pe.x-1&&Math.max(h.a.x,h.b.x)<=x+.4).sort((a,b)=>Math.min(a.a.x,a.b.x)-Math.min(b.a.x,b.b.x));const reach=row.length>=2&&Math.abs(Math.min(row[0].a.x,row[0].b.x)-pe.x)<1.2&&Math.abs(Math.max(row.at(-1).a.x,row.at(-1).b.x)-x)<.6&&row.slice(1).every((h,i)=>Math.min(h.a.x,h.b.x)-Math.max(row[i].a.x,row[i].b.x)<pe.r*3);if(reach)screenDrainLines=[{a:{x:pe.x,y:pe.y+pe.r},b:{x:pe.x,y:from}},{a:{x:pe.x,y:from},b:{x,y:from}},{a:{x,y:from},b:{x,y:to}}];}
 add({type:'pageBoundary',tag:'电缆屏蔽层',displayName:'电缆屏蔽层引出端',screenDrainLines,boundary:true,box:{x:x-5,y:to-5,w:10,h:10},ports:[{id:'1',label:'屏蔽层',x,y:to}],screenDrain:{a:{x,y:from},b:{x,y:to}},description:'屏蔽层引出线；与各芯线隔离，不自动接到0V或N'});}}

 return out;}

// These DI channel boxes show a dot for each unused terminal. A closed
// rectangle or a bare list of numbers is insufficient evidence by itself.
function sparseFivePinChannel(g,box,text,numbers,blocks,channel){
 const bottom=box.y+box.h;
 if(!['IA_X','UP_X','UI_X','UN_X','GND'].every(label=>text.some(b=>b.text===label)))return null;
 if(!numbers.every((n,i)=>Number(n.text)===Number(numbers[0].text)+i))return null;
 const centers=numbers.map(n=>n.x+n.w/2),pitch=(centers.at(-1)-centers[0])/4;
 if(pitch<6||pitch>25||centers.some((x,i)=>Math.abs(x-centers[0]-pitch*i)>2))return null;
 const modules=blocks.filter(b=>/^\d+A\d+$/.test(b.text)&&Math.abs(b.y-box.y)<5&&b.x<box.x&&box.x-b.x<35);
 if(modules.length!==1)return null;
 const wires=(g.primitives||[]).filter(l=>!l.dashed&&Math.abs(l.a.x-l.b.x)<.85&&Math.max(l.a.y,l.b.y)>bottom+5)
  .flatMap(l=>[l.a,l.b].filter(p=>Math.abs(p.y-bottom)<1.25&&p.x>box.x&&p.x<box.x+box.w));
 const ports=centers.map((x,i)=>{
  const lead=wires.filter(p=>Math.abs(p.x-x)<4);
  if(lead.length===1)return {id:String(i+1),label:numbers[i].text,x:lead[0].x,y:bottom,evidence:'pin_number_and_external_lead'};
  const dots=(g.dots||[]).filter(p=>Math.abs(p.y-bottom)<1.25&&Math.abs(p.x-x)<2.2);
  if(lead.length||dots.length<4)return null;
  return {id:String(i+1),label:numbers[i].text,x:dots.reduce((sum,p)=>sum+p.x,0)/dots.length,y:bottom,review:true,evidence:'printed_terminal_dot_without_external_lead'};
 });
 if(ports.some(p=>!p)||!ports.some(p=>!p.review)||wires.length!==ports.filter(p=>!p.review).length)return null;
 const module=modules[0].text;
 return {type:'signalChannel5',tag:module+'.'+channel.text,channel:channel.text,module,box,ports,
  description:text.map(b=>b.text).join(' ')+'；按原图保留外接端和空端。'};
}

export function screenCableRows(g,blocks){const rows=new Map();for(const l of g.primitives||[]){const len=Math.abs(l.a.x-l.b.x);if(Math.abs(l.a.y-l.b.y)>.2||len<4||len>30)continue;const y=Math.round(l.a.y*10)/10;if(!rows.has(y))rows.set(y,[]);rows.get(y).push(l);}const bands=[...rows].filter(([y,ls])=>ls.length>=8&&Math.max(...ls.map(l=>Math.max(l.a.x,l.b.x)))-Math.min(...ls.map(l=>Math.min(l.a.x,l.b.x)))>100);const out=[];for(const [y,ls]of bands){const pair=bands.find(([z])=>z>y+3&&z<y+13);if(!pair||!blocks.some(b=>/\d+W\d+/.test(b.text)&&Math.abs(b.y-y)<25))continue;out.push({top:y,bottom:pair[0],left:Math.min(...ls.map(l=>Math.min(l.a.x,l.b.x))),right:Math.max(...ls.map(l=>Math.max(l.a.x,l.b.x))),kind:'screened_cable_outline_not_core_connection'});}return out;}

// Compact shield symbols use mirrored semicircles, paired horizontal strokes
// and printed core numbers. Match the exact strokes before excluding them.
export function compactCableScreens(g,blocks,{legacyShieldOutlineGeometry=false}={}){
 const lines=(g.primitives||[]).filter(line=>!line.dashed&&Math.abs(line.a.y-line.b.y)<.25);
 const arcs=(g.contours||[]).filter(arc=>arc.points.length>=7&&arc.h>=4&&arc.h<=13&&
  arc.w>=arc.h*.34&&arc.w<=arc.h*.66&&Math.abs(arc.points[0].x-arc.points.at(-1).x)<.4);
 const spans=(y,left,right)=>lines.filter(line=>Math.abs(line.a.y-y)<.35&&
  Math.min(line.a.x,line.b.x)>left-.4&&Math.max(line.a.x,line.b.x)<right+.4)
  .map(line=>({y,left:Math.min(line.a.x,line.b.x),right:Math.max(line.a.x,line.b.x)}))
  .filter(span=>span.right-span.left>=3);
 const out=[];
 for(const cap of arcs){
  const left=cap.x+cap.w,mid=cap.y+cap.h/2;
  if(Math.abs(cap.points[0].x-left)>.4)continue;
  const lead=lines.find(line=>Math.abs(line.a.y-mid)<.4&&Math.abs(Math.max(line.a.x,line.b.x)-cap.x)<.4&&
   cap.x-Math.min(line.a.x,line.b.x)>=3&&cap.x-Math.min(line.a.x,line.b.x)<=22);
  if(!lead)continue;
  const tag=blocks.find(block=>/^\d*W\d+(?:\.\d+)*$/i.test(block.text.trim())&&
   Math.abs(block.y-mid)<cap.h&&block.x<cap.x&&Math.abs(block.x+block.w-Math.min(lead.a.x,lead.b.x))<6);
  if(!tag)continue;
  const matching=arcs.filter(arc=>arc.x>left+10&&arc.x<left+130&&Math.abs(arc.points[0].x-arc.x)<.4&&
   Math.abs(arc.y-cap.y)<.4&&Math.abs(arc.h-cap.h)<.4&&blocks.some(block=>block.text.trim()==='S'&&
    Math.abs(block.y-mid)<cap.h&&Math.abs(block.x-arc.x-arc.w)<9));
  if(matching.length!==1)continue;
  const [rightCap]=matching,right=rightCap.x;
  const labels=blocks.filter(block=>/^[1-9]$/.test(block.text.trim())&&
   block.x>left&&block.x<right&&block.y>mid-1&&block.y<mid+cap.h).sort((a,b)=>a.x-b.x);
  if(labels.length<2||labels.length>6||!labels.every((label,i)=>Number(label.text)===i+1))continue;
  const top=cap.y,bottom=cap.y+cap.h;
  const upper=spans(top,left,right),lower=spans(bottom,left,right);
  const sameSpan=(a,b)=>Math.abs(a.left-b.left)<.45&&Math.abs(a.right-b.right)<.45;
  const matchedUpper=upper.filter(u=>lower.some(l=>sameSpan(u,l)));
  // The same outline may be drawn as one rail per side or as paired segments.
  // In either case require the paired strokes to reach both semicircular caps.
  if(matchedUpper.length<(legacyShieldOutlineGeometry?2:1)||Math.abs(Math.min(...matchedUpper.map(span=>span.left))-left)>.5||
   Math.abs(Math.max(...matchedUpper.map(span=>span.right))-right)>.5)continue;
  const rails=[...matchedUpper,...lower.filter(l=>matchedUpper.some(u=>sameSpan(u,l)))];
  out.push({top,bottom,left,right,rails,tag:tag.text,kind:'screened_cable_outline_not_core_connection'});
 }
 return out;
}

export function isCableScreenRail(line,screen,tolerance=.35){
 if(Math.abs(line.a.y-line.b.y)>=.3)return false;
 const left=Math.min(line.a.x,line.b.x),right=Math.max(line.a.x,line.b.x);
 if(screen.rails)return screen.rails.some(rail=>Math.abs(line.a.y-rail.y)<tolerance&&
  Math.abs(left-rail.left)<.5&&Math.abs(right-rail.right)<.5);
 return [screen.top,screen.bottom].some(y=>Math.abs(line.a.y-y)<tolerance)&&left>screen.left-12&&right<screen.right+12;
}
