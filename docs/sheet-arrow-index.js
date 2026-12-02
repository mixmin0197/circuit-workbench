import {portPosition} from './symbols.js?v=public-generic-symbols-v2';

const clean=value=>String(value??'').normalize('NFKC').trim();
const portKey=end=>JSON.stringify([end.component,end.port]);

export function sheetArrowIndexes(project,page,labels=[]){
 const pages=new Map(project.pages.map(sheet=>[sheet.id,sheet]));
 const components=new Map(project.components.map(component=>[component.id,component]));
 const local=new Map();
 const locate=(end,text)=>{
  const component=components.get(end.component),sheet=pages.get(component?.pageId);
  if(!sheet||component.hiddenPorts?.includes(end.port))return null;
  const point=portPosition(component,end.port);
  return point&&{pageId:sheet.id,component:component.id,key:portKey(end),point,text:clean(text)};
 };
 for(const wire of project.wires){
  const link=wire.crossReference;
  if(!link||wire.simulationOnly)continue;
  const from=locate(wire.from,link.fromRef),to=locate(wire.to,link.toRef);
  if(!from||!to||from.pageId===to.pageId)continue;
  for(const [source,target] of [[from,to],[to,from]]){
   if(source.pageId!==page.id||!source.text)continue;
   const row=local.get(source.key)||{...source,signal:link.signal,targets:[]};
   if(!row.targets.some(other=>other.key===target.key)){
    row.targets.push({...target,confirmed:wire.confirmed!==false});
   }
   local.set(source.key,row);
  }
 }
 const positionKey=(point,text)=>JSON.stringify([Math.round(point.x),Math.round(point.y),text]);
 const marked=new Set([...local.values()].map(row=>positionKey(row.point,row.text)));
 for(const {page:number,ref,reason} of project.documentRecognition.audit?.unresolved||[]){
  if(number!==page.source?.page||!ref?.point||!Number.isFinite(ref.point.x)||!Number.isFinite(ref.point.y))continue;
  const text=clean(ref.text),point={x:page.x+ref.point.x*4,y:page.y+ref.point.y*4};
  const position=positionKey(point,text);
  if(!text||marked.has(position)||(ref.endpoint&&local.has(portKey(ref.endpoint))))continue;
  marked.add(position);
  const matches=project.pages.filter(sheet=>clean(sheet.source?.sheet)===clean(ref.targetSheet));
  const targetPage=ref.targetSheet&&matches.length===1&&matches[0].id!==page.id?matches[0].id:null;
  const key='unresolved-'+position;
  local.set(key,{key,pageId:page.id,point,text,signal:ref.signal,targets:[],targetPage,reason});
 }
 const rows=[...local.values()];
 const matches=rows.flatMap(row=>labels.filter(label=>clean(label.text)===row.text).map(label=>({
  row,label,distance:Math.hypot(label.cx-row.point.x,label.cy-row.point.y)
 })).filter(match=>match.distance<=128));
 matches.sort((a,b)=>a.distance-b.distance);
 const assigned=new Set();
 for(const {row,label} of matches){
  if(row.label||assigned.has(label))continue;
  row.label=label;
  assigned.add(label);
 }
 return rows;
}

// PDF text transforms give the printed baseline and direction even on vertical drops.
export function sheetArrowText(items,viewport,page,transform){
 const scale=page.width/viewport.width;
 return items.filter(item=>/^\/\d+(?:\.\d+)?[/-]\d+$|^(?:\S+\s+)?\/\d+\.\d+:[A-H]$/.test(clean(item.str))).map(item=>{
  const [a,b,c,d,x,y]=transform(viewport.transform,item.transform);
  const w=item.width*scale,h=Math.hypot(c,d)*scale;
  const angle=Math.atan2(b,a),cos=Math.cos(angle),sin=Math.sin(angle);
  const px=page.x+x*scale,py=page.y+y*scale;
  return {text:clean(item.str),x:px,y:py,w,h,angle:angle*180/Math.PI,
   cx:px+(cos*w+sin*h)/2,cy:py+(sin*w-cos*h)/2};
 }).filter(label=>label.w>0&&label.h>0);
}
