import {plcOutputRequested,plcRuleState} from './plc-rules.js?v=plc-rules-v1';
import {defs,coilTypes} from './symbols.js?v=public-generic-symbols-v2';
import {terminalDescriptors} from './project-identity.js?v=public-generic-symbols-v2';
import {outputControlTargets} from './control-route.js?v=public-generic-symbols-v2';
import {documentPowerEntries} from './document-power.js?v=public-generic-symbols-v2';

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const tabs=[['control','电路控制'],['devices','图页与器件'],['wires','跨页接线'],['review','待核对']];
const sections=[['plc','PLC 输出'],['power','外部供电'],['protection','保护与许可']];
const empty=text=>`<p class="linkage-empty">${esc(text)}</p>`;
const state=(text,tone='neutral')=>`<span class="linkage-state is-${tone}">${esc(text)}</span>`;
const locate=(id,label,description=label)=>`<button type="button" data-map-focus="${esc(id)}" aria-label="${esc(description)}">${esc(label)}</button>`;
const command=(id,label,primary=false)=>`<button type="button" class="${primary?'linkage-primary':''}" data-document-command="${esc(id)}" data-map-key="command:${esc(id)}">${esc(label)}</button>`;
function match(query,...fields){
 if(!query.length)return true;
 const searchable=fields.join(' ').normalize('NFKC').toLowerCase();
 return query.every(word=>searchable.includes(word));
}
const pageLink=(id,label)=>`<button type="button" data-audit-page="${esc(id)}">${esc(label)}</button>`;

export function linkageMarkup(){
 return `<dialog id="cb-map-dialog" class="cross-map linkage-dialog" aria-labelledby="cb-map-title">
  <div class="linkage-frame">
   <header class="linkage-heading"><div><h2 id="cb-map-title">多图纸联动</h2><p id="cb-map-project"></p></div><button type="button" id="cb-map-close">关闭</button></header>
   <dl id="cb-map-metrics" class="linkage-metrics"></dl>
   <div class="linkage-toolbar">
    <nav class="linkage-tabs" aria-label="联动功能">${tabs.map(([id,label])=>`<button type="button" data-linkage-tab="${id}" aria-pressed="false">${label}</button>`).join('')}</nav>
    <input id="cb-map-search" type="search" aria-label="筛选当前联动视图" autocomplete="off">
   </div>
   <p id="cb-map-feedback" role="status" class="linkage-feedback" hidden></p>
   <div id="cb-map-content" class="linkage-content" tabindex="0"></div>
   <footer class="linkage-footer"><span id="cb-map-footer-summary"></span><div>
    <button type="button" id="cb-map-merge">合并图页工程</button><input id="cb-merge-files" type="file" accept=".json" multiple hidden>
    <button type="button" id="cb-restore-whole" hidden>恢复上次整份 PDF 工程</button>
   </div></footer>
  </div>
 </dialog>`;
}

export function linkagePlaceholder(tab,section,browse){
 if(tab==='control')return {plc:'搜输出位号、指令名称或图页',power:'搜电源、上游开关或图页',protection:'搜保护开关、许可模块或图页'}[section];
 return {devices:browse==='groups'?'搜器件位号、端子或图页':'搜图页、图号或本页位号',wires:'搜信号、位号、端子或原图引用',review:'搜问题、位号或图页'}[tab];
}

