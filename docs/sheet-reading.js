import {defs} from './symbols.js?v=public-generic-symbols-v2';
import {sourcePortLabel} from './source-labels.js?v=wire-labels-v1';

const escape=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().trim();

export function sheetToolbar(){
 return `<section id="cb-sheet-tools" class="sheet-tools" aria-label="整页读图" hidden>
  <div class="sheet-file">
   <div class="sheet-file-name"><span id="cb-sheet-number"></span><strong id="cb-sheet-title"></strong></div>
   <div class="sheet-step" aria-label="前后图页">
    <button type="button" data-sheet-step="-1">上一页</button><button type="button" data-sheet-step="1">下一页</button>
   </div>
  </div>
  <div class="sheet-controls">
   <div class="sheet-segment" aria-label="图层">
    <button type="button" data-sheet-view="overlay" aria-pressed="true">叠加</button>
    <button type="button" data-sheet-view="original" aria-pressed="false">原图</button>
    <button type="button" data-sheet-view="simulation" aria-pressed="false">仿真</button>
   </div>
   <button type="button" data-sheet-device-toggle aria-expanded="false" aria-controls="cb-sheet-device-panel" hidden>本页元件</button>
   <button type="button" id="cb-sheet-find">查找器件</button>
   <button type="button" id="cb-sheet-related" title="双击器件也可查看" disabled>相关线路</button>
   <button type="button" id="cb-sheet-jump-back" hidden>返回上一处</button>
   <button type="button" id="cb-sheet-focus" aria-expanded="false">显示工具</button>
   <button type="button" id="cb-sheet-run" class="primary">运行仿真</button>
  </div>
 </section>`;
}

export function sheetZoomControls(){
 return `<div id="cb-sheet-zoom" class="sheet-zoom" aria-label="图页缩放" hidden>
  <button type="button" data-sheet-fit="page" aria-pressed="true">整页</button>
  <button type="button" data-sheet-fit="width" aria-pressed="false">适宽</button>
  <button type="button" data-sheet-zoom="0.8" aria-label="缩小图页">−</button>
  <span id="cb-sheet-zoom-value" aria-label="相对于整页的缩放">100%</span>
  <button type="button" data-sheet-zoom="1.25" aria-label="放大图页">＋</button>
 </div>`;
}

export function sheetFinder(){
 return `<dialog id="cb-sheet-finder" class="sheet-finder" aria-labelledby="cb-sheet-find-title">
  <div class="sheet-finder-header"><div><h2 id="cb-sheet-find-title">查找本页器件</h2><p id="cb-sheet-find-page"></p></div>
   <button type="button" id="cb-sheet-find-close">关闭</button>
  </div>
  <input id="cb-sheet-find-input" type="search" aria-label="本页器件位号或端子" placeholder="输入位号、器件名称或端子" autocomplete="off" autofocus>
  <p id="cb-sheet-find-count" role="status"></p><ul id="cb-sheet-find-results"></ul>
 </dialog>`;
}

export function sheetLocations(){
 return `<dialog id="cb-sheet-locations" class="sheet-finder" aria-labelledby="cb-sheet-locations-title">
  <div class="sheet-finder-header"><div><h2 id="cb-sheet-locations-title">相关线路</h2><p id="cb-sheet-location-source"></p></div>
   <button type="button" id="cb-sheet-location-close">关闭</button>
  </div>
  <ul id="cb-sheet-location-results"></ul>
 </dialog>`;
}

export function sheetLocationResults(rows){
 return rows.map(({component:c,page,reasons,terminals})=>{
  const location=page.source?.page?`PDF ${page.source.page}${page.source.sheet?' · 图号 '+page.source.sheet:''}`:page.name;
  const ports=c.sourceLayout?.ports||defs[c.type].ports;
  const pins=[...new Set([...terminals].map(id=>c.portLabels?.[id]||sourcePortLabel(c,id,ports.find(p=>p[0]===id)?.[3]||id)))];
  return `<li><button type="button" data-location-target="${escape(c.id)}"><b>${escape(c.tag)} · ${escape(c.sourceName||defs[c.type].name)}</b>
   <span>${escape([location,...reasons,pins.length?'端子 '+pins.join('、'):''].filter(Boolean).join(' · '))}</span></button></li>`;
 }).join('');
}

export function sheetSearch(components,query){
 const words=normalize(query).split(/\s+/).filter(Boolean);
 return components.filter(c=>c.type!=='junction').map(c=>{
  const name=c.sourceName||defs[c.type].name;
  const ports=c.sourceLayout?.ports||defs[c.type].ports;
  const pins=ports.filter(([id])=>!c.hiddenPorts?.includes(id)).map(([id,,,label])=>c.portLabels?.[id]||sourcePortLabel(c,id,label||id));
  const text=normalize([c.tag,name,c.description,...pins].join(' '));
  return {c,name,pins,text};
 }).filter(({text})=>words.every(word=>text.includes(word))).sort((a,b)=>{
  const score=entry=>words.length?(normalize(entry.c.tag)===words.join(' ')?2:normalize(entry.c.tag).startsWith(words[0])?1:0):0;
  return score(b)-score(a)||a.c.tag.localeCompare(b.c.tag,'zh-CN',{numeric:true});
 });
}

export function sheetSearchResults(rows,limit=80){
 return rows.slice(0,limit).map(({c,name,pins})=>{
  const ports=[...new Set(pins)].slice(0,10).join('、');
  return `<li><button type="button" data-sheet-target="${escape(c.id)}"><b>${escape(c.tag)}</b>
   <span>${escape(name)}${ports?' · '+escape(ports):''}</span></button></li>`;
 }).join('');
}

export function sheetFit(page,width,height,preset='page'){
 const pad=width<560?10:24;
 const sx=(width-2*pad)/Math.max(1,page.width),sy=(height-2*pad)/Math.max(1,page.height);
 const scale=Math.max(.015,preset==='width'?sx:Math.min(sx,sy));
 const verticalSpace=height/scale-page.height;
 const top=preset==='width'&&verticalSpace<2*pad/scale?pad/scale:verticalSpace/2;
 return {scale,x:page.x-(width/scale-page.width)/2,y:page.y-top};
}
