import {analyzeProjectIdentity} from './project-identity.js?v=public-generic-symbols-v2';
export const systems=[
 ['power','供配电与UPS',/供电|配电|电源|主模|POWER SUPPLY|\bUPS\b|SUPPLY DISTRIBUTION/i,'#6473ce'],
 ['pitch','变桨系统',/变桨|PITCH/i,'#379db1'],
 ['yaw','偏航系统',/偏航|YAW/i,'#1769f5'],
 ['generator','发电机系统',/发电|GENERATOR|SLIP RING|FDJ/i,'#b261c8'],
 ['gearbox','齿轮箱与润滑',/齿[轮风]|GEARBOX|GE_LUB|GB[-_]|润滑/i,'#16887f'],
 ['hydraulic','制动与液压',/液[压过]|HYDRAULIC|S_VAL|BRAKE|制动|刹车/i,'#ba7537'],
 ['environment','机柜环境与照明',/柜内|机柜|照明|温控|温温|湿度|LIGHT|CABINET|VENTIL|HUMIDITY/i,'#579049'],
 ['safety','安全链与急停',/安全|急停|SAFETY|EMERGENCY|Saf_Cha|S\.Chain|安全继电器/i,'#b55262'],
 ['communication','通信与监测',/CAN|光纤|光光|FIBER|ETHERNET|COMMUNICATION|CMS|VIBRATION|振动/i,'#527fb2'],
 ['control','PLC与控制模块',/PLC|数字量|模拟量|DIGITAL|ANALOG/i,'#7f6bc1'],
 ['reference','目录与接线资料',/目录|清单|材料|端子图|接线表|元热元元元|PARTS LIST|TERMINAL DIAGRAM/i,'#778398'],
 ['other','待分类图页',null,'#8892a2']
].map(([id,name,pattern,color])=>({id,name,pattern,color}));
const bySystem=new Map(systems.map(s=>[s.id,s]));
const norm=s=>String(s||'').normalize('NFKC').toLowerCase();
const pageNo=p=>p.source?.page||Number(p.id.match(/\d+$/)?.[0])||0;
export function drawingTitle(blocks,width,height){
 return blocks.filter(b=>b.text?.trim()&&b.x>width*.6&&b.x<width*.91&&b.y>height*.905&&b.y<height*.955&&!/^(A\d+|\d+(?:\.\d+)?$)/.test(b.text)).map(b=>b.text.trim()).join(' ').slice(0,160);
}
export function buildOverview(project,options={}){
 const components=new Map(project.components.map(c=>[c.id,c])),pageComponents=new Map((project.pages||[]).map(p=>[p.id,[]]));
 for(const c of project.components)pageComponents.get(c.pageId)?.push(c);
 const pages=(project.pages||[]).map(page=>{
  const cs=pageComponents.get(page.id)||[],title=page.source?.drawingTitle||'',captions=cs.flatMap(c=>[c.sourceGeometry?.sourceCaption||'',c.description||'',c.sourceGeometry?.moduleSupply?'PLC':'',...(c.sourceLayout?.labels||[]).filter(t=>/[A-Za-z]{4,}|偏航|齿轮|发电|液压|安全|照明/.test(t.text)).map(t=>t.text)]).join(' '),text=title+' '+captions;
  let tags=page.overviewSystem?[page.overviewSystem]:systems.filter(s=>s.pattern?.test(text)).map(s=>s.id);
  if(!tags.length)tags=['other'];tags.sort((a,b)=>(['power','control','other'].includes(a)?1:0)-(['power','control','other'].includes(b)?1:0));
  return {page,cs,tags,number:pageNo(page),title:page.overviewTitle||bySystem.get(tags[0])?.name||page.name,search:norm([page.name,page.overviewTitle,title,...cs.map(c=>c.tag+' '+(c.description||'')+' '+(c.sourceGeometry?.sourceCaption||''))].join(' '))};
 });
 const pageMap=new Map(pages.map(p=>[p.page.id,p])),edges=[],adj=new Map(pages.map(p=>[p.page.id,new Set()]));
 const addEdge=(a,b,kind,data)=>{if(!a||!b||a===b||!pageMap.has(a)||!pageMap.has(b))return;edges.push({a,b,kind,...data});adj.get(a).add(b);adj.get(b).add(a);};
 for(const w of project.wires){if(w.confirmed===false||w.simulationOnly)continue;const a=components.get(w.from.component),b=components.get(w.to.component);addEdge(a?.pageId,b?.pageId,'wire',{wire:w,signal:w.crossReference?.signal||w.description||''});}
 const identity=options.identity||analyzeProjectIdentity(project);
 for(const g of identity.groups.filter(g=>g.confirmed))for(let i=1;i<g.pages.length;i++)addEdge(g.pages[0],g.pages[i],'identity',{tag:g.members[0].tag});
 // A confirmed physical device can explain otherwise unclassified companion
 // sheets. Supply buses do not propagate system classification across the book.
 for(const g of identity.groups.filter(g=>g.confirmed)){const tags=new Set(g.pages.flatMap(id=>(pageMap.get(id)?.tags||[]).filter(t=>!['power','control','other','reference'].includes(t))));if(tags.size===1)for(const id of g.pages){const p=pageMap.get(id);if(p&&!p.page.overviewSystem&&p.tags.every(t=>['power','control','other'].includes(t)))p.tags=[...tags,...p.tags.filter(t=>t!=='other')];}}
 for(const p of pages){p.tags.sort((a,b)=>(['power','control','other'].includes(a)?1:0)-(['power','control','other'].includes(b)?1:0));}
 for(const p of pages)p.search+=' '+p.tags.map(t=>norm(bySystem.get(t)?.name)).join(' ');
 const system=bySystem.has(options.system)?options.system:'all',query=norm(options.query).trim(),matches=p=>{if(!query)return true;if(/^\d+[a-z]+\d+(?:[.]\d+)*$/.test(query))return p.cs.some(c=>[c.tag,c.ref].some(s=>norm(s)===query||norm(s).startsWith(query+'.')));const sheet=query.match(/^图(?:号)?\s*(\d+(?:[.]\d+)?)$/);if(sheet)return String(p.page.source?.sheet)===sheet[1];const page=query.match(/^(?:pdf\s*|第)(\d+)(?:页)?$/);if(page)return p.number===Number(page[1]);return p.search.includes(query);},direct=new Set(pages.filter(p=>(system==='all'||p.tags.includes(system))&&matches(p)).map(p=>p.page.id)),shown=new Set(direct);
 if(options.related&&(system!=='all'||query))for(const id of direct)for(const next of adj.get(id)||[])shown.add(next);
 const ordered=pages.filter(p=>shown.has(p.page.id)).sort((a,b)=>Number(!direct.has(a.page.id))-Number(!direct.has(b.page.id))||a.number-b.number),tileWidth=Math.max(5100,...ordered.map(p=>p.page.width+240)),tileHeight=Math.max(3800,...ordered.map(p=>p.page.height+420)),columns=Math.max(1,Math.min(12,Math.ceil(Math.sqrt(ordered.length*(options.aspect||1.5)/(tileWidth/tileHeight))))),tiles=new Map();
 for(const [i,p]of ordered.entries()){const x=i%columns*(tileWidth+300),y=Math.floor(i/columns)*(tileHeight+300);p.title=p.page.overviewTitle||bySystem.get(p.tags[0])?.name||p.page.name;tiles.set(p.page.id,{...p,x,y,width:tileWidth,height:tileHeight,dx:x+120-p.page.x,dy:y+300-p.page.y,related:!direct.has(p.page.id),color:bySystem.get(p.tags[0])?.color||'#8892a2'});}
 const pairs=new Map();for(const edge of edges){if(!shown.has(edge.a)||!shown.has(edge.b))continue;const key=[edge.a,edge.b].sort().join('|')+'|'+edge.kind;if(!pairs.has(key))pairs.set(key,{a:edge.a,b:edge.b,kind:edge.kind,edges:[]});pairs.get(key).edges.push(edge);}
 return {pages,tiles,ordered:ordered.map(p=>tiles.get(p.page.id)),components,pageComponents,direct,shown,edges,pairs:[...pairs.values()],system,query,counts:Object.fromEntries(systems.map(s=>[s.id,pages.filter(p=>p.tags.includes(s.id)).length])),width:columns*(tileWidth+300)-300,height:Math.ceil(ordered.length/columns)*(tileHeight+300)-300};
}
export function overviewComponent(c,model){const tile=model.tiles.get(c.pageId);return tile?{...c,x:c.x+tile.dx,y:c.y+tile.dy}:null;}
export function overviewVisibleTiles(model,camera,width,height){const pad=300,box={x:camera.x-pad,y:camera.y-pad,w:width/camera.scale+2*pad,h:height/camera.scale+2*pad};return model.ordered.filter(t=>t.x+t.width>=box.x&&t.x<=box.x+box.w&&t.y+t.height>=box.y&&t.y<=box.y+box.h);}
