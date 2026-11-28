// Bind drawing text to its symbol using original drawing coordinates, not the
// current (possibly dragged/rotated) component position. This is display metadata
// only: it never changes terminal identities, wires, or cross-page associations.
const gap=(x,a,b)=>Math.max(a-x,0,x-b);
const textWidth=t=>Number.isFinite(t.width)?t.width:Math.max(t.size*.4,t.text.length*t.size*.52);
function anchor(c,pages){
 const d=c.sourceGeometry,b=d?.drawingBox||d?.box,l=c.sourceLayout;
 if(!b||!l)return null;
 const page=pages.get(c.pageId),k=4;
 return {c,d,l,k,x:b.x*k+(page?.x||0),y:b.y*k+(page?.y||0),w:b.w*k,h:b.h*k};
}
function match(t,a){
 const {d,k,x,y,w,h}=a,tag=d.tagAnchor?.text||d.tag;
 const dx=gap(t.x+t.width/2,x,x+w),dy=gap(t.y-t.size*.4,y,y+h);
 if(t.text===tag&&!d.temporaryTag&&dx<90*k&&dy<36*k){
  const exact=d.tagAnchor&&Math.abs(t.x-(x+(d.tagAnchor.x-(d.drawingBox||d.box).x)*k))<k&&Math.abs(t.y-(y+(d.tagAnchor.y-(d.drawingBox||d.box).y)*k))<k;
  return {score:exact?-1:Math.hypot(dx,dy),role:'tag'};
 }
 const b=d.drawingBox||d.box;
 const ports=(d.ports||[]).filter(p=>p.label===t.text&&(!p.hidden)&&!a.c.hiddenPorts?.includes(p.id)).map(p=>{
  const px=x+(p.x-b.x)*k,py=y+(p.y-b.y)*k;
  return {port:p.id,score:Math.hypot(gap(px,t.x,t.x+t.width),gap(py,t.y-t.size,t.y))};
 }).sort((a,b)=>a.score-b.score);
 return ports[0]?.score<=12*k?{...ports[0],role:'port'}:null;
}
export function bindSourceLabels(project){
 const pages=new Map((project.pages||[]).map(p=>[p.id,p]));
 const anchors=project.components.map(c=>anchor(c,pages)).filter(Boolean);
 const outside=project.sourceLabels||[],remaining=[];let attached=0;
 // Internal labels already move with the symbol; give known labels semantic
 // roles as well so edits to the component number update the visible text.
 for(const a of anchors)for(const t of a.l.labels||[]){
  if(t.role)continue;
  const q={text:t.text,x:a.x+t.x,y:a.y+t.y,size:t.h,width:Number.isFinite(t.width)?t.width:textWidth({text:t.text,size:t.h})},m=match(q,a);
  if(m)Object.assign(t,{role:m.role,...(m.port?{port:m.port}:{})});
 }
 for(const label of outside){
  const t={...label,width:textWidth(label)};
  const candidates=anchors.filter(a=>!label.pageId||label.pageId===a.c.pageId).map(a=>({a,m:match(t,a)})).filter(q=>q.m).sort((a,b)=>a.m.score-b.m.score);
  const best=candidates[0],next=candidates[1];
  // A close tie means that the text does not uniquely identify one symbol.
  if(!best||next&&next.m.score-best.m.score<8){remaining.push(label);continue;}
  const {a,m}=best;
  (a.l.labels??=[]).push({text:t.text,x:t.x-a.x,y:t.y-a.y,h:t.size,width:t.width,direction:t.direction,role:m.role,...(m.port?{port:m.port}:{}),binding:'original_text_and_symbol_geometry'});
  attached++;
 }
 if(project.sourceLabels)project.sourceLabels=remaining;
 // Old whole-document projects did not retain exterior text. Show their known
 // device number on the symbol too; original coordinates are recovered by an
 // ordinary recognition update. No new device number is inferred here.
 for(const a of anchors)if(project.documentRecognition&&/^\d+[A-Z]+\d+(?:[.]\d+)*$/.test(a.d.tag||'')&&!a.d.temporaryTag&&!a.d.localTerminalPoint&&!a.l.labels?.some(t=>t.role==='tag')){
  const h=Math.min(32,Math.max(20,a.l.height*.18));
  (a.l.labels??=[]).push({text:a.d.tag,x:0,y:-8,h,role:'tag',binding:'existing_device_number'});
 }
 return attached;
}
export function sourcePortLabel(c,port,fallback){
 const slot=port?.match(/^(\d+)[ABCD]$/)?.[1];
 if(c.type.startsWith('terminalStrip')&&slot&&c.terminalNumbers?.[slot]!==undefined)return String(c.terminalNumbers[slot]);
 if(['terminal','terminal2','terminal3'].includes(c.type)&&c.terminalNumber)return String(c.terminalNumber);
 return fallback;
}
export function sourceLabelText(c,t){
 if(t.role==='tag')return c.tag;
 return t.role==='port'?sourcePortLabel(c,t.port,t.text):t.text;
}