export function linkageMetrics(project,identity,audit){
 const stats=audit?.stats;
 const items=[['电路图页',stats?.pages??(project.pages?.length||1)],['跨页接线',stats?.crossConnected??project.wires.filter(w=>w.crossReference&&w.confirmed===true).length],
  ['器件关联',stats?.linkedDevices??identity.groups.filter(g=>g.confirmed).length],
  stats?['I/O 供电关联',stats.moduleSupplyBound]:['待核对关联',identity.groups.filter(g=>g.crossPage&&!g.confirmed).length]];
 return items.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value)}</dd></div>`).join('');
}

function outputStates(output,simulation,running){
 const powered=running&&!!simulation.modules?.[output.id],closed=running&&!!simulation.closed?.[output.id];
 const requested=plcOutputRequested(output,simulation.plcRuleInputs);
 return {powered,closed,request:state(plcRuleState(output,simulation)||(requested?'已接通':'已释放'),requested?'request':'neutral'),
  supply:running?state(powered?'已得电':'未得电',powered?'on':'warn'):state('待运行'),
  path:running?state(closed?'已接通':'断开',closed?'on':'neutral'):state('待运行')};
}

function outputPanel(ctx){
 const {project,query,item,running,simulation,pageName,byId,identity,action,deviceState}=ctx;
 const outputs=project.components.filter(c=>c.type==='plcDO'&&(ctx.filter==='all'||(ctx.filter==='requested'?plcOutputRequested(c,simulation.plcRuleInputs):running&&!simulation.modules?.[c.id]))&&match(query,c.tag,c.description,c.sourceGeometry?.pin,pageName(c.pageId)));
 const output=outputs.find(c=>c.id===item)||outputs[0];
 const outputFilters=filters([['all','全部'],['requested','指令接通'],...(running?[['unpowered','未得电']]:[])],ctx.filter,'输出状态筛选');
 if(!output)return {html:panels(ctx,{title:'PLC 输出',unit:'路',items:[],filters:outputFilters,
  emptyText:query.length?'没有匹配的 PLC 输出。':'当前筛选下没有 PLC 输出。'})};
 const status=outputStates(output,simulation,running),targets=outputControlTargets(project,output,identity);
 const binding=simulation.moduleSupplyBindings?.find(b=>b.component===output.id),sources=[...binding?.positive||[],...binding?.commons||[]].map(id=>byId.get(id)).filter(Boolean);
 const changes=action?.output===output.id?action.changes.map(({id,state})=>({c:byId.get(id),state})).filter(item=>item.c):null;
 const coils=targets.filter(c=>coilTypes.includes(c.type));
 const unstable=running&&(simulation.unstable||simulation.shorts?.length);
 const reason=unstable?'当前仿真有异常，到「待核对」查看。':!running?'运行仿真后可查看供电和输出状态。':plcOutputRequested(output,simulation.plcRuleInputs)&&!status.powered?'指令已接通，模块未得电。可定位供电端或查看外部供电。':
  status.closed&&coils.length&&!coils.some(c=>simulation.energized?.includes(c.id))?'Q 已接通，关联线圈尚未吸合。请核对下游联锁和回线。':'';
 const related=(items)=>`<ul class="linkage-related">${items.map(({c,state:value})=>`<li>
  <div><b>${esc(c.tag)}</b><span>${esc(pageName(c.pageId))} · ${esc(c.sourceName||defs[c.type].name)}</span></div>
  ${state(value,/已吸合|^动作$|^得电$/.test(value)?'on':'neutral')}${locate(c.id,'定位','定位 '+c.tag+' · '+pageName(c.pageId))}</li>`).join('')}</ul>`;
 const items=outputs.map(c=>({id:c.id,title:c.tag,subtitle:pageName(c.pageId)+(c.description?' · '+c.description:''),
  badge:plcOutputRequested(c,simulation.plcRuleInputs)?state('指令接通','request'):running&&!simulation.modules?.[c.id]?state('未得电','warn'):''}));
 const detail=detailTitle(output.tag,pageName(output.pageId)+(output.sourceGeometry?.pin?' · 端子 '+output.sourceGeometry.pin:''))+`
    ${actions(output.plcRule?.enabled?'':command(output.id,output.state?'释放指令':'接通指令',true),locate(output.id,'定位输出'),
      `<button type="button" data-open-plc-rule="${esc(output.id)}">PLC 联动</button>`)}
    <dl class="linkage-readings"><div><dt>${output.plcRule?.enabled?'联动条件':'手动指令'}</dt><dd>${status.request}</dd></div><div><dt>模块供电</dt><dd>${status.supply}</dd></div><div><dt>Q 输出通路</dt><dd>${status.path}</dd></div></dl>
    ${reason?`<p class="linkage-diagnosis">${reason}</p>`:''}
    ${sources.length?`<div class="linkage-actions linkage-supply-pins"><span>供电端与公共端</span>${sources.map(c=>locate(c.id,c.tag)).join('')}</div>`:''}
    ${changes?`<h5>本次指令切换</h5>${changes.length?related(changes):'<p>本次未检测到线圈、触点或负载状态变化。</p>'}`:''}
    <h5>接线关联的器件</h5>
    ${targets.length?related(targets.map(c=>({c,state:running?deviceState(c,simulation):'待运行'}))):'<p>已确认接线中暂未找到关联器件。</p>'}
   `;
 return {html:panels(ctx,{title:'PLC 输出',unit:'路',items,filters:outputFilters,detail:()=>detail})};
}

function powerPanel(ctx){
 const {project,query,pageName,byId}=ctx;
 const items=documentPowerEntries(project).filter(e=>match(query,e.tag,e.breakerTag,pageName(e.pageId),e.voltageV)).map(e=>({
  id:e.id,title:e.tag,subtitle:pageName(e.pageId)+' · '+e.voltageV+' V',
  badge:state(e.enabled?'供电已接通':e.sourceId?'供电已切断':'未配置',e.enabled?'on':'neutral'),e
 }));
 return panels(ctx,{title:'外部供电',unit:'处',items,
  emptyText:query.length?'没有匹配的供电入口。':'当前工程未识别到可唯一定位的外部供电入口。',
  detail:row=>{
   const {e}=row,breaker=byId.get(e.breakerId);
   const supplyAction=e.sourceId?command(e.sourceId,e.enabled?'切断外部供电':'接通外部供电',true):
    `<button type="button" class="linkage-primary" data-add-document-power="${esc(e.id)}">添加仿真供电</button>`;
   return detailTitle(row.title,row.subtitle,row.badge)+
    `<p>上游保护 ${esc(e.breakerTag)} ${breaker?state(breaker.state?'已合闸':'已分闸',breaker.state?'on':'neutral'):''}</p>
     <h5>入口端子</h5><p>${e.ports.map(t=>esc(t.phase+' / '+t.label)).join(' · ')}</p>`+
     actions(supplyAction,locate(e.id,'定位入口'),locate(e.breakerId,'定位上游开关'))+
     (e.sourceId?advanced('供电边界操作',`<button type="button" data-remove-document-power="${esc(e.sourceId)}">移除供电边界</button>`):'');
  }
 });
}

function protectionPanel(ctx){
 const {project,query,pageName,simulation,running}=ctx;
 const categories=[['all','全部'],['breaker','保护开关'],['safety','安全许可']];
 const items=project.components.filter(c=>{
  const model=defs[c.type]?.model;
  const category=model?.poweredSwitch?'safety':c.type==='motorBreaker'||model?.breakerOwner||['breaker','breaker2','breaker3','breaker4'].includes(c.type)?'breaker':'';
  return category&&(ctx.filter==='all'||ctx.filter===category)&&match(query,c.tag,c.description,pageName(c.pageId),defs[c.type].name);
 }).map(c=>{
  const safety=!!defs[c.type]?.model?.poweredSwitch;
  return {id:c.id,title:c.tag,subtitle:pageName(c.pageId)+' · '+defs[c.type].name,safety,c,
   badge:safety?state(c.state?'许可指令已开':'许可指令已关',c.state?'request':'neutral'):
    state(c.faulted?'已脱扣':c.state?'已合闸':'已分闸',c.faulted?'warn':c.state?'on':'neutral')};
 });
 return panels(ctx,{title:'保护与许可',unit:'个',items,filters:filters(categories,ctx.filter,'保护与许可分类'),
  emptyText:query.length?'没有匹配的器件。':'当前筛选下没有保护或许可器件。',
  detail:row=>{
   const {c,safety}=row;
   const supply=running?state(simulation.modules?.[c.id]?'模块已得电':'模块未得电',simulation.modules?.[c.id]?'on':'warn'):state('待运行');
   return detailTitle(row.title,row.subtitle,row.badge)+(safety?`<p>供电状态 ${supply}</p>`:'')+
    actions(command(c.id,safety?(c.state?'模拟未许可':'模拟许可'):(c.state?'分闸':'合闸'),true),locate(c.id,'定位器件'));
  }
 });
}

function panels(ctx,{title,unit='条',items,detail,filters='',emptyText='没有匹配结果。',extra=''}){
 const active=items.find(row=>row.id===ctx.item)||items[0];
 const list=items.map(row=>`<li><button type="button" data-linkage-item="${esc(row.id)}" data-map-key="item:${esc(row.id)}" aria-pressed="${row===active}">
  <span class="linkage-entry-copy"><strong>${esc(row.title)}</strong>${row.subtitle?`<small>${esc(row.subtitle)}</small>`:''}</span>${row.badge||''}</button></li>`).join('');
 return `<div class="linkage-view-heading"><h3>${esc(title)}</h3><span class="linkage-count" role="status">${items.length} ${unit}</span></div>
  ${filters}
  ${active?`<div class="linkage-split">
   <section class="linkage-split-list" aria-label="${esc(title)}列表" data-map-scroll="list"><ul>${list}</ul></section>
   <section class="linkage-split-detail" aria-label="${esc(title)}详情" data-map-scroll="detail">
    <button type="button" class="linkage-mobile-back" data-linkage-back>返回列表</button>
    ${detail(active)}
   </section>
  </div>`:empty(emptyText)}
  ${extra}`;
}

function filters(options,current,label,attribute='filter'){
 return `<nav class="linkage-segments" aria-label="${esc(label)}">${options.map(([id,text])=>
  `<button type="button" data-linkage-${attribute}="${id}" data-map-key="${attribute}:${id}" aria-pressed="${id===current}">${esc(text)}</button>`
 ).join('')}</nav>`;
}

function detailTitle(title,info='',badge=''){
 return `<header class="linkage-record-heading"><div><h4 tabindex="-1" data-linkage-detail-heading>${esc(title)}</h4>${info?`<p>${esc(info)}</p>`:''}</div>${badge}</header>`;
}
const primary=(button)=>button.replace('type="button"','type="button" class="linkage-primary"');
const openView=(tab,subview,id,query,label,filter='')=>`<button type="button" data-linkage-to="${tab}" data-linkage-subview="${subview}" data-linkage-target="${esc(id)}" data-linkage-query="${esc(query)}" data-linkage-status="${esc(filter)}">${esc(label)}</button>`;
const actions=(...buttons)=>`<div class="linkage-actions linkage-detail-actions">${buttons.join('')}</div>`;
const advanced=(summary,body)=>`<details class="linkage-more" data-map-details><summary>${esc(summary)}</summary>${body}</details>`;
const reviewPage=(id)=>`<button type="button" data-review-page="${esc(id)}">启用该页已核对接线</button>`;
function stateMatches(filter,confirmed){
 return filter==='all'||(filter==='confirmed'?confirmed:!confirmed);
}
const wireStatus=w=>w.confirmed===true?state('已接通','on'):state('待确认','warn');
const groupStatus=g=>g.conflict?state('类型冲突','warn'):g.confirmed?state('已关联','on'):state('待核对','warn');

function sheetPanel(ctx){
 const {project,query,identity,byId,pageName}=ctx;
 const components=new Map(),pageWires=new Map(),pending=new Map(),groupsByPage=new Map();
 for(const c of project.components){if(!components.has(c.pageId))components.set(c.pageId,[]);components.get(c.pageId).push(c);}
 for(const wire of project.wires){
  if(wire.crossReference){
   const pageIds=new Set([byId.get(wire.from.component)?.pageId,byId.get(wire.to.component)?.pageId]);
   for(const id of pageIds){if(!pageWires.has(id))pageWires.set(id,[]);pageWires.get(id).push(wire);}
  }else if(wire.confirmed===false&&!wire.simulationOnly)pending.set(wire.pageId,(pending.get(wire.pageId)||0)+1);
 }
 for(const group of identity.groups.filter(g=>g.crossPage))for(const id of group.pages){
  if(!groupsByPage.has(id))groupsByPage.set(id,[]);
  groupsByPage.get(id).push(group);
 }
 const items=(project.pages||[]).filter(page=>
  (ctx.filter==='all'||(pending.get(page.id)||0)>0)&&(
   match(query,page.name,page.source?.drawingTitle,'PDF'+(page.source?.page||''))||
   components.get(page.id)?.some(c=>match(query,c.tag,c.description))||
   pageWires.get(page.id)?.some(w=>match(query,w.crossReference.signal,w.crossReference.fromRef,w.crossReference.toRef))
  )).map(page=>({id:page.id,title:page.name,subtitle:page.source?.drawingTitle,badge:pending.has(page.id)?state(pending.get(page.id)+' 条待核对','warn'):'',page}));
 return panels(ctx,{title:'电路图页',unit:'页',items,
  filters:filters([['all','全部图页'],['pending','有待确认线路']],ctx.filter,'图页筛选'),
  emptyText:query.length?'没有匹配的图页。':ctx.filter==='pending'?'当前没有图页含待确认线路。':'当前未载入多图页工程。',
  detail:row=>{
   const {page}=row,links=pageWires.get(page.id)||[],groups=groupsByPage.get(page.id)||[];
   const matching=ctx.query.length?(components.get(page.id)||[]).filter(c=>c.type!=='junction'&&match(query,c.tag,c.description)):[];
   return detailTitle(page.name,page.source?.drawingTitle,row.badge)+
    actions(primary(pageLink(page.id,'打开图页')),links.length?openView('wires','','',page.name,'查看该页接线'):'',groups.length?openView('devices','groups','',page.name,'查看该页器件关联'):'')+
    `<dl class="linkage-readings"><div><dt>跨页接线</dt><dd>${links.length} 条</dd></div><div><dt>跨页器件</dt><dd>${groups.length} 组</dd></div><div><dt>页内待确认</dt><dd>${pending.get(page.id)||0} 条</dd></div></dl>`+
    (matching.length?`<h5>本页匹配的器件</h5><ul class="linkage-related">${matching.map(c=>
     `<li><div><b>${esc(c.tag)}</b><span>${esc(defs[c.type].name)}</span></div>${locate(c.id,'定位','定位 '+c.tag+' · '+pageName(c.pageId))}</li>`).join('')}</ul>`:'')+
    (pending.has(page.id)?advanced('页内接线操作',reviewPage(page.id)):'');
  }
 });
}

function identityPanel(ctx){
 const {query,pageName,identity}=ctx;
 const items=identity.groups.filter(g=>g.crossPage&&stateMatches(ctx.filter,g.confirmed)&&g.members.some(c=>
  match(query,c.tag,c.installation,c.location,pageName(c.pageId),defs[c.type].name,...terminalDescriptors(c).map(t=>t.number))
 )).map(g=>({id:g.signature,title:g.members[0].tag,subtitle:`${g.pages.length} 页 · ${g.members.length} 处符号`,badge:groupStatus(g),g}));
 return panels(ctx,{title:'跨页器件',unit:'组',items,
  filters:filters([['all','全部器件'],['confirmed','已关联'],['pending','待核对']],ctx.filter,'器件状态筛选'),
  emptyText:query.length?'没有匹配的跨页器件。':'当前筛选下没有跨页器件。',
  detail:row=>{
   const {g}=row,first=g.members[0],location=[first.installation,first.location].filter(Boolean).join(' / ');
   const button=`<button type="button" data-map-group="${esc(g.signature)}" data-map-operation="${g.confirmed?'unlink':'confirm'}">${g.confirmed?'解除跨页关联':'确认同一器件 / 端子排'}</button>`;
   const members=g.members.map(c=>{
    const terminals=terminalDescriptors(c);
    const printed=terminals.map(t=>`<span class="linkage-pin" title="${t.known?'明确编号':'该端子按原图保持独立'}">${esc(t.number||'未编号')}${t.level!=='1'?' / 层'+esc(t.level):''}</span>`).join('');
    return `<li><div><b>${esc(pageName(c.pageId))}</b><span>${esc(defs[c.type].name)}</span>${printed?`<div class="linkage-pin-list">${printed}</div>`:''}</div>${locate(c.id,'定位器件','定位 '+c.tag+' · '+pageName(c.pageId))}</li>`;
   }).join('');
   return detailTitle(row.title,[row.subtitle,location].filter(Boolean).join(' · '),row.badge)+
    `<h5>所在图页与端子</h5><ul class="linkage-related">${members}</ul>`+
    (g.conflict?`<p class="linkage-diagnosis">请核对同位号器件的类型和位置。</p>`:g.confirmed?advanced('器件关联操作',button):actions(primary(button)));
  }
 });
}

function devicesPanel(ctx){
 return filters([['pages','电路图页'],['groups','跨页器件']],ctx.browse,'图页与器件分类','browse')+
  (ctx.browse==='groups'?identityPanel(ctx):sheetPanel(ctx));
}

function wireCatalog({project,byId,pageName}){
 const pin=(c,id)=>c?.sourceGeometry?.ports?.find(p=>p.id===id)?.label||defs[c?.type]?.ports.find(p=>p[0]===id)?.[3]||id;
 const endpoint=(e,page,ref)=>{
  const c=byId.get(e.component);
  return {title:c?pageName(c.pageId):'PDF '+page,ref,tag:c?.tag,label:pin(c,e.port),id:e.component};
 };
 return project.wires.filter(w=>w.crossReference).map(w=>{
  const r=w.crossReference,from=endpoint(w.from,r.fromPage,r.fromRef),to=endpoint(w.to,r.toPage,r.toRef);
  const refs=[from.ref,to.ref].filter(Boolean).join(' · ');
  const title=r.signal&&!r.signal.startsWith('未标名')?r.signal:refs||'跨页引用';
  return {id:w.id,title,subtitle:`PDF ${r.fromPage} · PDF ${r.toPage}`,badge:wireStatus(w),w,r,from,to};
 });
}

function wiresPanel(ctx){
 const {query}=ctx;
 const items=wireCatalog(ctx).filter(({w,r,from,to})=>
  stateMatches(ctx.filter,w.confirmed===true)&&match(query,r.signal,'PDF'+r.fromPage,'PDF'+r.toPage,...Object.values(from),...Object.values(to))
 );
 const end=(e,role)=>`<div class="linkage-endpoint"><span>${role}</span><b>${esc(e.title)}</b>
  <dl><div><dt>原图引用</dt><dd>${esc(e.ref||'—')}</dd></div>${e.tag&&e.tag!==e.ref?`<div><dt>位号</dt><dd>${esc(e.tag)}</dd></div>`:''}
  ${e.label&&e.label!==e.tag&&e.label!==e.ref?`<div><dt>端子</dt><dd>${esc(e.label)}</dd></div>`:''}</dl>
  ${primary(locate(e.id,'查看'+role+'原图','查看'+role+'原图 · '+e.title))}</div>`;
 return panels(ctx,{title:'跨页接线',items,
  filters:filters([['all','全部'],['confirmed','已接通'],['pending','待确认']],ctx.filter,'接线状态筛选'),
  emptyText:query.length?'没有匹配的跨页接线。':ctx.filter==='pending'?'没有待确认的跨页接线。':'当前筛选下没有跨页接线。',
  detail:row=>{
   const button=`<button type="button" data-cross-wire="${esc(row.id)}" data-map-key="wire:${esc(row.id)}">${row.w.confirmed?'解除此跨页连接':'确认此跨页连接'}</button>`;
   return detailTitle(row.title,row.subtitle,row.badge)+`<div class="linkage-wire-ends">${end(row.from,'起点')}${end(row.to,'终点')}</div>`+
    (row.w.confirmed?advanced('接线操作',button):actions(primary(button)));
  }
 });
}

function reviewPanel(ctx){
 const {project,audit,identity,simulation,query,byId,pageName,running}=ctx,stats=audit?.stats;
 const categories=[['all','全部'],['wire','接线与引用'],['device','器件与端子'],['power','供电与通断']];
 const review=[];
 const add=(kind,id,title,subtitle,detail,action='')=>review.push({kind,id,title,subtitle,detail,action,badge:state(categories.find(([key])=>key===kind)[1],kind==='power'?'warn':'neutral')});
 if(simulation.unstable)add('power','simulation','通断状态未稳定','仿真状态','当前开关与反馈组合的通断状态未能稳定。');
 for(const id of simulation.shorts||[]){
  const c=byId.get(id);
  if(c)add('power','short:'+id,c.tag,pageName(c.pageId),'电源短接或独立理想源并联，相关负载停止得电判定。',locate(id,'定位电源'));
 }
 for(const row of wireCatalog(ctx).filter(row=>row.w.confirmed!==true))
  add('wire','wire:'+row.id,row.title,row.subtitle,'跨页接线尚待确认。',openView('wires','',row.id,'','查看接线','pending'));
 const localPending=new Map();
 for(const w of project.wires)if(w.confirmed===false&&!w.crossReference&&!w.simulationOnly&&w.pageId)localPending.set(w.pageId,(localPending.get(w.pageId)||0)+1);
 for(const [id,count] of localPending)add('wire','sheet:'+id,pageName(id),count+' 条页内线路待确认','对照原图检查这一页的待确认线路。',openView('devices','pages',id,'','查看图页','pending'));
 for(const [index,item] of (project.documentRecognition?.audit?.unresolved||[]).entries()){
  const id=project.pages.find(p=>p.source?.page===item.page)?.id;
  add('wire','reference:'+index,item.ref.signal||item.ref.text,'PDF '+item.page+' · 未配对的跨页引用',item.reason,id?pageLink(id,'打开图页'):'');
 }
 for(const g of identity.groups.filter(g=>g.crossPage&&!g.confirmed)){
  const note=audit?.issues.find(i=>i.kind==='device-identity'&&g.members.some(c=>c.id===i.component));
  add('device','group:'+g.signature,g.members[0].tag,g.pages.map(pageName).join(' · '),note?.message||(g.conflict?'同位号器件存在类型或参数冲突。':'跨页器件身份尚待确认。'),
   openView('devices','groups',g.signature,'','查看关联','pending'));
 }
 const duplicates=new Set();
 const issues=[...(audit?.issues||[]).filter(i=>i.kind!=='device-identity'),...identity.issues.filter(i=>!['pending','type-conflict'].includes(i.kind))];
 for(const [index,i] of issues.entries()){
  if(duplicates.has(i.message))continue;
  duplicates.add(i.message);
  const c=byId.get(i.component),pageId=c?.pageId||i.pageId;
  add(/supply|upstream/.test(i.kind)?'power':'device','issue:'+index,c?.tag||'器件与端子',pageId?pageName(pageId):'',i.message,
   c?locate(c.id,'定位器件'):pageId?pageLink(pageId,'打开图页'):'');
 }
 const items=review.filter(item=>(ctx.filter==='all'||item.kind===ctx.filter)&&match(query,item.title,item.subtitle,item.detail));
 const extra=stats?`<section class="linkage-recognition"><strong>识别补查</strong><span>${stats.unclassified} 处未分类图形</span><span>${stats.untyped} 条未关联文字</span>${stats.failed?`<span>${stats.failed} 页识别失败</span>`:''}</section>`:'';
 return panels(ctx,{title:'待核对',unit:'项',items,extra,
  filters:filters(categories.map(([id,text])=>[id,`${text} ${id==='all'?review.length:review.filter(item=>item.kind===id).length}`]),ctx.filter,'核对类别'),
  emptyText:query.length?'没有匹配的核对项。':ctx.filter==='all'?'当前没有可定位的接线、器件或通断问题。':'该类别当前没有核对项。',
  detail:row=>detailTitle(row.title,row.subtitle,row.badge)+`<p class="linkage-review-text">${esc(row.detail)}</p>`+
   (row.action?actions(primary(row.action)):'')+
   (!running&&row.kind==='power'?'<p class="linkage-note">供电与通断按当前开关状态核算。</p>':'')
 });
}

export function renderLinkage(state){
 const {project,tab,section,running}=state;
 const canRun=!project.documentRecognition||!!project.pages?.length;
 const pageById=new Map((project.pages||[]).map(p=>[p.id,p]));
 const byId=new Map(project.components.map(c=>[c.id,c]));
 const ctx={filter:'all',browse:'pages',...state,byId,pageName:id=>pageById.get(id)?.name||(id?'图页':'当前图页'),query:state.query.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean)};
 if(tab==='devices')return {html:devicesPanel(ctx)};
 if(tab==='wires')return {html:wiresPanel(ctx)};
 if(tab==='review')return {html:reviewPanel(ctx)};
 const panel=section==='plc'?outputPanel(ctx):{html:section==='power'?powerPanel(ctx):protectionPanel(ctx)};
 return {...panel,html:`<div class="linkage-control-grid"><aside class="linkage-control-rail">
  <div class="linkage-run"><b>${running?'仿真运行中':'仿真未运行'}</b>
   <button type="button" class="${running?'':'linkage-primary'}" data-linkage-run data-map-key="run" ${canRun?'':'disabled'}>${running?'停止仿真':'运行仿真'}</button></div>
  <nav aria-label="电路控制分类">${sections.map(([id,label])=>`<button type="button" data-linkage-section="${id}" data-map-key="section:${id}" aria-pressed="${section===id}">${label}</button>`).join('')}</nav>
 </aside><section class="linkage-control-main">${panel.html}</section></div>`};
}
