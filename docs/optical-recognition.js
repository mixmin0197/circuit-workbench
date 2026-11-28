// Optical connectors require their printed connector family and paired physical leads.
// Dashed fiber runs are traced along their own axes; they never join cable crossbars.
const min=l=>Math.min(l.a.y,l.b.y),max=l=>Math.max(l.a.y,l.b.y),near=(a,b,t=.65)=>Math.abs(a-b)<t;
export function recognizeOptical(g,blocks){
 const lines=(g.primitives||[]).filter(l=>near(l.a.x,l.b.x,.35)),rects=(g.shapes||[]).filter(r=>r.detected==='rectangle'),devices=[],routes=[];
 const inside=(b,r,p=0)=>b.x>=r.x-p&&b.x<=r.x+r.w+p&&b.y>=r.y-p&&b.y<=r.y+r.h+p;
 const add=d=>{d.id='optical-'+devices.length;d.medium='optical';d.geometryDetected=true;d.review=true;d.confirmed=false;d.parts=[];d.evidence=[{feature:'optical_connector_label_numbered_ports_and_paired_leads',count:d.ports.length}];d.maskBoxes=[d.drawingBox||d.box];devices.push(d);return d;};
 const stubs=(r,side)=>{const y=side==='top'?r.y:r.y+r.h,ls=lines.filter(l=>l.a.x>r.x+1&&l.a.x<r.x+r.w-1&&(side==='top'?near(max(l),y)&&min(l)<y-3:near(min(l),y)&&max(l)>y+3));return [...new Map(ls.map(l=>[Math.round(l.a.x*10),l])).values()].sort((a,b)=>a.a.x-b.a.x);};
 for(const r of rects.filter(r=>r.w>25&&r.w<100&&r.h>15&&r.h<65)){
  const model=blocks.find(b=>/^SC\/PC\/SM-DX$/.test(b.text)&&Math.abs(b.y-r.y)<15&&b.x<r.x&&b.x>r.x-65),tag=blocks.filter(b=>/^\d+U\d+$/.test(b.text)&&Math.abs(b.y-r.y)<5&&Math.abs(b.x+b.w-r.x)<5)[0];if(!model||!tag)continue;
  const top=stubs(r,'top'),bottom=stubs(r,'bottom');if(top.length!==2||bottom.length!==2||top.some((l,i)=>!near(l.a.x,bottom[i].a.x)))continue;
  const nums=top.map(l=>blocks.filter(b=>/^\d+$/.test(b.text)&&Math.abs(b.x-l.a.x)<5&&b.y>=r.y-12&&b.y<=r.y+1).sort((a,b)=>Math.abs(a.x-l.a.x)-Math.abs(b.x-l.a.x))[0]?.text);if(nums.some(n=>!n)||Number(nums[1])!==Number(nums[0])+1)continue;
  const section=nums.join('/'),ports=top.flatMap((l,i)=>[{id:'T'+(i+1),label:nums[i]+' · 上侧',x:l.a.x,y:r.y},{id:'B'+(i+1),label:nums[i]+' · 下侧',x:bottom[i].a.x,y:r.y+r.h}]);
  add({type:'opticalCoupler2',tag:tag.text,section,displayName:'双芯光纤耦合器 · '+section,box:r,drawingBox:r,ports,ratings:{model:model.text},assetGroup:{tag:tag.text,section},description:'同一光纤配线单元的'+section+'号端口；每芯上下侧独立光学贯通，光纤不导电，不把不同编号或同位号分部短接。'});
 }
 if(!devices.length)return {devices:[],routes:[]};
 const couplers=[...devices],segmentRun=(x,a,b)=>{
  const lo=Math.min(a,b),hi=Math.max(a,b),runs=lines.filter(l=>near(l.a.x,x)&&max(l)>=lo-.6&&min(l)<=hi+.6&&max(l)-min(l)>1).map(l=>[Math.max(lo,min(l)),Math.min(hi,max(l))]).filter(([a,b])=>b>a).sort((a,b)=>a[0]-b[0]);
  if(!runs.length||runs[0][0]>lo+.7)return false;let end=lo,cover=0;for(const [a,b]of runs){if(a-end>8)return false;cover+=Math.max(0,b-Math.max(end,a));end=Math.max(end,b);}return end>=hi-.7&&cover/(hi-lo)>.6;
 };
 // Endpoint rectangles are identified only by two actual fiber routes to an established coupler.
 for(const r of rects.filter(r=>r.w>30&&r.w<150&&r.h>=15&&r.h<110&&!couplers.some(c=>c.box===r))){
  const words=blocks.filter(b=>inside(b,r,1)),text=words.map(b=>b.text).join('');if(!text)continue;
  const cs=couplers.filter(c=>c.ports.filter(p=>p.id.startsWith('T')).every(p=>p.x>r.x&&p.x<r.x+r.w));if(cs.length!==1)continue;const c=cs[0],above=r.y+r.h<c.box.y,below=r.y>c.box.y+c.box.h;if(!above&&!below)continue;
  const y=above?r.y+r.h:r.y,side=above?'T':'B',pairs=[1,2].map(i=>c.ports.find(p=>p.id===side+i));if(!pairs.every(p=>segmentRun(p.x,p.y,y)))continue;
  const tagBlock=blocks.find(b=>/^\d+A\d+$/.test(b.text)&&Math.abs(b.y-r.y)<5&&Math.abs(b.x+b.w-r.x)<6),channel=words.find(b=>/^CHANNEL\s*[A-Z0-9]+$/.test(b.text)),name=above?(channel?'光纤通道 '+channel.text:text.startsWith('CMS')?'CMS光纤设备':'光纤设备'):text.includes('备用')||text==='备用'?text:'外部光纤接口';
  const tag=tagBlock?tagBlock.text+(channel?'.'+channel.text.replace(/\s/g,''):''):name+' · '+c.section;
  const d=add({type:'opticalEndpoint2',tag,temporaryTag:!tagBlock,displayName:above&&channel?'光纤通信模块端口':above?'光纤设备端口':'光纤外部接口',box:r,ports:pairs.map((p,i)=>({id:String(i+1),label:words.some(b=>b.text===(i?'OUT':'IN'))?(i?'2 · OUT':'1 · IN'):'光纤'+c.section.split('/')[i],x:p.x,y})),description:text+'；仅保留两条独立光纤的物理接入，不推断交换机内部转发、协议或通信健康状态。'});
  for(let i=0;i<2;i++)routes.push({id:'optical-route-'+routes.length,from:{deviceId:d.id,port:String(i+1)},to:{deviceId:c.id,port:side+(i+1)},points:[{x:pairs[i].x,y},{x:pairs[i].x,y:pairs[i].y}],medium:'optical',evidence:'independent_optical_fiber',confirmed:false,review:true});
 }
 return {devices,routes};
}
