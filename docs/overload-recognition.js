// Three bimetal current paths with six printed phase terminals. These are not breaker blades.
const lo=(l,k)=>Math.min(l.a[k],l.b[k]),hi=(l,k)=>Math.max(l.a[k],l.b[k]);
export function recognizeOverloadRelays(g,blocks,candidates){
 const out=[],lines=(g.primitives||[]).filter(l=>!l.dashed),hs=lines.filter(l=>Math.abs(l.a.y-l.b.y)<.3),vs=lines.filter(l=>Math.abs(l.a.x-l.b.x)<.3),near=(a,b,t=.6)=>Math.abs(a-b)<t;
 for(const model of blocks.filter(b=>/^LRD\d+[A-Z]*$/i.test(b.text))){
  for(const body of (g.rectangles||[]).filter(r=>!r.curved&&r.w>25&&r.w<90&&r.w/r.h>2.5&&r.w/r.h<3.5&&r.x>model.x+8&&r.x<model.x+100&&r.y>model.y-40&&r.y<model.y+5)){
   const pitch=body.w/3,ports=[];let valid=true;
   for(let i=0;i<3;i++){
    const axis=body.x+pitch*(i+.5),top=vs.find(l=>near(l.a.x,axis)&&lo(l,'y')<body.y-2&&lo(l,'y')>body.y-15&&hi(l,'y')>body.y&&hi(l,'y')<body.y+body.h*.4),bottom=vs.find(l=>near(l.a.x,axis)&&hi(l,'y')>body.y+body.h+2&&hi(l,'y')<body.y+body.h+15&&lo(l,'y')>body.y+body.h*.6&&lo(l,'y')<body.y+body.h);
    if(!top||!bottom){valid=false;break;}
    const ty=hi(top,'y'),by=lo(bottom,'y'),up=hs.find(l=>near(hi(l,'x'),axis)&&near(l.a.y,ty)&&axis-lo(l,'x')>pitch*.2&&axis-lo(l,'x')<pitch*.45),down=hs.find(l=>up&&near(lo(l,'x'),lo(up,'x'))&&near(hi(l,'x'),axis)&&near(l.a.y,by)),leg=vs.find(l=>up&&near(l.a.x,lo(up,'x'))&&near(lo(l,'y'),ty)&&near(hi(l,'y'),by));
    if(!up||!down||!leg||by-ty<body.h*.4){valid=false;break;}
    const labels=[`${2*i+1}L${i+1}`,`${2*i+2}T${i+1}`],ys=[lo(top,'y'),hi(bottom,'y')];
    if(!labels.every((label,j)=>blocks.some(b=>b.text.trim()===label&&Math.abs(b.x-axis)<5&&Math.abs(b.y-ys[j])<7))){valid=false;break;}
    ports.push(...labels.map((label,j)=>({id:String(2*i+j+1),label,x:axis,y:ys[j]})));
   }
   if(!valid)continue;
   const top=ports[0].y,bottom=ports[1].y,tag=candidates.filter(c=>/^\d+F\d+$/.test(c.code)&&c.x<body.x&&c.x>body.x-65&&Math.abs(c.y-body.y)<15).sort((a,b)=>Math.hypot(a.x-body.x,a.y-body.y)-Math.hypot(b.x-body.x,b.y-body.y))[0]?.code;
   if(!tag||out.some(d=>d.tag===tag))continue;
   const nearby=blocks.filter(b=>b.x>body.x-110&&b.x<body.x&&b.y>body.y-10&&b.y<bottom+45),range=nearby.find(b=>/^RANGE:\s*\d+(?:\.\d+)?\s*[-–]\s*\d+(?:\.\d+)?A$/i.test(b.text)),setting=nearby.find(b=>/^SETTINGS:\s*\d+(?:\.\d+)?A$/i.test(b.text)),reset=nearby.find(b=>/^RESET:\s*[AM]$/i.test(b.text)),attachment=nearby.find(b=>/^LAD\d+[A-Z\d]*$/i.test(b.text)),rangeValues=range?.text.match(/\d+(?:\.\d+)?/g)?.map(Number),box={x:body.x,y:top,w:body.w,h:bottom-top};
   out.push({id:'overload-main-'+out.length,type:'overloadMain3',tag,displayName:'三相热过载继电器主回路',state:false,modelName:model.text,ratings:{model:model.text,...(attachment?{attachment:attachment.text}:{}),...(rangeValues?{currentMinA:rangeValues[0],currentMaxA:rangeValues[1]}:{}),...(setting?{settingA:Number(setting.text.match(/\d+(?:\.\d+)?/)[0])}:{}),...(reset?{resetMode:reset.text.split(':')[1].trim()}:{}),sourceText:[model.text,...[attachment,range,setting,reset].filter(Boolean).map(b=>b.text)]},box,ports,maskBoxes:[{...box,y:top+.15,h:bottom-top-.3}],geometryDetected:true,confirmed:false,review:true,evidence:[{feature:'LRD_model_three_bimetal_U_paths_and_six_printed_phase_terminals',count:6}],description:'三条热元件主回路各自贯通，脱扣时不直接切断主回路；同位号95–96断开、97–98闭合，由外部控制回路释放接触器。仅手动模拟脱扣与复位，不计算电流、热积累或自动复位延时。'});
  }
 }
 return out;
}
