import {sourceLabelText,sourcePortLabel} from './source-labels.js?v=wire-labels-v1';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function labelAngle(direction){
 return Number.isFinite(direction?.x)&&Number.isFinite(direction?.y)?Math.atan2(direction.y,direction.x)*180/Math.PI:null;
}
export function sourceTextSvg(text,x,y,size,angle=0,role='annotation',wireLabel=false){
 return `<text transform="rotate(${angle} ${x} ${y})" class="source-label${wireLabel?' source-wire-label':''}" data-source-role="${E(role)}" x="${x}" y="${y}" style="font-size:${size}px${wireLabel?';stroke-width:'+(size*.22)+'px':''}">${E(text)}</text>`;
}
export function sourcePageLabelSvg(label){
 return sourceTextSvg(label.text,label.x,label.y,label.size,labelAngle(label.direction)??0);
}
// At page fit, reserve space for short designators in screen pixels. Try the
// printed label first, then clear space around the symbol before dropping it.
export function sheetDesignators(components,scale){
 const labels=new Map(), occupied=[];
 const size=10, margin=4;
 const overlaps=(a,b)=>a.x<b.x+b.w+2&&a.x+a.w+2>b.x&&a.y-size<b.y+2&&a.y+2>b.y-size;
 for(const c of components){
  const l=c.sourceLayout,tag=c.tag;
  if(!l||!tag||tag.length>24||c.referenceOnly||c.sourceGeometry?.temporaryTag)continue;
  const original=(l.labels||[]).find(t=>t.role==='tag'&&t.binding!=='existing_device_number');
  const channel=(l.labels||[]).find(t=>t.text===c.sourceGeometry?.channel);
  if((original||channel)?.h*scale>=8)continue;
  const width=tag.length*6.2;
  const x=c.x*scale,y=c.y*scale,w=l.width*scale,h=l.height*scale;
  const printedX=original&&x+original.x*scale;
  const choices=[
   ...(original&&Math.abs(original.direction?.y||0)<.2?[{
    x:printedX<x?Math.min(printedX,x-width-margin):printedX,y:y+original.y*scale,
   }]:[]),
   {x,y:y-margin},{x:x-width-margin,y:y+h/2+size/2},{x:x+w+margin,y:y+h/2+size/2},{x,y:y+h+size+margin}
  ];
  const chosen=choices.map(q=>({...q,w:width})).find(q=>!occupied.some(p=>overlaps(q,p)));
  if(!chosen)continue;
  occupied.push(chosen);
  labels.set(c.id,{x:chosen.x/scale-c.x,y:chosen.y/scale-c.y,h:size/scale});
 }
 return labels;
}
export function sourceComponentSvg(c,state,selected,scale,boundaryAngle=0,reading){const l=c.sourceLayout;if(!l)return '';const commands=cs=>cs.map(v=>v[0]+v.slice(1).join(' ')).join(' ');
 const paths=(l.paths||[]).map(p=>`<path d="${commands(p.commands)}" fill="${p.filled?'currentColor':'none'}" ${p.dashed?'stroke-dasharray="5 4"':''}/>`).join('');
 const blades=(l.blades||[]).map(b=>{const a={...b.a},z={...b.b};const thermal=c.type==='thermal'&&b.contactPair;const contactClosed=b.selectorPosition!==undefined?state.position===b.selectorPosition:thermal?(b.normalClosed?!state.tripped:!!state.tripped):state.closed;if(b.fuseLink){const v=Math.abs(a.x-z.x)<Math.abs(a.y-z.y),k=v?'y':'x',m={...b.gapCenter},n={...b.gapCenter};m[k]-=b.gap;n[k]+=b.gap;const first=a[k]<z[k]?m:n,last=a[k]<z[k]?n:m;return `<path class="source-blade fuse-link" data-closed="${!!contactClosed}" d="M${a.x} ${a.y}L${contactClosed?z.x:first.x} ${contactClosed?z.y:first.y}${contactClosed?'':` M${last.x} ${last.y}L${z.x} ${z.y}`}"/>`;}if(b.changeover){const target=state.closed?b.activePoint:b.restPoint;if(target)Object.assign(b.movingEnd==='a'?a:z,target);}else if(b.thresholdContact){Object.assign(b.movingEnd==='a'?a:z,contactClosed?b.closedPoint:b.openPoint);}else if(thermal){const target=contactClosed===b.normalClosed?null:contactClosed?b.closedPoint:b.openPoint;if(target&&Number.isFinite(target.x)&&Number.isFinite(target.y)){if(b.movingEnd==='a')Object.assign(a,target);else Object.assign(z,target);}}else if(state.closed){if(Math.abs(a.y-z.y)>Math.abs(a.x-z.x)){const x=a.y>z.y?a.x:z.x;a.x=z.x=x;}else{const y=a.x>z.x?a.y:z.y;a.y=z.y=y;}}return `<path class="source-blade" data-contact-pair="${E(b.contactPair||'')}" data-closed="${!!contactClosed}" d="M${a.x} ${a.y}L${z.x} ${z.y}"/>`;}).join('');
 const designator=reading?.designator;
 const visibleLabels=(l.labels||[]).flatMap(t=>{
  const wireLabel=c.type==='pageBoundary'&&(t.role==='tag'||t.text===c.tag);
  const text=sourceLabelText(c,t),synthetic=t.binding==='existing_device_number'||text!==t.text;
  if(!selected&&reading?.printedUnderlay&&!synthetic)return [];
  if(designator&&(t.role==='tag'||t.text===c.sourceGeometry?.channel))return [];
  if(!selected&&t.h*scale<(wireLabel?8:reading?5.5:0))return [];
  return [{...t,wireLabel,text,angle:labelAngle(t.direction)??(wireLabel?boundaryAngle:0)}];
 });
 if(designator)visibleLabels.push({...designator,text:c.tag,role:'sheet-designator',angle:0});
 const labels=visibleLabels.map(t=>sourceTextSvg(t.text,t.x,t.y,t.h,t.angle,t.role,t.wireLabel)).join('');
 const bounds={x:-4,y:-4,right:l.width+4,bottom:l.height+4};
 for(const t of visibleLabels){
  const width=Math.max(t.width||0,t.text.length*t.h*.65);
  const radians=t.angle*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
  for(const [dx,dy]of [[0,0],[width,0],[0,-t.h],[width,-t.h]]){
   const x=t.x+dx*cos-dy*sin,y=t.y+dx*sin+dy*cos;
   bounds.x=Math.min(bounds.x,x-4);bounds.y=Math.min(bounds.y,y-4);
   bounds.right=Math.max(bounds.right,x+4);bounds.bottom=Math.max(bounds.bottom,y+4);
  }
 }
 const ports=l.ports.filter(p=>!c.hiddenPorts?.includes(p[0])).map(([id,x,y,label])=>`<g data-port="${E(id)}" data-owner="${E(c.id)}" role="button" tabindex="0" aria-label="${E(c.tag+' 端子 '+sourcePortLabel(c,id,label||id))}"><circle class="port-hit" cx="${x}" cy="${y}" r="${Math.min(18,7/scale)}"/><circle class="port" cx="${x}" cy="${y}" r="${Math.min(3,2/scale)}"/></g>`).join('');
 return `<g class="device builder-symbol source-symbol ${state.active?'active':''} ${state.forced?'force-active':''} ${selected?'selected':''}" data-component="${E(c.id)}" transform="translate(${c.x} ${c.y}) rotate(${c.rotation||0} 50 50)" role="button" tabindex="0" aria-label="${E(c.tag+' '+(c.sourceName||c.type))}">${c.type==='pageBoundary'?`<title>${E(c.tag)}</title>`: ''}<rect class="device-outline" x="${bounds.x}" y="${bounds.y}" width="${bounds.right-bounds.x}" height="${bounds.bottom-bounds.y}"/>${state.active?`<rect class="source-active" width="${l.width}" height="${l.height}"/>`:''}${paths}${blades}${labels}${ports}</g>`;
}
export function attachSourceLayout(c,d,result,k=4){
 const b=d.drawingBox||d.box;c.x=b.x*k;c.y=b.y*k;
 const local=p=>({x:(p.x-b.x)*k,y:(p.y-b.y)*k});
 const blades=(d.blades||[]).map(l=>({a:local(l.a),b:local(l.b),...(l.selectorPosition!==undefined?{selectorPosition:l.selectorPosition}:{}),...(l.fuseLink?{fuseLink:true,gapCenter:local(l.gapCenter),gap:l.gap*k}:{}),...(l.changeover?{changeover:true,movingEnd:l.movingEnd,restPoint:local(l.restPoint),activePoint:local(l.activePoint)}:{}),...(l.thresholdContact?{thresholdContact:true,movingEnd:l.movingEnd,closedPoint:local(l.closedPoint),openPoint:local(l.openPoint)}:{}),...(l.contactPair?{contactPair:l.contactPair,normalClosed:l.normalClosed,movingEnd:l.movingEnd,closedPoint:local(l.closedPoint),openPoint:local(l.openPoint)}:{})}));
 const bladePath=p=>(d.blades||[]).some(l=>p.commands.length===2&&Math.hypot(p.commands[0][1]-l.a.x,p.commands[0][2]-l.a.y)<.5&&Math.hypot(p.commands[1][1]-l.b.x,p.commands[1][2]-l.b.y)<.5);
 const paths=(result.paths||[]).filter(p=>p.x>=b.x-.3&&p.y>=b.y-.3&&p.x+p.w<=b.x+b.w+.3&&p.y+p.h<=b.y+b.h+.3&&!bladePath(p)).map(p=>({...p,commands:p.commands.map(v=>v.map((n,i)=>i===0?n:(n-(i%2?b.x:b.y))*k))}));
 // External arrows are filled symbols; replace their narrow selection box with an explicit arrow when needed.
 if(d.boundary&&!paths.length)for(const p of d.ports){const q=local(p);paths.push({commands:[['M',q.x-12,q.y-7],['L',q.x,q.y],['L',q.x-12,q.y+7],['Z']],filled:true});}
 const labels=(result.blocks||[]).filter(t=>t.x>=b.x&&t.x+t.w<=b.x+b.w&&t.y>=b.y&&t.y<=b.y+b.h).map(t=>({...t,...local(t),h:t.h*k,width:t.w*k}));
 c.sourceLayout={width:Math.max(8,b.w*k),height:Math.max(8,b.h*k),ports:d.ports.map(p=>[p.id,(p.x-b.x)*k,(p.y-b.y)*k,p.label||p.id]),paths,blades,labels};c.hiddenPorts=d.hiddenPorts||[];c.sourceName=d.displayName||d.type;
 // Logical commons not drawn on this page are kept as hidden, explicitly supplemental ports.
 for(const p of c.hiddenPorts)if(!c.sourceLayout.ports.some(a=>a[0]===p))c.sourceLayout.ports.push([p,0,-25,p]);
}
