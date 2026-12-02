import {carryPlcRules,plcInputPort,plcOutputRequested,plcRuleState} from './plc-rules.js?v=plc-rules-v1';
import {mountSheetDevicePanel} from './sheet-device-panel.js?v=public-generic-symbols-v2';
import {sheetArrowIndexes} from './sheet-arrow-index.js?v=public-generic-symbols-v2';
import {wireKinds,wireLabels} from './wire-colors.js?v=public-generic-symbols-v2';
import {sheetToolbar,sheetZoomControls,sheetFinder,sheetSearch,sheetSearchResults,sheetFit,sheetLocations,sheetLocationResults} from './sheet-reading.js?v=public-generic-symbols-v2';
import {relatedCircuitLocations} from './sheet-navigation.js?v=public-generic-symbols-v2';
import {linkageMarkup,linkagePlaceholder,linkageMetrics,renderLinkage} from './linkage-panel.js?v=public-generic-symbols-v2';
import {drawingCatalog,drawingCatalogById,catalogMatches,catalogPriority,applyDrawingPreset} from './drawing-catalog.js?v=pdf-library-v2';
import {SECTION_REVISION,partitionDocument,restoreDocumentSections,allDocumentPages} from './document-sections.js?v=page-sections-v1';
import {mountReferenceLibrary} from './document-reference-ui.js?v=public-generic-symbols-v2';
import {systems,buildOverview,overviewComponent,overviewVisibleTiles} from './circuit-overview.js?v=public-generic-symbols-v2';
import {bindSourceLabels} from './source-labels.js?v=wire-labels-v1';
import {addDocumentPower,removeDocumentPower} from './document-power.js?v=public-generic-symbols-v2';
import {coilControlRoute,outputControlTargets,addCoilControlDemo,removeCoilControlDemo} from './control-route.js?v=public-generic-symbols-v2';
import {findLinkageRepairs,findOffsetCableRepairs,findShieldOutlineRepairs,findProximityRepairs} from './document-linkage-repair.js?v=public-generic-symbols-v2';
import {RECOGNITION_REVISION} from './document-network.js?v=public-generic-symbols-v2';
import {documentLinkageAudit,documentSupplyPlan} from './document-linkage.js?v=public-generic-symbols-v2';
import {refreshRecognizedPage,refreshRecognizedDocument,repairRecognizedLinks,repairRecognizedSheetWiring} from './recognition-refresh.js?v=public-generic-symbols-v2';
import {FEEDBACK_REVISION,supplementFeedback} from './feedback-supplement.js?v=public-generic-symbols-v2';
import {originalPageBackground,originalPageTitles,originalDocumentSections,originalFeedbackRecord} from './document-background.js?v=public-generic-symbols-v2';
import {analyzeProjectIdentity,confirmIdentityGroup,unlinkIdentityGroup,mergePageProjects,terminalDescriptors,family,thermalTripped} from './project-identity.js?v=public-generic-symbols-v2';
import {sourceComponentSvg,sourcePageLabelSvg,sheetDesignators} from './source-layout.js?v=force-coils-v1';
import {materializeCandidate} from './device-assembly.js';
import {transferStore} from './trace-transfer.js?v=public-generic-symbols-v2';
import {catalog,defs,symbolArt,portPosition,defaultComponent,coilTypes,loadTypes,referenceTypes,manualTypes,momentaryTypes,node} from './symbols.js?v=public-generic-symbols-v2';
import {canForceCoil,evaluateCircuit,validateProject} from './circuit-solver.js?v=public-generic-symbols-v2';
import {windStatus} from './wind-safety-symbols.js?v=generic-release-v1';
import {examples,selfLatch} from './circuit-examples.js?v=public-generic-symbols-v2';
const root=document.getElementById('builder-root'),$=s=>root.querySelector(s),E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paletteFamilies=[
 {id:'terminal',name:'独立端子排',parameter:'位数',control:'端子排位数',action:'放置端子排',defaultType:'terminalStrip3',genericOnly:true,
  types:Array.from({length:8},(_,i)=>['terminalStrip'+(i+2),(i+2)+' 位'])},
 {id:'pcb',name:'可插拔板端接线件',parameter:'针数',control:'板端接线件针数',action:'放置接线件',
  types:[2,3,12,15,16,20].map(n=>['pcbPlug'+n,n+' 针'])},
 {id:'distribution',name:'大电流分线块',parameter:'出线数',control:'分线块出线数',
  types:[6,15].map(n=>['distribution'+n,'1 进 '+n+' 出'])},
 {id:'bridge',name:'端子跨接桥',parameter:'位数',control:'跨接桥位数',
  types:[['bridge2','2 位'],['bridge3','3 位'],['jumper','4 位'],['bridge5','5 位']]},
 {id:'comb',name:'三相馈电汇流排',parameter:'组数',control:'汇流排组数',
  types:[3,4].map(n=>['combBus'+n,n+' 组'])},
 {id:'linked',name:'内部跨接端子',parameter:'层数',control:'内部跨接端子层数',
  types:[['terminal2PV','2 层（四线）'],['terminal3PV','3 层（六线）']]},
 {id:'pe',name:'跨接PE端子',parameter:'层数',control:'跨接 PE 端子层数',
  types:[['terminal2PE','2 层（四线）'],['terminal3PE','3 层（六线）']]},
].map(family=>{
 const labels=new Map(family.types);
 const models=family.genericOnly?[]:drawingCatalog.filter(d=>labels.has(d.type));
 return {...family,group:defs[family.types[0][0]].group,
  symbols:family.types.map(([type,label])=>({id:type,type,label})),
  models:models.map(d=>{
   const multiple=models.filter(other=>other.type===d.type).length>1;
   return {id:d.id,type:d.type,label:labels.get(d.type),modelLabel:multiple?d.model:'',preset:d};
  }),
 };
});
const symbolModules=new Map(paletteFamilies.flatMap(family=>family.symbols.map(variant=>[variant.id,{family,variant}])));
const drawingModules=new Map(paletteFamilies.flatMap(family=>family.models.map(variant=>[variant.id,{family,variant}])));
const paletteSelections=new Map();
const drawingEntryCount=drawingCatalog.length-drawingModules.size+paletteFamilies.filter(family=>family.models.length).length;
const genericEntryCount=catalog.length-symbolModules.size+paletteFamilies.length;
root.innerHTML=`<div class="builder"><aside class="builder-palette"><h2>元件符号库</h2><input id="cb-search" type="search" placeholder="元件名称、类型" aria-label="搜索元器件"><select id="cb-library-scope" aria-label="元器件库分类" ${drawingEntryCount?'':'hidden'}><option value="all">全部元器件</option><option value="drawing">图纸器件 · ${drawingEntryCount}</option><option value="generic">通用符号 · ${genericEntryCount}</option></select><p class="palette-count" id="cb-library-count" role="status"></p><div id="cb-palette"></div></aside><section class="builder-main"><div class="builder-toolbar"><button id="cb-library" class="builder-mobile-btn">元件库</button><button data-tool="select" aria-pressed="true">选择</button><button data-tool="wire">接线 W</button><button data-tool="pan">平移</button><button id="cb-undo" aria-label="撤销">↶</button><button id="cb-redo" aria-label="重做">↷</button><button id="cb-rotate">旋转 R</button><button id="cb-delete">删除</button><span class="spacer"></span><button id="cb-zoom-out" aria-label="缩小画布">−</button><button id="cb-zoom-in" aria-label="放大画布">＋</button><button id="cb-fit">全图</button><button id="cb-review-page" hidden>启用本页识别接线</button><button id="cb-supplement-feedback" hidden>补全本页反馈接线</button><button id="cb-refresh-document" hidden title="用已保存原PDF重建识别工程；当前版本自动备份并可撤销">更新整份识别</button><button id="cb-refresh-recognition" hidden>更新本页识别接线</button><button type="button" data-sheet-device-toggle data-single-page aria-expanded="false" aria-controls="cb-sheet-device-panel" hidden>本页元件</button><button id="cb-run" class="primary run">■ 停止仿真</button><button id="cb-props" aria-expanded="false" class="builder-mobile-btn">属性</button></div><div class="builder-projectbar"><input id="cb-name" aria-label="电路工程名称"><select id="cb-example" aria-label="载入教学回路"><option value="">教学回路…</option>${examples.map(e=>`<option value="${e.id}">${e.name}</option>`).join('')}</select><button id="cb-new">新建</button><button id="cb-map">多图纸联动</button><select id="cb-pages" aria-label="定位图页" hidden></select><span id="cb-mode" class="mode-label"></span><span id="cb-count" class="builder-status-count"></span><span id="cb-bg-tools" hidden><button id="cb-bg-toggle">隐藏底图</button><label>底图 <input id="cb-bg-opacity" type="range" min="0" max="1" step=".05" value=".65" aria-label="底图透明度"></label></span></div><div id="cb-page-notice" class="builder-page-notice" hidden></div><div id="cb-warnings" class="builder-warnings" role="status" hidden></div><div id="cb-plc-activity" class="builder-page-notice" hidden></div><div id="cb-coil-forces" class="builder-coil-forces" hidden><span role="status"></span><button type="button" data-clear-coil-forces>全部恢复线路控制</button></div><div class="builder-canvas-wrap"><svg id="cb-canvas" class="builder-canvas" aria-label="可编辑及运行的电气原理图" xmlns="http://www.w3.org/2000/svg"></svg><div class="builder-legend" aria-label="线色图例">${Object.entries(wireLabels).map(([role,label])=>`<span><i class="wire-key kind-${role}"></i>${E(label)}</span>`).join('')}<span><i class="off"></i>未分类</span><span class="wire-legend-state">加粗显示供电或回流路径</span></div></div><div id="cb-hint" class="builder-hint" role="status"></div></section><aside class="builder-inspector"><div class="builder-panel-heading"><h2>元件与操作</h2><button id="cb-close-props" class="builder-panel-close" aria-label="收起元件与操作面板">收起 ×</button></div><div id="cb-control-route" class="builder-control-route"></div><div id="cb-selection"></div><div id="cb-state" class="builder-live" aria-live="polite"></div><div id="cb-related" class="builder-related"></div><div class="builder-file-actions"><button id="cb-export">导出电路</button><label class="button" for="cb-import">导入电路</label><input id="cb-import" type="file" accept=".json" hidden></div><p class="builder-empty-note">${catalog.length} 种元件与接口符号。符号、端子、接线与动作关联。PLC为手动输入输出边界；保护脱扣由你触发，不计算电压电流和保护曲线。</p></aside></div>`;
root.insertAdjacentHTML('beforeend',linkageMarkup()+sheetFinder()+sheetLocations()+`
 <dialog id="cb-plc-rule" class="sheet-finder plc-rule-dialog" aria-labelledby="cb-plc-rule-title">
  <form>
   <div class="sheet-finder-header"><div><h2 id="cb-plc-rule-title">PLC 联动</h2><p id="cb-plc-rule-output"></p></div>
    <button type="button" id="cb-plc-rule-close">关闭</button>
   </div>
   <label for="cb-plc-rule-input">输入通道</label>
   <select id="cb-plc-rule-input" required></select>
   <label for="cb-plc-rule-condition">接通条件</label>
   <select id="cb-plc-rule-condition"><option value="1">输入为 1 时接通</option><option value="0">输入为 0 时接通</option></select>
   <p class="plc-rule-note">规则仅用于仿真。输入不可用或输出模块失电时，Q 保持断开。</p>
   <div class="plc-rule-actions"><button type="submit" class="primary">保存并启用</button><button type="button" id="cb-plc-rule-manual">恢复手动</button></div>
  </form>
 </dialog>`);
$('.builder-projectbar').insertAdjacentHTML('afterend',sheetToolbar());
$('.sheet-controls').insertAdjacentHTML('beforeend',sheetZoomControls());
const svg=$('#cb-canvas'),wrap=$('.builder-canvas-wrap');
let project=selfLatch(),selected={kind:'component',id:'SB1'},tool='select',running=true,result={},runtime={},camera={x:0,y:0,scale:1},pending=null,bends=[],cursor=null,undo=[],redo=[],gesture=null,spacePress=null,lastFrame=0,lastSignature='',saveTimer,visible=true;
let sheetView='overlay',sheetFocus=true,sheetPlacement='page',hdSheetTimer,hdSheetBackground=null;
let paintedSheetBackground=null,paintedSheetImage=null,originalPageRequest=0;
let locationChoices=null,jumpDocument=null,pendingSheetPress=null;
const jumpHistory=[],sheetDoubleClickMs=360;
let visibleArrowIndexes=[],arrowHighlight=null;
try{const raw=localStorage.getItem('circuit-builder-v1');if(raw){const saved=JSON.parse(raw);validateProject(saved);project=saved;selected=null;running=false;}}catch(e){console.warn('忽略不兼容的本机电路工程',e.message);}
let overviewModel=null,overviewFocusedPage=null,overviewMetadataBusy=false,overviewBackgroundVisible=true,overviewBackgroundQueue=Promise.resolve();const overviewBackgrounds=new Map(),overviewBackgroundPending=new Set(),overviewBackgroundFailures=new Set();
$('#cb-map').insertAdjacentHTML('afterend','<button id="cb-map-return" hidden>返回联动面板</button><button id="cb-overview" hidden>电路总图</button><button id="cb-overview-filters" class="builder-mobile-btn" hidden>系统筛选</button>');
$('.builder-canvas-wrap').insertAdjacentHTML('beforeend','<div class="overview-legend"><span><i></i>跨页接线汇总</span><span><i class="identity"></i>同器件联动</span><span>放大查看元件与端子</span></div>');
$('.builder-palette').insertAdjacentHTML('afterend',`<aside class="overview-sidebar" hidden><div class="overview-heading"><h2>电路总图</h2><button id="ov-close-filters" aria-label="收起系统筛选">收起 ×</button></div><label>筛选系统<select id="ov-system" aria-label="筛选系统"></select></label><input id="ov-search" type="search" aria-label="搜索总图位号或图页" placeholder="位号、图号或名称"><label class="overview-check"><input id="ov-related" type="checkbox" checked>显示直接关联图页</label><div class="overview-actions"><button id="ov-clear">显示全部</button><button id="ov-background">隐藏总图底图</button></div><p id="ov-stats" role="status"></p><p id="ov-progress">按图纸文字和已识别标签自动分组，可调整归类。</p><div id="ov-page-list"></div><details id="ov-meta"><summary id="ov-current">图页归类</summary><label>系统<select id="ov-page-system" aria-label="当前图页系统"></select></label><label>名称<input id="ov-page-title" maxlength="120" aria-label="当前图页名称" placeholder="可填写准确的系统名称"></label><button id="ov-save-meta">保存归类</button><button id="ov-open-page">进入单页编辑</button></details></aside>`);
const sheetDevices=mountSheetDevicePanel(root,wrap,{
 getContext(){
  if(!visible)return null;
  const sheet=activeSheet(),single=!project.documentRecognition&&project.pageRecognition;
  if(!sheet&&!single)return null;
  const devices=sheet?project.components.filter(c=>c.pageId===sheet.id):project.components;
  const label=sheet?.source?.sheet?'图号 '+sheet.source.sheet:sheet?.name||'PDF '+single.page;
  return {scope:sheet||single,sheet,project,devices,label,running,result,selected:selected?.kind==='component'?selected.id:null};
 },
 getState:componentState,
 getSuppressed:()=>new Set(documentSupplyPlan(project).suppressed.map(entry=>entry.component)),
 locate:focus,
 related:showRelatedLocations,
 operate:(id,action,pressed)=>{
  const c=comp(id);
  if(!c)return;
  if(action==='plc-rule'){openPlcRule(c.id);return;}
  if(!running)return;
  if(action==='coil-force'||action==='coil-auto')setCoilForce(c,action==='coil-force');
  else if(action.startsWith('fuse-'))toggleFusePole(c.id,Number(action.slice(5)));
  else if(action==='plc-on'||action==='plc-off'){
   if(c.type==='plcDO'&&!!c.state!==(action==='plc-on'))operate(c.id);
  }else operate(c.id,action,pressed);
 },
});
let mapReturn=null;
const referenceLibrary=mountReferenceLibrary(root,{getProject:()=>project,movePage:moveDocumentPage,openCircuit:showDocumentPage});
function clone(){return structuredClone(project);}
function remember(){undo.push(clone());if(undo.length>(project.documentRecognition?10:60))undo.shift();redo=[];$('#cb-undo').disabled=false;$('#cb-redo').disabled=true;}
let wholeSaveQueue=Promise.resolve();
function persist(){clearTimeout(saveTimer);try{const copy=clone();for(const c of copy.components)if(momentaryTypes.includes(c.type))c.state=false;if(copy.documentRecognition){delete copy.background;wholeSaveQueue=wholeSaveQueue.catch(()=>{}).then(()=>transferStore('put','active-document-project',copy)).catch(()=>hint('整份工程保存失败，请导出备份'));localStorage.setItem('circuit-builder-document-key','active-document-project');}else{localStorage.removeItem('circuit-builder-document-key');localStorage.setItem('circuit-builder-v1',JSON.stringify(copy));}}catch(e){hint('本机保存失败，请导出工程备份');}}
function hint(text){$('#cb-hint').textContent=text;}
function solve(){identityCache=analyzeProjectIdentity(project);result=evaluateCircuit(project,runtime,performance.now(),{forcedCoilIds:runtime.forcedCoilIds});runtime=result;}
function setRunning(value){if(!value)sheetDevices.release();lastPlcAction=null;running=value;pending=null;bends=[];for(const c of project.components)if(momentaryTypes.includes(c.type))c.state=false;runtime={};if(value)solve();else result={};renderAll();hint(project.traceDraft?'原图底图已保留；橙线为未确认候选，不参与通断。确认元件和端子后，运行观察逻辑。':value?'运行中：操作开关和输出，观察触点与反馈。':'编辑中：从左侧放置元件，点击端子接线；选择元件后可拖动。');persist();}
function baseModeUi(){$('#cb-refresh-document').hidden=!project.documentRecognition;$('#cb-refresh-recognition').hidden=!project.pageRecognition||!!project.documentRecognition||!project.background?.source?.page;root.classList.toggle('whole-project',!!project.documentRecognition);$('#cb-pages').hidden=!project.pages?.length;$('#cb-pages').setAttribute('aria-label',project.documentRecognition?'定位仿真电路图':'定位图页');$('#cb-pages').innerHTML='<option value="">定位图页…</option>'+(project.pages||[]).map(p=>`<option value="${E(p.id)}">${E(p.name)}</option>`).join('');$('#cb-page-notice').hidden=!project.pageRecognition;if(project.pageRecognition?.mode==='signal-wiring')$('#cb-page-notice').textContent='信号接线识别：通道和传感器内部电路未推断，不模拟压力、温度或模拟量数值。';else if(project.pageRecognition)$('#cb-page-notice').textContent=`已自动连接 ${project.wires.filter(w=>!w.simulationOnly&&w.confirmed===true).length} 条原图线路；${project.wires.filter(w=>!w.simulationOnly&&w.confirmed===false).length} 条待核对。${project.wires.filter(w=>w.simulationOnly).length} 条模块公共端连接为通断仿真补充。`; $('#cb-review-page').hidden=!project.pageRecognition||!project.wires.some(w=>!w.simulationOnly&&w.confirmed===false);$('#cb-review-page').textContent=project.wires.some(w=>!w.simulationOnly&&w.confirmed===false)?(project.pageRecognition?.mode==='signal-wiring'?'启用本页信号接线':'启用本页识别接线'):'本页线路已启用';svg.dataset.tool=tool;svg.dataset.running=running;$('#cb-run').textContent=running?'■ 停止仿真':'▶ 运行仿真';$('#cb-mode').textContent=running?'运行 · 可操作按钮和开关':tool==='wire'?'接线 · 端子 → 端子':'编辑 · 拖动元件';$$('[data-tool]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tool===tool));$('#cb-count').textContent=`${project.components.length} 个元件 · ${project.wires.length} 条导线`;$('#cb-name').value=project.name;$('#cb-bg-tools').hidden=!project.background;if(project.background){$('#cb-bg-toggle').textContent=project.background.visible===false?'显示底图':'隐藏底图';$('#cb-bg-opacity').value=project.background.opacity??.65;}$('#cb-undo').disabled=!undo.length;$('#cb-redo').disabled=!redo.length;if(project.documentRecognition){const d=project.documentRecognition;$('#cb-pages').value=d.activePage||'';$('#cb-page-notice').hidden=false;$('#cb-page-notice').textContent=(()=>{const a=documentLinkageAudit(project).stats;return `多图纸联动：${a.crossConnected}条跨页接线 · ${a.linkedDevices}组器件已关联 · ${a.pendingDevices}组器件及${a.unresolvedReferences}条引用待核对。切换图页保留运行状态。`;})();$('#cb-review-page').hidden=!project.wires.some(w=>w.pageId===d.activePage&&!w.simulationOnly&&w.confirmed===false);$('#cb-review-page').textContent='启用当前页已核对接线';}}
function modeUi(){baseModeUi();updateMapReturn();updateSheetUi();$('#cb-supplement-feedback').hidden=!project.documentRecognition||isOverview();for(const id of ['cb-rotate','cb-delete'])$('#'+id).disabled=false;overviewUi();referenceLibrary.render();$('#cb-run').disabled=!!project.documentRecognition&&!project.pages?.length;}
function $$(s){return [...root.querySelectorAll(s)];}
function palettePreview(d){
 return `<svg viewBox="-10 -8 ${(d.width||110)+20} ${(d.height||100)+25}" aria-hidden="true"><g class="builder-symbol">${symbolArt({type:d.type,...d.defaults},{})}</g></svg>`;
}
function paletteDetails(preset){
 return `<small>${E(preset.model)} · ${E(preset.part)}</small><small>${E(preset.spec)}</small><small>PDF ${E(preset.pages.join('、'))} · ${E(preset.tags)}</small>`;
}
function paletteEntries(items,modules,key,query,skipFamilies=new Set()){
 const entries=[],groups=new Map();
 for(const item of items){
  const module=modules.get(item[key]);
  if(skipFamilies.has(module?.family))continue;
  const searchable=module?{...item,aliases:[...(item.aliases||[]),module.family.name,module.variant.label.replaceAll(' ','')+module.family.name]}:item;
  if(!catalogMatches(searchable,query))continue;
  if(!module){entries.push({item,group:item.group});continue;}
  const {family,variant}=module;
  if(!groups.has(family)){
   const entry={family,group:family.group,matches:[]};
   groups.set(family,entry);
   entries.push(entry);
  }
  groups.get(family).matches.push(variant);
 }
 return entries;
}
function paletteModule({family,matches},withPreset){
 const variants=withPreset?family.models:family.symbols;
 const previous=paletteSelections.get(family);
 const chosen=matches.length===1?matches[0]:variants.find(v=>v.id===previous?.id)||
  variants.find(v=>v.type===(previous?.type??family.defaultType))||variants[0];
 const options=variants.map(v=>`<option value="${E(v.id)}"${v===chosen?' selected':''}>${E(v.modelLabel?v.label+' · '+v.modelLabel:v.label)}</option>`).join('');
 const input='cb-'+family.id+'-count';
 return `<div class="palette-terminal-module" data-module="${family.id}">
  <div class="palette-terminal-heading"><span data-module-preview>${palettePreview(defs[chosen.type])}</span><b>${E(family.name)}</b></div>
  <div class="palette-terminal-actions"><label for="${input}">${E(family.parameter)}</label><select id="${input}" data-module-select aria-label="${E(family.control)}">${options}</select><button type="button" ${withPreset?'data-add-preset':'data-add'}="${E(chosen.id)}">${E(family.action||'放置'+family.name)}</button></div>
  ${withPreset?`<div class="palette-module-details">${paletteDetails(chosen.preset)}</div>`:''}
 </div>`;
}
function renderPalette(){
 const query=$('#cb-search').value.trim(),scope=$('#cb-library-scope').value;
 const drawn=scope==='generic'?[]:paletteEntries(
  [...drawingCatalog].sort((a,b)=>catalogPriority(b,query)-catalogPriority(a,query)),drawingModules,'id',query);
 const drawingFamilies=new Set(drawn.flatMap(entry=>entry.family?[entry.family]:[]));
 const generic=scope==='drawing'?[]:paletteEntries(catalog,symbolModules,'type',query,drawingFamilies);
 const presets=drawn.length?`<div class="palette-group">图纸器件</div><div class="palette-models">${drawn.map(entry=>{
  if(entry.family)return paletteModule(entry,true);
  const q=entry.item;
  return `<button class="palette-item palette-model" data-add-preset="${E(q.id)}" aria-label="添加 ${E(q.name+' '+(q.model||q.tags))}" title="${E(q.spec)}">${palettePreview(defs[q.type])}<span><b>${E(q.name)}</b><small>${E(q.model||q.tags)}</small><small>PDF ${E(q.pages.join('、'))} · ${E(q.tags)}</small></span></button>`;
 }).join('')}</div>`:'';
 const symbols=[...new Set(generic.map(entry=>entry.group))].map(group=>`<div class="palette-group">${E(group)}</div><div class="palette-items">${generic.filter(entry=>entry.group===group).map(entry=>{
  if(entry.family)return paletteModule(entry,false);
  const d=entry.item;
  return `<button class="palette-item" data-add="${E(d.type)}" aria-label="添加${E(d.name)}">${palettePreview(d)}<span>${E(d.name)}</span></button>`;
 }).join('')}</div>`).join('');
 $('#cb-library-count').textContent=`通用符号 ${generic.length}`;
 $('#cb-palette').innerHTML=(query||scope==='drawing'?presets+symbols:symbols+presets)||'<p class="builder-empty-note">没有匹配器件。可试型号、物料号或原图位号。</p>';
}
$('#cb-palette').addEventListener('change',e=>{
 if(!e.target.matches('[data-module-select]'))return;
 const module=e.target.closest('[data-module]');
 const button=module.querySelector('button'),details=module.querySelector('.palette-module-details');
 const {family,variant}=(details?drawingModules:symbolModules).get(e.target.value);
 paletteSelections.set(family,variant);
 module.querySelector('[data-module-preview]').innerHTML=palettePreview(defs[variant.type]);
 if(details){
  button.dataset.addPreset=variant.id;
  details.innerHTML=paletteDetails(variant.preset);
 }else button.dataset.add=variant.id;
});
let lastPlcAction=null;
let identityCache=null;function identityKey(c,ref=false){return (identityCache||analyzeProjectIdentity(project)).key(c,ref);}
function comp(id){return project.components.find(c=>c.id===id);}
function endpoint(end){return portPosition(comp(end.component),end.port);}
function route(w){const a=endpoint(w.from),b=endpoint(w.to);if(!a||!b)return [];if(w.points?.length){const points=[a,...w.points,b],out=[a];for(let i=1;i<points.length;i++){const prev=out.at(-1),p=points[i];if(Math.abs(prev.x-p.x)>.1&&Math.abs(prev.y-p.y)>.1)out.push({x:prev.x,y:p.y});out.push(p);}return out;}if(Math.abs(a.x-b.x)<.1||Math.abs(a.y-b.y)<.1)return [a,b];const y=(a.y+b.y)/2;return [a,{x:a.x,y},{x:b.x,y},b];}
// Older saved projects dropped the text direction when binding a label to its
// boundary. Use the segment that actually reaches that terminal as a fallback.
function boundaryLabelAngles(components){
 const boundaries=new Map(components.filter(c=>c.type==='pageBoundary'&&c.sourceLayout).map(c=>[c.id,c]));
 const angles=new Map();
 for(const wire of project.wires){
  if(wire.crossReference||wire.simulationOnly||wire.confirmed===false)continue;
  for(const [end,other,near]of [[wire.from,wire.to,wire.points?.[0]],[wire.to,wire.from,wire.points?.at(-1)]]){
   const boundary=boundaries.get(end.component);
   if(!boundary)continue;
   const terminal=portPosition(boundary,end.port),next=near||endpoint(other);
   if(!terminal||!next)continue;
   const dx=Math.abs(next.x-terminal.x),dy=Math.abs(next.y-terminal.y);
   if(Math.max(dx,dy)<1||Math.min(dx,dy)>Math.max(dx,dy)*.2)continue;
   const angle=dy>dx?-90:0;
   angles.set(boundary.id,angles.has(boundary.id)&&angles.get(boundary.id)!==angle?0:angle);
  }
 }
 return angles;
}
let wireColors=new Map();
function pathOf(points){return points.map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join(' ');}
function drawWire(w,d,{detail=false}={}){
 const kind=wireColors.get(w.id);
 const state=w.confirmed===false?'pending':kind==='optical'?'optical':kind==='pe'?'pe':running?result.wireStates?.[w.id]||'off':'off';
 const chosen=!detail&&selected?.kind==='wire'&&selected.id===w.id;
 return `<g data-wire="${E(w.id)}"><path class="wire ${state}${kind?' wire-typed kind-'+kind:''}${chosen?' selected':''}${detail&&w.crossReference?' overview-cross-wire':''}" d="${d}"/>${kind==='pe'?`<path class="wire-pe-stripe" d="${d}" aria-hidden="true"/>`:''}${detail?'':`<path class="wire-hit" d="${d}"/>`}</g>`;
}
function coilIsForced(c,simulation=result){return simulation.forcedCoilIds?.includes(c.id)===true;}
function componentState(c){const energized=running&&result.energized?.includes(c.id),ref=!!result.contacts?.[identityKey(c,true)];let closed=!!result.closed?.[c.id];if(!running){closed=['breaker','breaker3','switch','microswitch'].includes(c.type)?!!c.state:['buttonNC','estop','contactNC','brushContactNC'].includes(c.type)?!c.state:['fuse','fusedTerminal'].includes(c.type)?!c.state:false;}if((['breaker','breaker2','breaker3','breaker4','motorBreaker'].includes(c.type)||defs[c.type]?.model?.breakerOwner))closed=!!c.state;if(defs[c.type].model?.linkedBreaker){const owner=project.components.find(q=>(q.type==='motorBreaker'||defs[q.type]?.model?.breakerOwner)&&identityKey(q)===identityKey(c,true));closed=!!owner&&(defs[c.type].model.linkedBreaker==='NC'?!owner.state:!!owner.state);}
 if(['fuse','fusedTerminal'].includes(c.type))closed=!c.state;
 if(defs[c.type].model?.brakingThermal)closed=!thermalTripped(project,c,identityCache||analyzeProjectIdentity(project));
 if(defs[c.type].model?.emergencyOwner)closed=!c.state;
 if(defs[c.type].model?.linkedEmergency){const owner=project.components.find(q=>defs[q.type]?.model?.emergencyOwner&&identityKey(q)===identityKey(c,true));closed=owner?!!owner.state:!!c.state;}
 if(defs[c.type].model?.threshold){const m=defs[c.type].model;closed=m.threshold==='below'?Number(c.value)<Number(c.setpoint):Number(c.value)>=Number(c.setpoint);}
 if(defs[c.type].model?.statusChangeover){const owner=defs[c.type].model.statusOwner?c:project.components.find(q=>defs[q.type]?.model?.statusOwner&&identityKey(q)===identityKey(c,true));closed=!!owner?.state;}
 if(defs[c.type].model?.supplyFeedback)closed=!!energized;
 if(c.type==='changeover')closed=running&&ref;
 if(defs[c.type].model?.changeover){const owner=project.components.find(q=>(q.type==='motorBreaker'||defs[q.type]?.model?.breakerOwner)&&identityKey(q)===identityKey(c,true));closed=!!owner?.state;}
 const forced=running&&coilIsForced(c)&&!result.unstable;
 return {forced,position:c.position??0,inrush:running&&!!result.inrush?.[c.id],powered:running&&!!result.modules?.[c.id],tripped:family(c)==='thermal'&&thermalTripped(project,c,identityCache||analyzeProjectIdentity(project)),active:coilTypes.includes(c.type)?energized||forced:referenceTypes.includes(c.type)?running&&ref:energized,closed};}
function activeSheet(){
 const recognition=project.documentRecognition;
 return recognition&&recognition.view!=='overview'?project.pages?.find(p=>p.id===recognition.activePage):null;
}
function sheetBackground(page){
 return project.background?.pageId===page?.id?project.background:null;
}
function updateSheetUi(){
 const page=activeSheet();
 root.classList.toggle('sheet-reading',!!page);
 root.classList.toggle('sheet-focus',!!page&&sheetFocus);
 $('#cb-sheet-tools').hidden=$('#cb-sheet-zoom').hidden=!page;
 if(!page)return;
 $('#cb-sheet-jump-back').disabled=tool==='wire';
 $('#cb-sheet-jump-back').hidden=!jumpHistory.length||jumpDocument!==project.documentRecognition.documentId;
 $('#cb-sheet-related').disabled=tool!=='select'||selected?.kind!=='component'||comp(selected.id)?.pageId!==page.id;
 const index=project.pages.indexOf(page),number=page.source?.page,figure=page.source?.sheet;
 $('#cb-sheet-number').textContent=number?`PDF ${number}${figure?' · 图号 '+figure:''}`:page.name;
 $('#cb-sheet-title').textContent=page.overviewTitle||'';
 $('#cb-sheet-title').title=$('#cb-sheet-title').textContent;
 $('[data-sheet-step="-1"]').disabled=index===0;
 $('[data-sheet-step="1"]').disabled=index===project.pages.length-1;
 for(const button of $$('[data-sheet-view]'))button.setAttribute('aria-pressed',String(button.dataset.sheetView===sheetView));
 $('[data-sheet-view="original"]').disabled=!sheetBackground(page);
 const focusButton=$('#cb-sheet-focus');
 focusButton.textContent=sheetFocus?'显示工具':'专注读图';
 focusButton.setAttribute('aria-expanded',String(!sheetFocus));
 $('#cb-sheet-run').textContent=running?'停止仿真':'运行仿真';
 $('#cb-sheet-run').classList.toggle('primary',!running);
}
function updateSheetZoom(page,width,height){
 const percent=Math.max(1,Math.round(100*camera.scale/sheetFit(page,width,height).scale));
 const scaleText=percent+'%';
 if($('#cb-sheet-zoom-value').textContent!==scaleText)$('#cb-sheet-zoom-value').textContent=scaleText;
 for(const button of $$('[data-sheet-fit]'))button.setAttribute('aria-pressed',String(button.dataset.sheetFit===sheetPlacement));
}
function placeSheet(page,preset){
 sheetPlacement=preset;
 camera=sheetFit(page,wrap.clientWidth||800,wrap.clientHeight||600,preset);
 draw();
}
function paintSheet(page,background,mode,html){
 let paper=svg.querySelector('[data-sheet-paper]');
 if(!paper){
  svg.innerHTML='<rect class="sheet-paper" data-sheet-paper/><image class="sheet-pdf" preserveAspectRatio="none"/><g class="sheet-scene"/>';
  paper=svg.querySelector('[data-sheet-paper]');
 }
 const image=svg.querySelector('.sheet-pdf');
 const position=(element,bounds)=>{
  for(const key of ['x','y','width','height'])if(element.getAttribute(key)!==String(bounds[key]))element.setAttribute(key,bounds[key]);
 };
 position(paper,page);
 if(background!==paintedSheetBackground||image!==paintedSheetImage){
  if(background){position(image,background);image.setAttribute('href',background.data);}
  else image.removeAttribute('href');
  paintedSheetBackground=background;
  paintedSheetImage=image;
 }
 image.style.display=background&&mode!=='simulation'?'':'none';
 image.setAttribute('opacity',mode==='original'?1:background?.opacity??.72);
 svg.dataset.sheetView=mode;
 const oldArrow=document.activeElement?.closest('[data-cross-index]')?.dataset.crossIndex;
 visibleArrowIndexes=tool==='select'||arrowHighlight?.pageId===page.id
  ?sheetArrowIndexes(project,page,background?.arrowLabels):[];
 svg.querySelector('.sheet-scene').innerHTML=html+sheetArrowMarkup(mode,background);
 if(oldArrow)svg.querySelector(`[data-cross-index="${CSS.escape(oldArrow)}"]`)?.focus({preventScroll:true});
}
function sheetArrowMarkup(mode,background){
 return visibleArrowIndexes.map(row=>{
  const {x,y}=row.point,target=row.targets.length===1?row.targets[0]:null;
  const marked=arrowHighlight?.owner===project&&arrowHighlight.pageId===row.pageId&&arrowHighlight.key===row.key;
  const ring=Math.min(20,9/camera.scale);
  const halo=marked?`<circle class="sheet-arrow-halo" cx="${x}" cy="${y}" r="${Math.max(14,12/camera.scale)}"/>`:'';
  if(tool!=='select')return halo;
  const description=target?'定位到 '+plcPageName(target.pageId):row.targets.length>1
   ?'多个对端待核对':row.targetPage?'打开 '+plcPageName(row.targetPage)+' · 对端待核对':row.reason;
  const title=[row.signal,row.text,description].filter(Boolean).join(' · ');
  const h=14/camera.scale,pad=Math.min(8,4/camera.scale);
  const label=row.label||{x:x+12,y:y+20,w:row.text.length*h*.58,h,angle:0};
  const printed=background&&mode!=='simulation';
  const showLabel=!printed&&(marked||label.h*camera.scale>=7&&camera.scale>=.23);
  return `<g class="sheet-arrow-index ${target?'linked':'needs-review'}" data-cross-index="${E(row.key)}"
    role="button" tabindex="0" aria-label="${E(title)}"><title>${E(title)}</title>${halo}
    <circle class="sheet-arrow-hit" cx="${x}" cy="${y}" r="${ring}"/>
    <circle class="sheet-arrow-indicator" cx="${x}" cy="${y}" r="${Math.min(9,4/camera.scale)}"/>
    ${row.label||showLabel?`<g transform="translate(${label.x} ${label.y}) rotate(${label.angle})">
     <rect class="sheet-arrow-hit" x="${-pad}" y="${-label.h-pad}" width="${label.w+pad*2}" height="${label.h+pad*2}"/>
     ${showLabel?`<text class="sheet-arrow-text" style="font-size:${label.h}px">${E(row.text)}</text>`:''}</g>`:''}
   </g>`;
 }).join('');
}
function queueSheetDetail(page,background,mode){
 if(mode==='simulation'||!background||!background.renderScale||background.renderScale>=2.25||camera.scale<.47||hdSheetBackground===background)return;
 clearTimeout(hdSheetTimer);
 hdSheetTimer=setTimeout(async()=>{
  const owner=project;
  if(owner.background!==background||activeSheet()?.id!==page.id||camera.scale<.47||sheetView==='simulation')return;
  hdSheetBackground=background;
  try{
   const detail=await originalPageBackground(owner,page,{scale:2.55});
   if(detail&&project===owner&&owner.background===background&&activeSheet()?.id===page.id&&detail.renderScale>background.renderScale){
    project.background={...detail,opacity:background.opacity};
    draw();
   }
  }catch{/* Keep the existing readable image if the detail render fails. */}
 },220);
}
function sheetSelectionMarker(component){
 const {x,y,rotation=0,sourceLayout}=component,d=defs[component.type];
 const width=sourceLayout?.width||d.width||100,height=sourceLayout?.height||d.height||100;
 return `<g class="sheet-target-marker" transform="translate(${x} ${y}) rotate(${rotation} 50 50)">
  <rect x="-6" y="-6" width="${width+12}" height="${height+12}" rx="3"/>
 </g>`;
}
function showSheetFinderResults(){
 const page=activeSheet();
 if(!page)return;
 const list=sheetSearch(project.components.filter(c=>c.pageId===page.id),$('#cb-sheet-find-input').value);
 $('#cb-sheet-find-count').textContent=`本页匹配 ${list.length} 个器件${list.length>80?' · 显示前 80 个':''}`;
 $('#cb-sheet-find-results').innerHTML=sheetSearchResults(list);
}
function findOnSheet(){
 const page=activeSheet();
 if(!page)return;
 $('#cb-sheet-find-page').textContent=page.name;
 $('#cb-sheet-find-input').value='';
 showSheetFinderResults();
 $('#cb-sheet-finder').showModal();
}
$('#cb-sheet-tools').onclick=e=>{
 const button=e.target.closest('button');
 if(!button)return;
 const page=activeSheet();
 if(!page)return;
 if(button.dataset.sheetView){
  sheetView=button.dataset.sheetView;
  updateSheetUi();draw();
 }else if(button.dataset.sheetStep){
  const next=project.pages[project.pages.indexOf(page)+Number(button.dataset.sheetStep)];
  if(next)showDocumentPage(next.id);
 }else if(button.id==='cb-sheet-focus'){
  sheetFocus=!sheetFocus;
  updateSheetUi();
 }else if(button.id==='cb-sheet-find')findOnSheet();
 else if(button.id==='cb-sheet-run'){
  if(!running&&sheetView==='original')sheetView='overlay';
  setRunning(!running);
 }
};
$('#cb-sheet-zoom').onclick=e=>{
 const button=e.target.closest('button'),page=activeSheet();
 if(!button||!page)return;
 if(button.dataset.sheetFit)placeSheet(page,button.dataset.sheetFit);
 else if(button.dataset.sheetZoom)zoom(Number(button.dataset.sheetZoom));
};
$('#cb-sheet-find-close').onclick=()=>$('#cb-sheet-finder').close();
$('#cb-sheet-find-input').oninput=showSheetFinderResults;
$('#cb-sheet-find-input').onkeydown=e=>{
 if(e.key==='Enter'){
  const first=$('#cb-sheet-find-results button');
  if(first){e.preventDefault();first.click();}
 }
};
$('#cb-sheet-find-results').onclick=e=>{
 const target=e.target.closest('[data-sheet-target]'),c=target&&comp(target.dataset.sheetTarget);
 if(!c||c.pageId!==activeSheet()?.id)return;
 $('#cb-sheet-finder').close();
 focus(c.id);
 hint('已定位 '+c.tag+' · '+(c.sourceName||defs[c.type].name));
};


async function openRelatedLocation(source,target,{arrow=false}={}){
 const page=activeSheet();
 if(!page||source.pageId!==page.id||!project.pages.some(p=>p.id===target.pageId))return;
 const documentId=project.documentRecognition.documentId;
 if(documentId!==jumpDocument){jumpHistory.length=0;jumpDocument=documentId;}
 const owner=project;
 const from={page:page.id,id:arrow?(selected?.kind==='component'?selected.id:null):source.id,
  camera:{...camera},placement:sheetPlacement,view:sheetView,
  arrow:arrow?{owner,pageId:source.pageId,key:source.key}:arrowHighlight};
 const request=originalPageRequest+Number(page.id!==target.pageId);
 if(page.id!==target.pageId)await showDocumentPage(target.pageId);
 if(request!==originalPageRequest||project!==owner||documentId!==project.documentRecognition?.documentId||
  activeSheet()?.id!==target.pageId||(!arrow&&!comp(target.id)))return;
 jumpHistory.push(from);
 if(jumpHistory.length>30)jumpHistory.shift();
 if(!arrow){
  arrowHighlight=null;
  focus(target.id);
  hint('已定位 '+target.tag+' · '+plcPageName(target.pageId));
  return;
 }
 const signal=[source.signal,source.text].filter(Boolean).join(' ');
 if(target.point){
  arrowHighlight={owner,pageId:target.pageId,key:target.key};
  if(target.component)selectDrawingDevice(target.component);
  centerCanvas(target.point);
  renderAll();
  hint(`已定位 ${signal} → ${plcPageName(target.pageId)} ${target.text}${target.confirmed?'':' · 接线待确认'}`);
 }else{
  renderAll();
  hint(`已打开 ${plcPageName(target.pageId)} · ${signal} 的对端待核对（${source.reason}）`);
 }
}

function activateSheetArrow(key){
 if(tool!=='select'||!activeSheet())return;
 const row=visibleArrowIndexes.find(index=>index.key===key);
 if(!row||row.pageId!==activeSheet().id)return;
 if(row.targets.length===1){
  void openRelatedLocation(row,row.targets[0],{arrow:true});
 }else if(row.targetPage){
  void openRelatedLocation(row,{pageId:row.targetPage},{arrow:true});
 }else{
  const reason=row.targets.length>1?'存在多个对端，需核对原图':row.reason||'对端待核对';
  hint([row.signal,row.text,reason].filter(Boolean).join(' · '));
 }
}

svg.addEventListener('click',e=>{
 const arrow=e.target.closest('[data-cross-index]');
 if(arrow)activateSheetArrow(arrow.dataset.crossIndex);
});
svg.addEventListener('keydown',e=>{
 const arrow=e.target.closest('[data-cross-index]');
 if(!arrow||!['Enter',' '].includes(e.key))return;
 e.preventDefault();
 e.stopPropagation();
 if(!e.repeat)activateSheetArrow(arrow.dataset.crossIndex);
});

function showRelatedLocations(id,port){
 const source=comp(id),page=activeSheet();
 if(!source||!page||source.pageId!==page.id||tool!=='select')return;
 const rows=relatedCircuitLocations(project,source,identityCache||analyzeProjectIdentity(project),port);
 if(rows.length===1){void openRelatedLocation(source,rows[0].component);return;}
 locationChoices={project,source,rows};
 $('#cb-sheet-location-source').textContent=source.tag+' · '+plcPageName(source.pageId);
 $('#cb-sheet-location-results').innerHTML=rows.length?sheetLocationResults(rows):'<li class="sheet-locations-empty">此器件暂无可定位的相关线路。</li>';
 $('#cb-sheet-locations').showModal();
}

$('#cb-sheet-related').onclick=()=>{if(selected?.kind==='component')showRelatedLocations(selected.id);};
$('#cb-sheet-location-close').onclick=()=>$('#cb-sheet-locations').close();
$('#cb-sheet-locations').addEventListener('close',()=>{locationChoices=null;});
$('#cb-sheet-location-results').onclick=e=>{
 const button=e.target.closest('[data-location-target]'),choices=locationChoices;
 if(!button||choices?.project!==project)return;
 const target=choices.rows.find(row=>row.component.id===button.dataset.locationTarget)?.component;
 if(!target)return;
 $('#cb-sheet-locations').close();
 void openRelatedLocation(choices.source,target);
};
$('#cb-sheet-jump-back').onclick=async()=>{
 const documentId=project.documentRecognition?.documentId;
 if(documentId!==jumpDocument||!jumpHistory.length)return;
 const previous=jumpHistory.pop(),page=activeSheet();
 if(!page||!project.pages.some(p=>p.id===previous.page)){updateSheetUi();return;}
 const request=originalPageRequest+Number(page.id!==previous.page);
 if(page.id!==previous.page)await showDocumentPage(previous.page);
 if(request!==originalPageRequest||documentId!==project.documentRecognition?.documentId||activeSheet()?.id!==previous.page)return;
 camera=previous.camera;
 sheetPlacement=previous.placement;
 sheetView=previous.view;
 arrowHighlight=previous.arrow;
 selected=null;
 if(comp(previous.id))selectDrawingDevice(previous.id);
 renderAll();
 hint('已返回 '+(comp(previous.id)?.tag||plcPageName(previous.page)));
};

function draw(){if(!visible)return;if(isOverview()){drawOverview();return;}const oldFocus=document.activeElement,focusPort=svg.contains(oldFocus)?oldFocus.closest?.('[data-port]'):null,focusComponent=svg.contains(oldFocus)?oldFocus.closest?.('[data-component]'):null;const focused=focusPort?{owner:focusPort.dataset.owner,port:focusPort.dataset.port}:focusComponent?{component:focusComponent.dataset.component}:null;const width=wrap.clientWidth||800,height=wrap.clientHeight||600;svg.setAttribute('viewBox',`${camera.x} ${camera.y} ${width/camera.scale} ${height/camera.scale}`);
 const sheet=activeSheet(),background=sheet&&sheetBackground(sheet);
 const mode=sheet?(sheetView==='original'&&!background?'overlay':sheetView):'';
 if(sheet){
  updateSheetZoom(sheet,width,height);
  queueSheetDetail(sheet,background,mode);
  if(mode==='original'){
   const target=selected?.kind==='component'&&comp(selected.id);
   paintSheet(sheet,background,mode,target?.pageId===sheet.id?sheetSelectionMarker(target):'');
   return;
  }
 }else delete svg.dataset.sheetView;
 let html=sheet?'':`<defs><pattern id="cb-grid" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r=".7" fill="#dae2ef"/></pattern></defs><rect x="${camera.x}" y="${camera.y}" width="${width/camera.scale}" height="${height/camera.scale}" class="grid-bg"/>`;
 if(!sheet)for(const b of [project.background,...project.pageBackgrounds||[]].filter(b=>b&&b.visible!==false)){html+=`<image class="pdf-background" href="${E(b.data)}" x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" opacity="${b.opacity??.65}" preserveAspectRatio="none" pointer-events="none"/>`;}
 for(const line of project.traceDraft?.lines||[])if(!line.confirmed&&!line.excluded)html+=`<g data-trace="${E(line.id)}"><path class="trace-line ${selected?.kind==='trace'&&selected.id===line.id?'chosen':''}" d="M${line.a.x} ${line.a.y}L${line.b.x} ${line.b.y}"/><path class="wire-hit" d="M${line.a.x} ${line.a.y}L${line.b.x} ${line.b.y}"/></g>`;
 for(const c of project.traceDraft?.candidates||[])if(!c.converted)html+=`<g data-candidate="${E(c.id)}" class="trace-candidate"><rect x="${c.x-8}" y="${c.y-45}" width="${Math.max(90,c.code.length*22)}" height="55"/><text x="${c.x}" y="${c.y-12}" font-size="26">${E(c.code)} ?</text></g>`;
 const printedUnderlay=!!background&&mode==='overlay';
 if(!printedUnderlay)for(const t of project.sourceLabels||[]){
  if(!sheet||((t.pageId?t.pageId===sheet.id:t.x>=sheet.x&&t.x<=sheet.x+sheet.width&&t.y>=sheet.y&&t.y<=sheet.y+sheet.height)&&t.size*camera.scale>=5.5))html+=sourcePageLabelSvg(t);
 }
 if(camera.scale>=.7)for(const n of project.notes||[]){const lines=n.text.match(/.{1,36}/gu)||[];html+=`<text class="note" x="${n.x}" y="${n.y}" style="font-size:14px">${lines.map((line,i)=>`<tspan x="${n.x}" dy="${i?18:0}">${E(line)}</tspan>`).join('')}</text>`;}
 const pageComponents=project.documentRecognition?project.components.filter(c=>c.pageId===project.documentRecognition.activePage):project.components;
 const wires=project.wires.filter(w=>!w.simulationOnly&&(!project.documentRecognition||!w.crossReference&&w.pageId===project.documentRecognition.activePage));
 for(const w of wires)html+=drawWire(w,pathOf(route(w)));
 const boundaryAngles=boundaryLabelAngles(pageComponents);
 const designators=mode==='simulation'?sheetDesignators(pageComponents,camera.scale):null;
 for(const c of pageComponents){const d=defs[c.type],state=componentState(c),isSelected=selected?.kind==='component'&&selected.id===c.id;if(c.sourceLayout){html+=sourceComponentSvg(c,state,isSelected,camera.scale,boundaryAngles.get(c.id),sheet?{printedUnderlay,designator:designators?.get(c.id)}:undefined);continue;}
 html+=`<g class="device builder-symbol ${c.type==='junction'?'junction-symbol':''} ${manualTypes.includes(c.type)?'manual':''} ${state.active?'active':''} ${state.forced?'force-active':''} ${isSelected?'selected':''}" data-component="${E(c.id)}" transform="translate(${c.x} ${c.y}) rotate(${c.rotation||0} 50 50)" role="button" tabindex="0" aria-label="${E(c.tag+' '+d.name)}"><rect class="device-outline" x="-10" y="-10" width="${d.width||(c.type==='threephase'?180:120)}" height="${(d.height||100)+20}"/>${state.active?'<circle class="load-glow" cx="50" cy="50" r="35"/>':''}${symbolArt(c,state)}<text class="component-tag" x="50" y="${(d.height||100)+22}" text-anchor="middle" style="font-size:14px">${E(c.tag)}</text>${c.type==='motor3'&&ratingText(c)?`<text class="component-ratings" x="50" y="${(d.height||100)+40}" text-anchor="middle" style="font-size:11px">${E(ratingText(c))}</text>`:''}${isSelected&&camera.scale>=.85&&!(c.type==='motor3'&&ratingText(c))?`<text class="component-desc" x="50" y="${(d.height||100)+40}" text-anchor="middle" style="font-size:11px">${E(c.description?.slice(0,14)||d.name)}</text>`:''}${running&&result.remaining?.[c.id]>0?`<text class="builder-timer" x="50" y="88" text-anchor="middle" style="font-size:11px">${result.remaining[c.id].toFixed(1)} s</text>`:''}`;
 for(const [id,x,y,defaultLabel]of d.ports){const label=c.portLabels?.[id]||defaultLabel;const count=project.wires.filter(w=>w.from.component===c.id&&w.from.port===id||w.to.component===c.id&&w.to.port===id).length;const start=pending?.component===c.id&&pending.port===id;
 html+=`<g data-port="${id}" data-owner="${E(c.id)}" role="button" tabindex="0" aria-label="${E(c.tag+' 端子 '+(label||id))}"><circle class="port-hit" cx="${x}" cy="${y}" r="${(c.type==='junction'?4:8)/camera.scale}"/><circle class="port ${start?'start':''} ${count>1||c.type==='junction'?'junction-connected':''}" cx="${x}" cy="${y}" r="${Math.min(5,3/camera.scale)}"/>${label&&camera.scale>=.7?`<text class="port-label" x="${x+7}" y="${y+(y===0?13:-7)}" style="font-size:10px">${E(label)}</text>`:''}</g>`;}
 html+='</g>';
 }
 if(pending&&cursor){const a=endpoint(pending);let points=[a,...bends,cursor];if(!bends.length){const y=(a.y+cursor.y)/2;points=[a,{x:a.x,y},{x:cursor.x,y},cursor];}html+=`<path class="wire-preview" d="${pathOf(points)}"/>`;}
 if(sheet)paintSheet(sheet,background,mode,html);else svg.innerHTML=html;
 if(focused){const target=focused.port?svg.querySelector(`[data-owner="${CSS.escape(focused.owner)}"][data-port="${CSS.escape(focused.port)}"]`):svg.querySelector(`[data-component="${CSS.escape(focused.component)}"]`);target?.focus({preventScroll:true});}
}
function changeoverPins(c){const ids=['11','12','14'],printed=c.contactPair?.split('/');return ids.map((id,i)=>c.sourceGeometry?.ports?.find(p=>p.id===id)?.label||(printed?.length===3?printed[i]:id));}
function ratingText(c){const r=c.ratings||{};if(c.type==='overloadMain3')return [r.model,r.attachment,r.currentMinA!=null?r.currentMinA+'–'+r.currentMaxA+'A':null,r.settingA!=null?'整定 '+r.settingA+'A':null,r.resetMode?'RESET:'+r.resetMode:null].filter(Boolean).join(' · ');if(c.type==='spdACThree')return r.model||'型号未提取';if(c.type==='brakingResistor')return (r.model||'型号未提取')+' · 阻值与功率未推算';if(c.type==='deltaRCSnubber')return [r.model,r.voltageV!=null?r.voltageV+'V AC（模块标注）':null].filter(Boolean).join(' · ');if(c.type==='rcSnubber')return [r.model,r.voltageMinV!=null?r.voltageMinV+'–'+r.voltageMaxV+'V AC':null].filter(Boolean).join(' · ');if(c.type==='motor6')return [r.voltageV!=null?'3相 '+r.voltageV+'V':null,r.powerKWValues?.join('/')+'kW',r.currentAValues?.join('/')+'A'].filter(v=>v&&!v.startsWith('undefined')).join(' · ');if(r.resistanceOhm!=null)return r.resistanceOhm+' Ω';if(['signalSPD','contactorCoil','opticalCoupler2','canSurge4'].includes(c.type)&&r.model)return r.model;if(c.type==='psuACDC5'&&r.inputMinV!=null)return `${r.model||''} · 输入 ${r.inputMinV}–${r.inputMaxV}V AC · 输出 ${r.voltageV}V DC / ${r.currentA}A · ±${r.tolerancePercent}%`;return [(/^thermalBreaker/.test(c.type)||c.type==='fuse')&&r.model?r.model:null,c.type==='lnHeaterFan'&&r.model?r.model:null,r.voltageV!=null?`${r.phases?r.phases+'相 ':c.type==='motor3'?'3相 ':''}${r.voltageV}V`:null,r.powerW!=null?`${r.powerW}W`:r.powerKW!=null?`${r.powerKW}kW`:null,r.currentA!=null?`${r.currentA}A`:null].filter(Boolean).join(' · ');}
function selectionUi(){const sheet=activeSheet();
 $('#cb-sheet-related').disabled=tool!=='select'||!sheet||selected?.kind!=='component'||comp(selected.id)?.pageId!==sheet.id;
 const el=$('#cb-selection'),related=$('#cb-related'),identityOpen=!!el.querySelector('.identity-fields')?.open;if(!selected){el.innerHTML='<p class="builder-empty-note">左侧点击元件可放入画布。编辑模式下点击端子可接线；运行模式下可直接操作按钮与开关。</p>';related.innerHTML='';return;}
 if(['trace','candidate'].includes(selected.kind)){traceSelection(el);related.innerHTML='';return;}
 if(selected.kind==='wire'){const w=project.wires.find(w=>w.id===selected.id);if(!w){selected=null;selectionUi();return;}const a=comp(w.from.component),b=comp(w.to.component);el.innerHTML=`<div class="builder-device-title">导线</div><p class="builder-wire-detail">${E(a.tag)} : ${E(a.sourceGeometry?.ports?.find(p=>p.id===w.from.port)?.label||w.from.port)}<br>↓<br>${E(b.tag)} : ${E(b.sourceGeometry?.ports?.find(p=>p.id===w.to.port)?.label||w.to.port)}</p>${w.confirmed===false?'<p class="builder-behavior">接线识别候选，尚未导电。请核对两端端子后确认。</p><button data-action="confirm-wire">确认此线路接线</button>':''}<p class="builder-behavior">确认后的导线才参与电气连接。交叉导线不会自动连接；在接线模式点击导线可建立分支连接点。</p><button data-action="delete">删除这条导线</button>`;related.innerHTML='';return;}
 const c=comp(selected.id);if(!c){selected=null;selectionUi();return;}const d=defs[c.type],modelEntry=drawingCatalogById[c.catalogId],preset=modelEntry?.type===c.type?modelEntry:null,refs=project.components.filter(other=>coilTypes.includes(other.type)&&(!c.pageId||other.pageId===c.pageId||identityKey(other)===identityKey(c,true)));
 el.innerHTML=`<div class="builder-device-title">${E(c.tag)}</div><div class="subtle">${E(d.name)}</div>${(['contactorCoil','opticalCoupler2','busTerminator','canSurge4'].includes(c.type)&&c.ratings?.model||['motor3','numberedMotor3','lnMotor','lnHeaterFan','psuACDC5','signalSPD','heater3','motor6','overloadMain3','spdACThree','spdDCFeedStatus','brakingResistor','deltaRCSnubber','rcSnubber','standstillHeater','immersionHeater','powerInterface5','fuse','thermalBreaker1','thermalBreaker2','thermalBreaker3','thermalBreaker4','busTerminator'].includes(c.type))?`<p class="builder-behavior">铭牌参数：${E(ratingText(c)||'尚未提取，请重新分析原PDF并导入')}<br>图纸标注值；仿真不计算实际电流。</p>`:''}<label>位号<input data-prop="tag" value="${E(c.tag)}"></label><label>说明<input data-prop="description" value="${E(c.description)}"></label>${d.model?.numberedMotor?`<label>供电端（对照原图确认）<select data-prop="powerPair">${[['','尚未确认'],['1-3','1 与 3'],['1-2','1 与 2'],['2-3','2 与 3']].map(([v,t])=>`<option value="${v}" ${(c.powerPair||'')===v?'selected':''}>${t}</option>`).join('')}</select></label>`:''}${d.reference?`<label>关联线圈<select data-prop="ref"><option value="">请选择线圈</option>${refs.map(coil=>`<option value="${E(coil.tag)}" ${(c.ref||c.tag)===coil.tag?'selected':''}>${E(coil.tag)} · ${E(defs[coil.type].name)}</option>`).join('')}</select></label>`:''}${d.model?.chargeDelay?`<label>充电时间（秒）<input type="number" min="0" max="3600" step=".1" data-prop="delay" value="${E(c.delay)}"></label>`:''}${c.type.startsWith('timer')?`<label>延时时间（秒）<input type="number" min="0" max="3600" step=".1" data-prop="delay" value="${E(c.delay)}"></label>`:''}${d.model?.window?`<label>电网电压（${d.model.unit}）<input type="number" data-prop="value" value="${E(c.value)}"></label><label>欠压定值（${d.model.unit}）<input type="number" data-prop="low" value="${E(c.low)}"></label><label>过压定值（${d.model.unit}）<input type="number" data-prop="high" value="${E(c.high)}"></label>`:''}${d.model?.threshold?`<label>${d.model.valueLabel||'环境值'}（${d.model.unit}）<input type="number" data-prop="value" value="${E(c.value)}"></label><label>${d.model.setpointLabel||'设定值'}（${d.model.unit}）<input type="number" data-prop="setpoint" value="${E(c.setpoint)}"></label>`:''}<div class="field-row"><button data-action="rotate">旋转90°</button><button data-action="duplicate">复制</button></div><div class="builder-operations">${manualTypes.includes(c.type)&&c.type!=='plcDO'?momentaryTypes.includes(c.type)?'<button class="hold primary" data-action="hold">按住操作 / 松开释放</button>':'<button data-action="toggle">切换状态</button>':''}${d.model?.brakingThermal?'<button data-action="hot">模拟过温</button><button data-action="cool">恢复正常</button>':''}${family(c)==='thermal'?'<button data-action="trip">模拟脱扣</button><button data-action="reset">复位</button>':''}${d.model?.twistCam?'<button data-action="left">左扭缆极限</button><button data-action="center">恢复正常</button><button data-action="right">右扭缆极限</button>':''}${d.model?.selectorLR?'<button data-action="left">左转 CCW</button><button data-action="center">中位停止</button><button data-action="right">右转 CW</button>':''}${d.model?.positionTable?(c.positions||c.sourceGeometry?.positions||[]).map((t,i)=>`<button data-action="pos-${i}">${E(t)}位</button>`).join(''):''}${(['breaker','breaker2','breaker3','breaker4','motorBreaker'].includes(c.type)||defs[c.type]?.model?.breakerOwner)?'<button data-action="trip">模拟脱扣</button><button data-action="reset">合闸复位</button>':''}${['fuse','thermal','fusedTerminal'].includes(c.type)?'<button data-action="reset">复位 / 更换</button>':''}</div><p class="builder-behavior">${E(c.type==='changeover'?`线圈失电时${changeoverPins(c)[0]}–${changeoverPins(c)[1]}连通，得电时${changeoverPins(c)[0]}–${changeoverPins(c)[2]}连通`:d.behavior)}</p><button data-action="delete">删除元件及接线</button>`;
 if(canForceCoil(c))el.querySelector('.builder-operations').insertAdjacentHTML('beforeend',
  '<button type="button" data-coil-mode="force">强制吸合</button><button type="button" data-coil-mode="auto">恢复线路控制</button>');
 if(preset)el.insertAdjacentHTML('afterbegin',`<div class="catalog-provenance"><b>${E(preset.model||preset.name)}</b><p>${E(preset.spec)}</p><p>原图：PDF ${E(preset.pages.join('、'))} · ${E(preset.tags)}</p>${preset.part?`<p>物料 ${E(preset.part)} · BOM第${E(preset.bom)}页</p>`:''}<details><summary>端子（${d.ports.length}）</summary><ul>${d.ports.map(([id,,,label])=>`<li>${E(c.portLabels?.[id]||label||id)}</li>`).join('')}</ul></details></div>`);
 if(d.model?.fusePairs)el.insertAdjacentHTML('beforeend',`<div class="catalog-fuses">${d.model.fusePairs.map(([a,b],i)=>`<button data-fuse-pole="${i}" ${running?'':'disabled'}>${E(a+'–'+b)} · ${(c.blownPoles||0)&(1<<i)?'更换熔芯':'模拟熔断'}</button>`).join('')}</div>`);
 if(family(c))el.innerHTML+=`<details class="identity-fields" ${identityOpen?'open':''}><summary>安装位置与端子身份</summary><label>安装位置<input data-prop="installation" value="${E(c.installation||'')}" placeholder="例如 机组A"></label><label>功能位置 / 柜位<input data-prop="location" value="${E(c.location||'')}" placeholder="例如 液压柜"></label>${family(c)==='terminal'?terminalDescriptors(c).map(t=>`<div class="cross-terminal"><label>第${E(t.slot)}位 · 端子编号<input data-terminal-number="${E(t.slot)}" value="${E(t.number)}"></label><label>层号<input data-terminal-layer="${E(t.slot)}" value="${E(t.level)}"></label></div>`).join(''):referenceTypes.includes(c.type)?`<label>实际端子对<input data-prop="contactPair" value="${E(c.contactPair||'')}" placeholder="核对后填写，例如13-14"></label><p>元件库默认编号不作跨页接线证据。</p>`:''}</details>`;
 if(c.sourceGeometry?.referenceOnly)el.innerHTML+='<p class="builder-behavior">原图触点索引表示：没有本页外接线路，动作随同位号器件联动。</p>';
 if(project.pageRecognition&&c.hiddenPorts?.length)el.innerHTML+='<p class="builder-behavior">本页未画模块内部供电/公共端；运行核对模型时使用明确标记的仿真补充。</p>';
 if(c.sourceRegions?.length)el.innerHTML+=`<p class="builder-behavior">同一物理器件 · 关联原图 ${c.sourceRegions.length} 处位置；主触点与辅助触点同步操作。</p>`;
 const tag=d.reference?c.ref||c.tag:c.tag;const connections=project.components.filter(other=>other.id!==c.id&&family(other)===family(c)&&identityKey(other,true)===identityKey(c,true));
 related.innerHTML=connections.length?'<h3>同一器件的关联位置</h3>'+connections.map(other=>`<button data-focus="${E(other.id)}">${E(other.tag)} · ${E(project.pages?.find(p=>p.id===other.pageId)?.name||'本页')} · ${E(other.sourceName||defs[other.type].name)}</button>`).join(''):'';
}
function plcDeviceState(c,simulation){
 if(referenceTypes.includes(c.type))return simulation.contacts?.[identityKey(c,true)]?'动作':'释放';
 const energized=simulation.energized?.includes(c.id);
 if(coilIsForced(c,simulation)&&!simulation.unstable)return '强制吸合';
 return coilTypes.includes(c.type)?(energized?'已吸合':'未吸合'):(energized?'得电':'失电');
}
function plcPageName(id){
 return project.pages?.find(p=>p.id===id)?.name||'当前图纸';
}
let plcRuleSelection=null;
function openPlcRule(id){
 const output=comp(id),dialog=$('#cb-plc-rule');
 if(output?.type!=='plcDO'||dialog.open)return;
 if(output.pageId===activeSheet()?.id&&!isOverview()){
  selectDrawingDevice(id);
  selectionUi();
  controlRouteUi();
  draw();
 }
 plcRuleSelection={project,id};
 const input=$('#cb-plc-rule-input');
 const inputs=project.components.filter(plcInputPort).sort((a,b)=>a.tag.localeCompare(b.tag,'zh-CN',{numeric:true}));
 input.replaceChildren(new Option('选择输入通道',''),...inputs.map(c=>new Option(c.tag+' · '+plcPageName(c.pageId),c.id)));
 input.value=output.plcRule?.inputId||'';
 $('#cb-plc-rule-title').textContent='PLC 联动';
 $('#cb-plc-rule-output').textContent=output.tag+' · '+plcPageName(output.pageId);
 $('#cb-plc-rule-condition').value=String(output.plcRule?.when??1);
 $('#cb-plc-rule-manual').disabled=!output.plcRule?.enabled;
 dialog.showModal();
 input.focus();
}
function savePlcRule(enable){
 const output=plcRuleSelection?.project===project&&comp(plcRuleSelection.id);
 if(!output||output.type!=='plcDO')return;
 const inputId=$('#cb-plc-rule-input').value,when=Number($('#cb-plc-rule-condition').value);
 if(enable&&!plcInputPort(comp(inputId)))return;
 remember();
 if(enable)output.plcRule={enabled:true,inputId,when};
 else if(output.plcRule)output.plcRule.enabled=false;
 $('#cb-plc-rule').close();
 if(running)solve();
 renderAll();persist();
 if($('#cb-map-dialog').open)renderCrossMap(true);
 hint(output.tag+(enable?' 已启用 PLC 联动。':' 已恢复手动指令。'));
}
$('#cb-plc-rule form').onsubmit=event=>{event.preventDefault();savePlcRule(true);};
$('#cb-plc-rule-close').onclick=()=>$('#cb-plc-rule').close();
$('#cb-plc-rule-manual').onclick=()=>savePlcRule(false);
$('#cb-plc-rule').addEventListener('close',()=>{plcRuleSelection=null;});
root.addEventListener('click',event=>{
 const button=event.target.closest('[data-open-plc-rule]');
 if(button)openPlcRule(button.dataset.openPlcRule);
});
function plcOutputUi(output){
 const powered=running&&!!result.modules?.[output.id],closed=running&&!!result.closed?.[output.id];
 const binding=result.moduleSupplyBindings?.find(b=>b.component===output.id);
 const pins=(binding?.positive||[]).map(comp).filter(Boolean);
 const targets=outputControlTargets(project,output,identityCache||analyzeProjectIdentity(project));
 const action=lastPlcAction?.project===project&&lastPlcAction.output===output.id?lastPlcAction:null;
 const pin=output.sourceGeometry?.pin,auto=output.plcRule?.enabled;
 const request=plcOutputRequested(output,result.plcRuleInputs);
 const ruleInput=auto&&comp(output.plcRule.inputId);
 return `<h3>PLC 输出 · ${E(output.tag)}${pin?' · 端子 '+E(pin):''}</h3>
 <dl class="plc-states"><dt>${auto?'联动条件':'手动指令'}</dt><dd>${auto?E(running?plcRuleState(output,result):'自动 · 待运行'):request?'已接通':'已释放'}</dd><dt>模块供电</dt><dd>${running?(powered?'已就绪':'未就绪'):'待运行'}</dd><dt>Q 输出通路</dt><dd>${running?(closed?'已接通':'断开'):'待运行'}</dd></dl>
 <div class="field-row">
  ${auto?'':`<button type="button" data-plc-command="1" data-plc-id="${E(output.id)}" aria-pressed="${!!output.state}">接通指令</button><button type="button" data-plc-command="0" data-plc-id="${E(output.id)}" aria-pressed="${!output.state}">释放指令</button>`}
  <button type="button" data-open-plc-rule="${E(output.id)}">PLC 联动</button>
 </div>
 ${ruleInput?`<button type="button" data-focus="${E(ruleInput.id)}">定位输入 ${E(ruleInput.tag)}</button>`:''}
 ${running&&request&&!powered?'<p>指令已接通，模块供电未就绪。请检查上游电源、保护开关和安全许可。</p>':''}
 ${running&&closed&&targets.some(c=>coilTypes.includes(c.type))&&!targets.some(c=>coilTypes.includes(c.type)&&result.energized?.includes(c.id))?'<p>Q 输出已接通，相关线圈的 A1/A2 尚未得到完整供电。请核对下游串联触点和回线。</p>':''}
 ${pins.length?`<p>供电端 · ${E(plcPageName(pins[0].pageId))} · ${pins.map(p=>E(p.tag)).join(' / ')}。</p>`:''}
 ${project.documentRecognition?'<button type="button" data-open-document-power>查看外部供电与联锁</button>':''}
 ${action?`<h4>本次切换的变化</h4>${action.changes.length?plcDeviceRows(action.changes.map(({id,state})=>({c:comp(id),state}))):'<p>没有检测到线圈、触点或负载状态变化。</p>'}`:''}
 ${targets.length?`<h4>接线关联的器件</h4>${plcDeviceRows(targets.map(c=>({c,state:running?plcDeviceState(c,result):'待运行'}))) }`:'<p>已确认接线中未找到可定位的下游器件。</p>'}`;
}
function plcDeviceRows(rows){
 return '<ul class="plc-device-list">'+rows.filter(({c})=>c).map(({c,state})=>`<li><button type="button" data-focus="${E(c.id)}"><b>${E(c.tag)} · ${E(state)}</b><small>${E(plcPageName(c.pageId))} · ${E(c.sourceName||defs[c.type].name)}</small></button></li>`).join('')+'</ul>';
}
function plcActivityUi(){
 const el=$('#cb-plc-activity'),action=lastPlcAction;
 const output=action?.project===project&&comp(action.output);
 const pages=new Map();
 if(output&&running)for(const {id}of action.changes){
  const c=comp(id);
  if(c?.pageId&&c.pageId!==output.pageId&&!pages.has(c.pageId))pages.set(c.pageId,c);
 }
 el.hidden=!pages.size;
 const content=pages.size?`<b>${E(output.tag)} · 本次切换的跨页变化</b> ${[...pages.values()].map(c=>`<button type="button" data-focus="${E(c.id)}">${E(plcPageName(c.pageId))}</button>`).join(' ')}`:'';
 if(el.innerHTML!==content)el.innerHTML=content;
}
function controlRouteUi(){
 const el=$('#cb-control-route'),c=selected?.kind==='component'?comp(selected.id):null;
 if(c?.type==='plcDO'){
  const command=el.contains(document.activeElement)?document.activeElement.dataset.plcCommand:undefined;
  const html=plcOutputUi(c);
  if(el.innerHTML!==html){
   el.innerHTML=html;
   if(command!==undefined)el.querySelector(`[data-plc-command="${command}"]`)?.focus({preventScroll:true});
  }
  return;
 }
 const info=c&&coilControlRoute(project,c.id);
 if(!info){el.innerHTML='';return;}
 const coil=comp(info.coilId),output=comp(info.outputs[0]),html=['<h3>控制在哪里</h3>'];
 if(coil)html.push(`<p>${E(c.tag)} 由线圈 <b>${E(coil.tag)}</b> 的 A1/A2 控制；当前${running?(plcDeviceState(coil,result)):'尚未运行'}。</p><button data-focus="${E(coil.id)}">定位 ${E(coil.tag)} 线圈</button>`);
 else html.push(`<p>${E(info.reason)}</p>`);
 if(info.outputs.length===1){
  html.push(`<p>上游输出：<b>${E(output.tag)}</b>${output.sourceGeometry?.pin?' · 原图端子 '+E(output.sourceGeometry.pin):''}。</p>`);
  if(running&&plcOutputRequested(output,result.plcRuleInputs)&&!result.energized?.includes(coil.id)){
   if(result.modules?.[output.id]){
    html.push('<p>输出供电已就绪，线圈仍未得电。请核对输出端到 A1/A2 的接线、串联触点和回线。</p>');
   }else{
    html.push(`<p><b>${E(output.tag)} 输出供电未就绪</b>。指令已开，线圈仍未得电。请检查上游外部供电、保护开关和安全许可。</p>`);
    const binding=result.moduleSupplyBindings?.find(b=>b.component===output.id);
    const pins=(binding?.positive||[]).map(comp).filter(Boolean);
    if(pins.length){
     const page=project.pages?.find(p=>p.id===pins[0].pageId);
     html.push(`<p>输出供电端在 ${E(page?.name||'供电图页')} · ${pins.map(p=>E(p.tag)).join(' / ')}。</p>`);
    }
   }
  }
  const commands=output.plcRule?.enabled?`<button type="button" data-open-plc-rule="${E(output.id)}">PLC 联动</button>`:
   `<button data-control-command="${E(output.id)}" data-control-state="1" aria-pressed="${!!output.state}">吸合指令</button><button data-control-command="${E(output.id)}" data-control-state="0" aria-pressed="${!output.state}">释放指令</button>`;
  html.push(`<button data-focus="${E(output.id)}">定位 ${E(output.tag)} 控制输出</button><div class="field-row">${commands}</div>`);
  if(project.documentRecognition)html.push('<button type="button" data-open-document-power>查看外部供电与联锁</button>');
 }else if(info.outputs.length){html.push(`<p>${E(info.reason)}</p>`);for(const id of info.outputs)html.push(`<button data-focus="${E(id)}">定位 ${E(comp(id).tag)} 输出</button>`);}
 if(info.demo)html.push(`<p class="control-demo-note">${info.demoDisabled?'该单页演示在多图纸工程中已停用，请使用原图上游供电。':'已启用单页控制演示：使用仿真补充电源，实际模块供电未在本页画出。'}</p><button data-remove-control-demo="${E(info.demo.id)}">移除单页演示补充</button>`);
 else if(info.demoEligible)html.push(`<p>该输出的供电/公共端未在本页画出，当前指令不能使线圈得电。</p><button data-add-control-demo="${E(c.id)}">启用单页控制演示（仿真补充）</button><p class="subtle">仅补充测试供电，按原接线保留开关与联锁；不推断PLC程序或实际电压。</p>`);
 else if(info.outputs.length===1&&!project.documentRecognition)html.push(`<p class="subtle">${E(info.reason)}</p>`);
 el.innerHTML=html.join('');
}
function coilForceUi(){
 const el=$('#cb-coil-forces'),ids=running?result.forcedCoilIds||[]:[];
 el.hidden=!ids.length;
 if(ids.length){
  const labels=[...new Set(ids.map(id=>comp(id)?.tag).filter(Boolean))];
  const shown=labels.slice(0,5).join('、');
  const text=(result.unstable?'强制请求 · 求解异常':'仿真强制吸合')+' · '+shown+(labels.length>5?' 等 '+labels.length+' 个':'');
  const label=el.querySelector('span');
  if(label.textContent!==text)label.textContent=text;
 }
 const c=selected?.kind==='component'?comp(selected.id):null;
 for(const button of $$('#cb-selection [data-coil-mode]')){
  const forced=c&&coilIsForced(c);
  button.disabled=!running||!c||(button.dataset.coilMode==='auto'?!forced:forced);
 }
}
function liveUi(){coilForceUi();sheetDevices.refresh();controlRouteUi();plcActivityUi();const el=$('#cb-state'),warnings=$('#cb-warnings');if(!running){el.textContent='编辑模式 · 点击「运行仿真」开始';warnings.hidden=true;return;}
 const c=selected?.kind==='component'?comp(selected.id):null;let text='';if(c){const active=result.energized?.includes(c.id),closed=result.closed?.[c.id];
 if(c.type==='estopMulti')text=c.state?'急停：已按下并锁定 · 常闭组断开、常开组闭合':'急停：已复位 · 常闭组接通、常开组断开';else if(c.type==='estop2NC')text=c.state?'急停：已按下并锁定 · 两组常闭同时断开':'急停：已复位 · 两组常闭接通';
 else if(defs[c.type].model?.linkedEmergency){const owner=project.components.find(q=>defs[q.type]?.model?.emergencyOwner&&identityKey(q)===identityKey(c,true));text=owner?'关联急停 '+owner.tag+'：'+(owner.state?'按下 · 3–4闭合':'复位 · 3–4断开'):'主按钮未关联 · 当前可手动模拟反馈';}
 else if(c.type==='busTerminator')text='终端电阻：'+(c.ratings?.resistanceOhm??'待核对')+' Ω · 仅保留接线与阻值，不作零欧姆短接';
 else if(c.type==='canChannel9')text='CAN通道：针脚独立，内部电路与通信状态未推断';
 else if(defs[c.type].model?.medium==='optical')text='光纤物理接线 · 不参与电源通断，不推断报文或通信健康状态';
 else if(defs[c.type].model?.chargeDelay)text=windStatus(c,result);
  else if(coilTypes.includes(c.type))text=`${coilIsForced(c)?result.unstable?'强制请求 · 求解异常 · ':'强制吸合 · ':''}A1/A2：${active?'线路得电':'线路未得电'} · 关联触点：${result.contacts?.[identityKey(c)]?'动作':'释放'}${result.remaining?.[c.id]>0?' · 剩余 '+result.remaining[c.id].toFixed(1)+' 秒':''}`;
 else if(c.type==='numberedMotor3')text=c.powerPair?(active?'电机：供电路径接通':'电机：供电路径未接通'):'电机：供电端尚未确认';
 else if(c.type==='motor3')text=active?'电机：三相接通 · '+result.directions[c.id]:'电机：未满足三相供电条件';
 else if(defs[c.type].model?.changeover){const pins=defs[c.type].model.changeover,owner=project.components.find(q=>(q.type==='motorBreaker'||defs[q.type]?.model?.breakerOwner)&&identityKey(q)===identityKey(c,true));text=owner?`关联 ${c.ref||c.tag}：${pins[0]} 接 ${pins[owner.state?2:1]}`:'未找到关联断路器，转换触点保持未连接';}
 else if(defs[c.type].model?.supplyFeedback)text=active?'输入供电成立 · 直流输出有效 · 11–14接通':'输入供电未成立 · 无直流输出 · 11–12接通';
 else if(defs[c.type].model?.statusChangeover){const owner=defs[c.type].model.statusOwner?c:project.components.find(q=>defs[q.type]?.model?.statusOwner&&identityKey(q)===identityKey(c,true));text=owner?(owner.state?'模拟失效 · 11–14':'正常（本图初始）· 11–12'):'未找到关联防雷器，反馈触点保持未连接';}
 else if(referenceTypes.includes(c.type))text=`关联 ${c.ref||c.tag}：${result.contacts?.[identityKey(c,true)]?'动作':'释放'} · ${c.type==='changeover'?changeoverPins(c)[0]+'接'+changeoverPins(c)[result.contacts?.[identityKey(c,true)]?2:1]:closed?'触点闭合':'触点断开'}`;
 else if(['dc','ac','threephase'].includes(c.type))text=documentSupplyPlan(project).suppressed.some(q=>q.component===c.id)?'跨页供电接口：由上游回路供电，本页测试源已停用':'电源：'+(c.state?'接通':'关闭');
 else if(c.type==='motor6')text=(result.motorTerminalStates?.[c.id]||['未接入三相','未接入三相']).map((s,i)=>'第'+(i+1)+'组：'+s).join('；')+'。仅表示端子接线，不推断转速及内部绕组接法。';
 else if(c.type==='plcDI')text='原始输入：'+(active?'1':'0');
 else if(defs[c.type].model?.positionTable){const names=c.positions||c.sourceGeometry?.positions||[],t=c.positionTable||c.sourceGeometry?.positionTable||[],p=c.position??0,on=t.map((r,i)=>r?.[p]===true?i+1:0).filter(Boolean);text=(names[p]??'?')+'位：'+(defs[c.type].model.changeoverPoles?Array.from({length:Math.ceil(t.length/2)},(_,k)=>'触点'+(k+1)+(t[2*k]?.[p]===true?(t[2*k+1]?.[p]===true?'两边都接':'接常闭端'):t[2*k+1]?.[p]===true?'接常开端':'悬空')).join('、'):on.length?'触点'+on.join('、')+'闭合，其余断开':'各触点断开');}
 else if(c.type==='selectorLR')text=c.position===-1?'左-CCW：触点1闭合、触点2断开':c.position===1?'右-CW：触点2闭合、触点1断开':'中位停止：两组断开';
 else if(c.type==='selector')text='公共端 C → '+(c.state?'2':'1');
 else if((['breaker','breaker2','breaker3','breaker4','motorBreaker'].includes(c.type)||defs[c.type]?.model?.breakerOwner))text=(c.faulted?'已脱扣':c.state?'已合闸':'已分闸')+(c.type==='motorBreaker'?' · 主极与13–14'+(c.state?'闭合，21–22断开':'断开，21–22闭合'):'');
 else if(defs[c.type].model?.brakingThermal)text=(thermalTripped(project,c,identityCache||analyzeProjectIdentity(project))?'模拟过温 · Th1–Th2断开':'图示常闭 · Th1–Th2接通')+'；关联组件 '+(c.ref||c.tag)+'，温度未计算';
 else if(family(c)==='thermal')text=(thermalTripped(project,c,identityCache||analyzeProjectIdentity(project))?'已脱扣 · 95–96断开，97–98闭合':'已复位 · 95–96闭合，97–98断开')+(defs[c.type].model?.thermalOwner?' · 三条热元件主回路仍各自贯通，负载由外部接触器切断':'');
 else if(c.type==='fuse')text=c.state?'熔断 · 开路':'正常 · 导通';
 else if(defs[c.type].model?.twistCam||defs[c.type].model?.phaseMonitor)text=windStatus(c,result);
  else if(c.type==='plcDO')text='';
  else if(manualTypes.includes(c.type))text=c.faulted?'保护脱扣':momentaryTypes.includes(c.type)?(c.state?'已按下':'已松开'):(closed?'接通':'断开');
 else if(defs[c.type].model?.thresholdChangeover)text=`湿度 ${c.value} / 设定 ${c.setpoint} %RH · L–${Number(c.value)>=Number(c.setpoint)?'2':'3'} 接通`;
 else if(defs[c.type].model?.threshold)text=`${defs[c.type].model.valueLabel||'环境'} ${c.value} / ${defs[c.type].model.setpointLabel||'设定'} ${c.setpoint} ${defs[c.type].model.unit} · ${closed?'闭合':'断开'}`;
 else if(defs[c.type].model?.status)text=c.state?'模拟失效 · 11–12':'正常 · 11–14';
 else if(defs[c.type].model&&Object.keys(defs[c.type].model).length===0)text='接口边界 · 内部功能未建模';
 else text='状态：'+(active?'得电 / 动作':closed?'通路闭合':'未得电');
 }else text=`运行中 · ${result.energized?.length||0} 个器件得电`;
 el.textContent=text;warnings.hidden=!result.warnings?.length;warnings.textContent=result.warnings?.join('；')||'';
}
function renderAll(){overviewModel=null;bindSourceLabels(project);wireColors=wireKinds(project);identityCache=analyzeProjectIdentity(project);modeUi();selectionUi();liveUi();draw();}
function viewPoint(e){const box=svg.getBoundingClientRect();return {x:camera.x+(e.clientX-box.left)/camera.scale,y:camera.y+(e.clientY-box.top)/camera.scale};}
const snap=n=>Math.round(n/10)*10;
function fit(forceFull=false){if(isOverview()){overviewFit();return;}const sheet=activeSheet();if(sheet){placeSheet(sheet,'page');return;}const cs=project.components;if(!cs.length&&!project.background){camera={x:-40,y:-40,scale:1};draw();return;}const minX=Math.min(...cs.map(c=>c.x),project.background?.x??Infinity,...(project.pages||[]).map(p=>p.x))-170,minY=Math.min(...cs.map(c=>c.y),project.background?.y??Infinity,...(project.pages||[]).map(p=>p.y))-70,maxX=Math.max(...cs.map(c=>c.x+(c.sourceLayout?.width||defs[c.type].width||(c.type==='threephase'?160:100))),project.background?project.background.x+project.background.width:-Infinity,...(project.pages||[]).map(p=>p.x+p.width))+110,maxY=Math.max(...cs.map(c=>c.y+(c.sourceLayout?.height||defs[c.type].height||100)),project.background?project.background.y+project.background.height:-Infinity,...(project.pages||[]).map(p=>p.y+p.height))+80;const w=wrap.clientWidth||900,h=wrap.clientHeight||600,s=Math.min(1.4,(w-30)/(maxX-minX),(h-30)/(maxY-minY));if(w<550&&s<.65&&!forceFull&&!project.background){const target=project.components.find(c=>c.type==='buttonNO')||project.components.find(c=>coilTypes.includes(c.type))||cs[0];camera={x:target.x+50-w/.65/2,y:minY,scale:.65};}else camera={x:minX-(w/s-(maxX-minX))/2,y:minY-(h/s-(maxY-minY))/2,scale:Math.max(.03,s)};draw();}
function zoom(f,cx=wrap.clientWidth/2,cy=wrap.clientHeight/2){if(activeSheet())sheetPlacement='manual';const old=camera.scale,newScale=Math.max(isOverview()?.001:.03,Math.min(4,old*f));camera.x+=cx/old-cx/newScale;camera.y+=cy/old-cy/newScale;camera.scale=newScale;draw();}
function centerCanvas(point){
 if(activeSheet())sheetPlacement='manual';
 const scale=Math.max(.85,camera.scale);
 camera={x:point.x-wrap.clientWidth/scale/2,y:point.y-wrap.clientHeight/scale/2,scale};
}
function selectDrawingDevice(id,{reveal=true}={}){
 selected={kind:'component',id};
 if(reveal)sheetDevices.reveal(id);
}
async function focus(id,options){
 const c=comp(id),owner=project;
 if(!c)return;
 if(project.documentRecognition&&(isOverview()||c.pageId!==activeSheet()?.id)){
  const request=originalPageRequest+1;
  await showDocumentPage(c.pageId);
  if(request!==originalPageRequest||owner!==project||activeSheet()?.id!==c.pageId||!comp(id))return;
 }
 selectDrawingDevice(id,options);
 centerCanvas({x:c.x+50,y:c.y+50});
 renderAll();
}
function setTool(value){if(value==='wire'&&activeSheet()&&sheetView==='original')sheetView='overlay';tool=value;pending=null;bends=[];if(value==='wire'&&running)setRunning(false);modeUi();draw();hint(value==='wire'?'点击起点端子，再点终点端子；空白处可加折点。点击已有导线可接入分支。Esc取消。':value==='pan'?'拖动画布平移，滚轮或双指缩放。':'点击选择元件，拖动调整位置；R旋转，Delete删除。');}
function add(type,preset=null){if(isOverview()){hint('在总图中查看与操作元件；进入单页后编辑接线和位置。');return;}remember();if(running)setRunning(false);const x=snap(camera.x+wrap.clientWidth/camera.scale*.45),y=snap(camera.y+wrap.clientHeight/camera.scale*.42);let px=x,py=y;for(let n=0;n<80;n++){const col=n%5-2,row=Math.floor(n/5);const cx=n===0?x:x+col*180,cy=n===0?y:y+row*150;if(!project.components.some(c=>Math.abs(c.x-cx)<125&&Math.abs(c.y-cy)<120)){px=cx;py=cy;break;}}let c=defaultComponent(type,px,py,project.components);if(preset)c=applyDrawingPreset(c,preset);if(project.documentRecognition)c.pageId=project.documentRecognition.activePage;project.components.push(c);selected={kind:'component',id:c.id};tool='select';persist();renderAll();hint('已放置 '+(preset?.model||preset?.name||defs[type].name)+'；可拖动并点击端子接线。');$('.builder-palette').classList.remove('open');}
function removeSelection(){if(isOverview()){hint('在总图中查看与操作元件；进入单页后编辑接线和位置。');return;}if(!selected)return;remember();if(selected.kind==='component'){project.components=project.components.filter(c=>c.id!==selected.id);project.wires=project.wires.filter(w=>w.from.component!==selected.id&&w.to.component!==selected.id);if(project.referenceArchive){project.referenceArchive.wires=project.referenceArchive.wires.filter(w=>w.from.component!==selected.id&&w.to.component!==selected.id);project.referenceArchive.links=project.referenceArchive.links.filter(l=>l.a!==selected.id&&l.b!==selected.id);}}else project.wires=project.wires.filter(w=>w.id!==selected.id);selected=null;runtime={};if(running)solve();persist();renderAll();}
function rotate(){if(isOverview()){hint('在总图中查看与操作元件；进入单页后编辑接线和位置。');return;}const c=selected?.kind==='component'?comp(selected.id):null;if(!c)return;remember();c.rotation=((c.rotation||0)+90)%360;persist();draw();}
function setCoilForce(c,force){
 if(!running||!canForceCoil(c))return;
 const key=identityKey(c);
 const ids=(result.forcedCoilIds||[]).filter(id=>{
  const other=comp(id);
  return other&&identityKey(other)!==key;
 });
 if(force)ids.push(c.id);
 runtime={...runtime,forcedCoilIds:ids};
 solve();liveUi();draw();
 const status=result.unstable&&force?'强制请求已加入，当前回路求解异常。':
  force?'已强制吸合 '+c.tag+'，关联触点随动。':'已恢复 '+c.tag+' 的线路控制。';
 hint(status);
}
$('#cb-coil-forces').querySelector('button').onclick=()=>{
 if(!running)return;
 runtime={...runtime,forcedCoilIds:[]};
 solve();liveUi();draw();
 hint('已恢复所有线圈的线路控制。');
};
$('#cb-selection').addEventListener('click',event=>{
 const button=event.target.closest('[data-coil-mode]');
 if(button&&selected?.kind==='component')setCoilForce(comp(selected.id),button.dataset.coilMode==='force');
});
function toggleFusePole(id,pole){
 const c=comp(id);
 if(!running||!defs[c?.type]?.model?.fusePairs?.[pole])return;
 remember();
 c.blownPoles=(c.blownPoles||0)^(1<<pole);
 solve();renderAll();persist();
}
function operate(id,action='toggle',pressed=false){const c=comp(id);if(!c)return;if(!running){hint('请先运行仿真；编辑模式下可以移动元件与修改属性。');return;}if(!manualTypes.includes(c.type))return;if(c.type==='plcDO'&&c.plcRule?.enabled){hint('此输出已启用 PLC 联动，可在联动面板恢复手动。');return;}if(documentSupplyPlan(project).suppressed.some(q=>q.component===c.id)){hint('此处由跨页上游供电，请操作上游电源或保护开关。');return;}
 if(defs[c.type].model?.linkedEmergency){const owner=project.components.find(q=>defs[q.type]?.model?.emergencyOwner&&identityKey(q)===identityKey(c,true));if(owner){operate(owner.id,action,pressed);return;}}
 const beforeOutput=c.type==='plcDO'?result:null;
 if(defs[c.type].model?.brakingThermal){const identity=analyzeProjectIdentity(project),hot=action==='hot'?true:action==='cool'?false:!thermalTripped(project,c,identity);for(const other of project.components)if(defs[other.type].model?.brakingThermal&&identity.key(other)===identity.key(c)){other.state=hot;}}else if(family(c)==='thermal'){const identity=analyzeProjectIdentity(project),tripped=action==='trip'?true:action==='reset'?false:!thermalTripped(project,c,identity);for(const other of project.components)if(family(other)==='thermal'&&identity.key(other)===identity.key(c)){other.state=tripped;other.faulted=tripped;}}else if(defs[c.type].model?.positionTable){const n=(c.positions||c.sourceGeometry?.positions||[]).length||1;c.position=/^pos-\d+$/.test(action)?Math.min(n-1,Number(action.slice(4))):((c.position??0)+1)%n;}else if(defs[c.type].model?.selectorLR||defs[c.type].model?.twistCam)c.position=action==='left'?-1:action==='right'?1:action==='center'?0:[-1,0,1][([-1,0,1].indexOf(c.position??0)+1)%3];else if(momentaryTypes.includes(c.type))c.state=pressed;else if(action==='trip'){c.state=false;c.faulted=true;}else if(action==='reset'){c.state=(['breaker','breaker2','breaker3','breaker4','motorBreaker'].includes(c.type)||defs[c.type]?.model?.breakerOwner);c.faulted=false;}else {c.state=!c.state;c.faulted=false;}
 if(c.type==='motorBreaker'){const id=analyzeProjectIdentity(project);for(const other of project.components)if(other.type==='motorBreaker'&&id.key(other)===id.key(c)){other.state=c.state;other.faulted=c.faulted;}}solve();
 if(beforeOutput){
  const changes=project.components.filter(target=>target.id!==c.id&&
   (coilTypes.includes(target.type)||referenceTypes.includes(target.type)||loadTypes.includes(target.type))&&
   plcDeviceState(target,beforeOutput)!==plcDeviceState(target,result))
   .map(target=>({id:target.id,state:plcDeviceState(target,result)}));
  lastPlcAction={project,output:c.id,changes};
 }
 liveUi();draw();if(!momentaryTypes.includes(c.type))persist();}
function connect(end){if(!pending){pending=end;bends=[];cursor=endpoint(end);hint('已选起点，请点击终点端子。');draw();return;}if(pending.component===end.component&&pending.port===end.port){pending=null;bends=[];draw();return;}
 if(project.wires.some(w=>w.from.component===pending.component&&w.from.port===pending.port&&w.to.component===end.component&&w.to.port===end.port||w.to.component===pending.component&&w.to.port===pending.port&&w.from.component===end.component&&w.from.port===end.port)){hint('这两个端子已经相连');pending=null;bends=[];draw();return;}
 remember();project.wires.push({id:crypto.randomUUID(),from:{...pending},to:{...end},points:bends.map(p=>({...p}))});pending=null;bends=[];persist();renderAll();hint('导线已接通；可以继续连接其他端子。');}
function branchWire(id,p){const w=project.wires.find(w=>w.id===id);if(!w)return;if(w.confirmed===false){hint('请先核对并确认这根电缆芯线，再建立分支。');return;}const points=route(w);let best=null;for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/l)):0,q={x:a.x+t*dx,y:a.y+t*dy},distance=Math.hypot(p.x-q.x,p.y-q.y);if(!best||distance<best.distance)best={q,i,distance};}if(!best)return;
 const a=points[0],b=points.at(-1);if(Math.hypot(best.q.x-a.x,best.q.y-a.y)<12/camera.scale){connect(w.from);return;}if(Math.hypot(best.q.x-b.x,best.q.y-b.y)<12/camera.scale){connect(w.to);return;}
 remember();const q=best.q,c=defaultComponent('junction',q.x-50,q.y-50,project.components),pageId=project.documentRecognition?.activePage;if(pageId)c.pageId=pageId;project.components.push(c);const end={component:c.id,port:'1'},pageInfo=pageId?{pageId}:{};project.wires=project.wires.filter(item=>item.id!==id);project.wires.push({id:crypto.randomUUID(),from:w.from,to:end,points:points.slice(1,best.i),...pageInfo},{id:crypto.randomUUID(),from:end,to:w.to,points:points.slice(best.i,-1),...pageInfo});if(pending){project.wires.push({id:crypto.randomUUID(),from:{...pending},to:end,points:bends,...pageInfo});pending=null;bends=[];}else{pending=end;cursor=q;}persist();renderAll();hint('已建立实心连接点；经过此点的支路电气相连。');}

function sheetPressCurrent(press){
 return visible&&press.owner===project&&press.running===running&&press.request===originalPageRequest&&
  activeSheet()?.id===press.page&&tool==='select'&&!$('#cb-sheet-locations').open;
}
function beginSheetPress(e,id,port){
 const page=activeSheet();
 if(!page||e.pointerType!=='mouse'||tool!=='select')return null;
 const earlier=pendingSheetPress;
 const double=earlier?.id===id&&sheetPressCurrent(earlier)&&performance.now()-earlier.releasedAt<=sheetDoubleClickMs&&
  Math.hypot(e.clientX-earlier.x,e.clientY-earlier.y)<=12;
 if(double){clearTimeout(earlier.singleTimer);pendingSheetPress=null;}
 return {id,port:port||(double?earlier.port:undefined),owner:project,page:page.id,request:originalPageRequest,
  running,double,x:e.clientX,y:e.clientY};
}
function releaseSheetHold(press){
 if(!press)return;
 clearTimeout(press.holdTimer);
 if(press.held&&press.owner===project&&running)operate(press.id,'hold',false);
}
function finishSheetPress(press,cancelled){
 releaseSheetHold(press);
 if(press.held||cancelled||!sheetPressCurrent(press))return;
 if(press.double){showRelatedLocations(press.id,press.port);return;}
 press.releasedAt=performance.now();
 pendingSheetPress=press;
 press.singleTimer=setTimeout(()=>{
  if(pendingSheetPress===press)pendingSheetPress=null;
  if(!running||!sheetPressCurrent(press))return;
  const c=comp(press.id);
  if(!c||!manualTypes.includes(c.type))return;
  if(momentaryTypes.includes(c.type)){
   operate(c.id,'hold',true);
   operate(c.id,'hold',false);
  }else operate(c.id);
 },sheetDoubleClickMs);
}
const pointers=new Map();
svg.addEventListener('pointerdown',e=>{if(e.button!==0||tool==='select'&&e.target.closest('[data-cross-index]'))return;svg.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){releaseSheetHold(gesture?.sheetPress);if(gesture?.kind==='hold')operate(gesture.id,'hold',false);const[a,b]=[...pointers.values()];gesture={kind:'pinch',distance:Math.hypot(a.x-b.x,a.y-b.y),camera:{...camera}};return;}
 if(activeSheet()&&sheetView==='original'&&sheetBackground(activeSheet())){
  gesture={kind:'pan',x:e.clientX,y:e.clientY,camera:{...camera}};
  return;
 }
 const trace=e.target.closest('[data-trace]'),candidate=e.target.closest('[data-candidate]');if(tool==='select'&&(trace||candidate)){selected={kind:trace?'trace':'candidate',id:trace?trace.dataset.trace:candidate.dataset.candidate};renderAll();$('.builder-inspector').classList.add('open');$('#cb-props').setAttribute('aria-expanded','true');return;}
 const p=viewPoint(e),port=e.target.closest('[data-port]'),device=e.target.closest('[data-component]'),wire=e.target.closest('[data-wire]');
 if(isOverview()){const page=e.target.closest('[data-overview-page]');if(page){showDocumentPage(page.dataset.overviewPage);gesture={kind:'inspect'};return;}if(tool==='wire'){hint('进入单页后编辑接线；总图中保留完整网络。');gesture={kind:'inspect'};return;}if(device&&!running&&tool!=='pan'){selected={kind:'component',id:device.dataset.component};selectionUi();liveUi();draw();gesture={kind:'inspect'};return;}}
 if(tool==='wire'){if(port)connect({component:port.dataset.owner,port:port.dataset.port});else if(wire)branchWire(wire.dataset.wire,p);else if(pending){bends.push({x:snap(p.x),y:snap(p.y)});cursor=p;draw();}gesture={kind:'wire'};return;}
 if(device&&tool!=='pan'){const id=device.dataset.component,c=comp(id);selectDrawingDevice(id);if(running&&(coilTypes.includes(c.type)||referenceTypes.includes(c.type)||defs[c.type].model?.fusePairs)){$('.builder-inspector').classList.add('open');$('#cb-props').setAttribute('aria-expanded','true');$('.builder-palette').classList.remove('open');}selectionUi();liveUi();
 const press=beginSheetPress(e,id,port?.dataset.port);
 if(press){
  gesture=running?{kind:'sheet-press',sheetPress:press}:{kind:'move',id,start:p,x:c.x,y:c.y,moved:false,sheetPress:press};
  if(running&&!press.double&&momentaryTypes.includes(c.type))press.holdTimer=setTimeout(()=>{
   if(gesture?.sheetPress!==press||gesture.cancel||!sheetPressCurrent(press))return;
   press.held=true;
   operate(id,'hold',true);
  },sheetDoubleClickMs);
  draw();return;
 }
 if(running){if(momentaryTypes.includes(c.type)){operate(id,'hold',true);gesture={kind:'hold',id};}else if(c.type==='estop'){operate(id);gesture={kind:'latched',id};}else{gesture={kind:'operate',id,x:e.clientX,y:e.clientY};draw();}}else{gesture={kind:'move',id,start:p,x:c.x,y:c.y,moved:false};draw();}return;}
 if(wire&&tool==='select'){selected={kind:'wire',id:wire.dataset.wire};renderAll();return;}
 gesture={kind:'pan',x:e.clientX,y:e.clientY,camera:{...camera}};if(!device){selected=null;selectionUi();liveUi();draw();}
});
svg.addEventListener('pointermove',e=>{const p=viewPoint(e);cursor=p;if(tool==='wire'&&!pointers.has(e.pointerId)){if(pending){const a=endpoint(pending),preview=svg.querySelector('.wire-preview');const y=(a.y+cursor.y)/2;const pts=bends.length?[a,...bends,cursor]:[a,{x:a.x,y},{x:cursor.x,y},cursor];preview?.setAttribute('d',pathOf(pts));}return;}if(!pointers.has(e.pointerId)||!gesture)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2&&gesture.kind==='pinch'){const[a,b]=[...pointers.values()],box=svg.getBoundingClientRect(),f=Math.hypot(a.x-b.x,a.y-b.y)/Math.max(1,gesture.distance);camera={...gesture.camera};zoom(f,(a.x+b.x)/2-box.left,(a.y+b.y)/2-box.top);return;}
 if(gesture.kind==='move'){const dx=p.x-gesture.start.x,dy=p.y-gesture.start.y;if(Math.hypot(dx,dy)>3){if(!gesture.moved){remember();gesture.moved=true;}const c=comp(gesture.id);c.x=snap(gesture.x+dx);c.y=snap(gesture.y+dy);draw();}}
 if(gesture.kind==='pan'){if(activeSheet())sheetPlacement='manual';camera.x=gesture.camera.x-(e.clientX-gesture.x)/camera.scale;camera.y=gesture.camera.y-(e.clientY-gesture.y)/camera.scale;draw();}
 if(gesture.kind==='sheet-press'&&Math.hypot(e.clientX-gesture.sheetPress.x,e.clientY-gesture.sheetPress.y)>8)gesture.cancel=true;
 if(gesture.kind==='operate'&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>8)gesture.cancel=true;
});
function endPointer(e){if(gesture?.sheetPress)finishSheetPress(gesture.sheetPress,gesture.moved||gesture.cancel);if(gesture?.kind==='hold')operate(gesture.id,'hold',false);if(gesture?.kind==='operate'&&!gesture.cancel)operate(gesture.id);if(gesture?.kind==='move'&&gesture.moved)persist();pointers.delete(e.pointerId);gesture=null;}
svg.addEventListener('pointerup',endPointer);svg.addEventListener('pointercancel',e=>{releaseSheetHold(gesture?.sheetPress);if(gesture?.kind==='hold')operate(gesture.id,'hold',false);pointers.delete(e.pointerId);gesture=null;});
svg.addEventListener('wheel',e=>{e.preventDefault();const box=svg.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0015),e.clientX-box.left,e.clientY-box.top);},{passive:false});
root.addEventListener('click',e=>{const pb=e.target.closest('[data-add-preset]'),pole=e.target.closest('[data-fuse-pole]');if(pb){const preset=drawingCatalogById[pb.dataset.addPreset];if(preset)add(preset.type,preset);return;}if(pole){if(selected?.kind==='component')toggleFusePole(selected.id,Number(pole.dataset.fusePole));return;}const command=e.target.closest('[data-control-command]'),demo=e.target.closest('[data-add-control-demo]'),removeDemo=e.target.closest('[data-remove-control-demo]');if(command){const info=selected?.kind==='component'?coilControlRoute(project,selected.id):null,target=comp(command.dataset.controlCommand);if(!target||target.plcRule?.enabled||info?.outputs.length!==1||info.outputs[0]!==target.id){hint('控制路径已变化，请重新定位核对。');return;}if(!running)setRunning(true);if(target.state!==(command.dataset.controlState==='1'))operate(target.id);else liveUi();hint('已切换 '+target.tag+' 的手动输出指令；线圈按供电和实际接线决定是否吸合。');return;}if(demo||removeDemo){try{const incoming=demo?addCoilControlDemo(project,demo.dataset.addControlDemo):removeCoilControlDemo(project,removeDemo.dataset.removeControlDemo);remember();project=incoming;runtime={};setRunning(true);hint(demo?'已启用明确标记的单页测试供电；可以操作吸合/释放指令。':'已移除单页演示补充，恢复原图接线。');}catch(error){hint(error.message);}return;}const a=e.target.closest('[data-add]'),t=e.target.closest('[data-tool]'),focusButton=e.target.closest('[data-focus]'),action=e.target.closest('[data-action]');if(a)add(a.dataset.add);if(t)setTool(t.dataset.tool);if(focusButton)focus(focusButton.dataset.focus);if(action&&action.dataset.action!=='hold'){const c=selected?.kind==='component'?comp(selected.id):null;switch(action.dataset.action){case 'confirm-wire':{const w=project.wires.find(w=>w.id===selected?.id);if(w&&w.confirmed===false){remember();if(running)setRunning(false);w.confirmed=true;persist();renderAll();hint('这根电缆芯线已确认，其他芯线仍独立核对。');}break;}case 'trace-convert':convertCandidate();break;case 'trace-wire':confirmTrace();break;case 'trace-exclude':excludeTrace();break;case 'delete':removeSelection();break;case 'rotate':rotate();break;case 'duplicate':if(c){remember();const copy={...c,...defaultComponent(c.type,c.x+140,c.y+40,project.components),ratings:c.ratings?structuredClone(c.ratings):undefined,description:c.description,rotation:c.rotation,ref:c.ref,delay:c.delay,value:c.value,setpoint:c.setpoint};if(defs[c.type].reference)copy.tag=c.tag;project.components.push(copy);selected={kind:'component',id:copy.id};persist();renderAll();}break;default:if(c)operate(c.id,action.dataset.action);}}
});
root.addEventListener('pointerdown',e=>{if(e.target.closest('[data-action="hold"]')){e.target.setPointerCapture(e.pointerId);spacePress=selected?.id;operate(spacePress,'hold',true);}});
root.addEventListener('pointerup',e=>{if(spacePress&&e.target.closest('[data-action="hold"]')){operate(spacePress,'hold',false);spacePress=null;}});
root.addEventListener('pointercancel',()=>{if(spacePress){operate(spacePress,'hold',false);spacePress=null;}});
root.addEventListener('change',e=>{const key=e.target.dataset.prop,c=selected?.kind==='component'?comp(selected.id):null;if(!key||!c)return;remember();const value=['value','setpoint','low','high'].includes(key)?Number(e.target.value):key==='delay'?Math.max(0,Math.min(3600,Number(e.target.value)||0)):e.target.value.trim();if(key==='tag'&&!value){hint('位号不能为空');return;}if(key==='tag'&&coilTypes.includes(c.type)&&project.components.some(x=>x.id!==c.id&&coilTypes.includes(x.type)&&x.tag===value&&x.pageId===c.pageId&&(x.installation||'')===(c.installation||'')&&(x.location||'')===(c.location||''))){hint('不同线圈不能使用相同位号；请通过触点的关联线圈选择联动对象。');renderAll();return;}if(key==='tag'&&c.type==='motorBreaker'&&project.components.some(x=>x.id!==c.id&&x.type===c.type&&x.tag===value&&x.pageId===c.pageId&&(x.installation||'')===(c.installation||'')&&(x.location||'')===(c.location||''))){hint('已有同位号保护断路器，请使用现有器件及其辅助端子。');return;}const old=c.tag;c[key]=value;if(key==='tag'&&c.type==='motorBreaker'){const candidate=project.traceDraft?.candidates.find(x=>x.code===value);if(candidate)materializeCandidate(project,candidate.id,c.type,defaultComponent);}if(key==='ref')c.tag=value||c.tag;if(key==='tag'&&(c.type==='motorBreaker'||defs[c.type]?.model?.breakerOwner))for(const other of project.components)if(defs[other.type].model?.linkedBreaker&&other.ref===old&&other.pageId===c.pageId&&(other.installation||'')===(c.installation||'')&&(other.location||'')===(c.location||'')){other.ref=value;other.tag=value;}if(key==='tag'&&coilTypes.includes(c.type))for(const other of project.components)if(other.ref===old&&other.pageId===c.pageId&&(other.installation||'')===(c.installation||'')&&(other.location||'')===(c.location||'')){other.ref=value;other.tag=value;}runtime={};if(running)solve();persist();renderAll();});
$('#cb-search').oninput=renderPalette;$('#cb-library-scope').onchange=renderPalette;$('#cb-run').onclick=()=>setRunning(!running);$('#cb-fit').onclick=()=>fit(true);$('#cb-zoom-in').onclick=()=>zoom(1.25);$('#cb-zoom-out').onclick=()=>zoom(.8);$('#cb-rotate').onclick=rotate;$('#cb-delete').onclick=removeSelection;
function history(back=true){const from=back?undo:redo,to=back?redo:undo;if(!from.length)return;to.push(clone());project=from.pop();selected=null;runtime={};if(running)solve();persist();renderAll();}
$('#cb-undo').onclick=()=>history(true);$('#cb-redo').onclick=()=>history(false);
$('#cb-review-page').onclick=()=>{remember();for(const w of project.wires)if(!project.documentRecognition||w.pageId===project.documentRecognition.activePage&&!w.simulationOnly)w.confirmed=true;setRunning(true);persist();hint(project.documentRecognition?'已启用当前页已核对接线；其他图页、跨页接线和器件身份分别核对，未知内部逻辑保持隔离。':project.pageRecognition?.mode==='signal-wiring'?'已启用识别接线，显示供电与连接路径；信号通道和现场反馈内部保持隔离，不生成压力或I/O数值。':'已启用本页接线。输出接口手动启停；保护开关分合/脱扣；压差输出手动切换。PLC内部供电和公共端使用仿真补充，不属于本页原图线路。');};
$('#cb-new').onclick=()=>{remember();project={schema:'circuit-builder/1',name:'新建电路',components:[],wires:[],notes:[]};selected=null;runtime={};running=false;pending=null;persist();renderAll();fit();hint('从左侧选择电源和元件，点击端子开始接线。');};
$('#cb-name').onchange=e=>{remember();project.name=e.target.value.trim()||'未命名电路';persist();};
$('#cb-example').onchange=e=>{const example=examples.find(x=>x.id===e.target.value);if(!example)return;remember();project=example.make();selected={kind:'component',id:project.components.find(c=>momentaryTypes.includes(c.type)||c.type==='switch')?.id};runtime={};running=true;pending=null;tool='select';solve();persist();renderAll();fit();e.target.value='';hint('已载入 '+example.name+'，可直接操作。原工程可用撤销恢复；窄屏可拖动查看其余回路。');};
$('#cb-export').onclick=()=>{const copy=clone();for(const c of copy.components)if(momentaryTypes.includes(c.type))c.state=false;const blob=new Blob([JSON.stringify(copy,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=(project.name||'电路')+'.circuit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);hint('已导出符号、端子、接线、关联关系与参数。');};
$('#cb-import').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>50*1024*1024)throw Error('电路工程超过50 MB');const p=JSON.parse(await file.text());if(p.schema==='circuit-workbench/1')throw Error('这是图纸备份，请到「PDF 图纸 → 恢复图纸」打开');validateProject(p);remember();project=p;selected=null;runtime={};running=false;pending=null;persist();renderAll();await ensureDocumentSections();const repair=[await repairSavedLinkage(),await repairSavedSheetWiring()].filter(Boolean).join(' ');if(project.documentRecognition)await showDocumentPage(project.documentRecognition.activePage);else fit();hint(repair||'电路工程已恢复。图纸资料可单独查阅。');}catch(error){hint('导入失败：'+error.message);}finally{e.target.value='';}};
$('#cb-close-props').onclick=()=>{$('.builder-inspector').classList.remove('open');$('#cb-props').setAttribute('aria-expanded','false');$('#cb-props').focus();};
$('#cb-library').onclick=()=>{$('.builder-palette').classList.toggle('open');$('.builder-inspector').classList.remove('open');};$('#cb-props').onclick=()=>{const open=$('.builder-inspector').classList.toggle('open');$('#cb-props').setAttribute('aria-expanded',String(open));$('.builder-palette').classList.remove('open');};
function textInput(target){return ['INPUT','TEXTAREA','SELECT'].includes(target?.tagName);}
window.addEventListener('keydown',e=>{if(!visible||$('#cb-map-dialog').open||$('#cb-sheet-finder').open||$('#cb-sheet-locations').open||$('#cb-plc-rule').open||svg.dataset.sheetView==='original'||textInput(e.target)||e.target.closest?.('#cb-sheet-device-panel'))return;const port=e.target.closest?.('[data-port]'),device=e.target.closest?.('[data-component]'),hold=e.target.closest?.('[data-action="hold"]');if([' ','Enter'].includes(e.key)&&(port||device||hold)){e.preventDefault();if(e.repeat)return;if(port){setTool('wire');connect({component:port.dataset.owner,port:port.dataset.port});}else{const id=hold?selected?.id:device.dataset.component;if(!id)return;selectDrawingDevice(id);selectionUi();if(momentaryTypes.includes(comp(id)?.type)){spacePress=id;operate(id,'hold',true);}else operate(id);}return;}if(e.key==='Escape'){pending=null;bends=[];setTool('select');$('.builder-palette').classList.remove('open');$('.builder-inspector').classList.remove('open');}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();history(!e.shiftKey);}else if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();removeSelection();}else if(e.key.toLowerCase()==='r')rotate();else if(e.key.toLowerCase()==='w')setTool('wire');else if(e.key.toLowerCase()==='v')setTool('select');});
window.addEventListener('keyup',e=>{if([' ','Enter'].includes(e.key)&&spacePress){operate(spacePress,'hold',false);spacePress=null;}});
window.addEventListener('blur',()=>{for(const c of project.components)if(momentaryTypes.includes(c.type))c.state=false;spacePress=null;if(running)solve();});
function switchWorkspace(builder){if(!builder)sheetDevices.release();document.getElementById('trace-workspace').hidden=true;document.getElementById('open-trace').setAttribute('aria-pressed','false');document.body.classList.remove('trace-active');visible=builder;root.hidden=!builder;document.getElementById('pdf-workspace').hidden=builder;document.body.classList.toggle('builder-active',builder);document.getElementById('open-builder').setAttribute('aria-pressed',builder);document.getElementById('open-drawings').setAttribute('aria-pressed',!builder);if(builder){setTimeout(()=>{fit();renderAll();},0);document.getElementById('status').textContent='电路搭建 · 本机自动保存 · '+catalog.length+'种元件与接口符号';}}
document.getElementById('open-builder').onclick=()=>switchWorkspace(true);document.getElementById('open-drawings').onclick=()=>{switchWorkspace(false);window.dispatchEvent(new Event('refresh-pdf-library'));};
document.getElementById('open-trace').onclick=()=>{sheetDevices.release();visible=false;root.hidden=true;document.getElementById('pdf-workspace').hidden=true;document.getElementById('trace-workspace').hidden=false;document.body.classList.remove('builder-active');document.body.classList.add('trace-active');for(const id of ['open-builder','open-drawings'])document.getElementById(id).setAttribute('aria-pressed','false');document.getElementById('open-trace').setAttribute('aria-pressed','true');document.getElementById('status').textContent='自动追线 · PDF与校对结果保存在本机';window.dispatchEvent(new Event('open-pdf-trace'));};
let resizeTimer;
new ResizeObserver(()=>{
 clearTimeout(resizeTimer);
 resizeTimer=setTimeout(()=>{
  if(!visible)return;
  const sheet=activeSheet();
  if(!sheet)fit();
  else if(sheetPlacement==='manual')draw();
  else placeSheet(sheet,sheetPlacement);
 },100);
}).observe(wrap);
function tick(now){if(visible&&running&&now-lastFrame>=90){lastFrame=now;solve();const signature=JSON.stringify([result.coils,result.contacts,result.energized,result.closed,result.modules,result.plcRuleInputs,result.wireStates,Object.fromEntries(Object.entries(result.remaining||{}).map(([k,v])=>[k,v.toFixed(1)])),result.warnings]);if(signature!==lastSignature){lastSignature=signature;liveUi();draw();if($('#cb-map-dialog').open&&(mapView.tab==='review'||mapView.tab==='control'&&mapView.section!=='power'))renderCrossMap(true);}}requestAnimationFrame(tick);}
function isOverview(){return !!project.documentRecognition&&project.documentRecognition.view==='overview';}
function overviewOptions(){return project.documentRecognition.overview||{system:'all',query:'',related:true};}
function getOverview(){return overviewModel??=buildOverview(project,{...overviewOptions(),identity:identityCache,aspect:(wrap.clientWidth||900)/(wrap.clientHeight||500)});}
function overviewUi(){
 const whole=!!project.documentRecognition;$('#cb-overview').hidden=!whole;$('#cb-overview-filters').hidden=!isOverview();$('.overview-sidebar').hidden=!isOverview();root.classList.toggle('overview-project',isOverview());
 $('#cb-overview').textContent=isOverview()?'单页图纸':'电路总图';$('#cb-overview').setAttribute('aria-pressed',String(isOverview()));
 if(!isOverview())return;
 const model=getOverview(),opts=overviewOptions();$('#ov-system').innerHTML='<option value="all">全部系统 · '+project.pages.length+'页</option>'+systems.filter(s=>s.id!=='reference').map(s=>`<option value="${s.id}" ${opts.system===s.id?'selected':''}>${E(s.name)} · ${model.counts[s.id]||0}页</option>`).join('');
 if(document.activeElement!==$('#ov-search'))$('#ov-search').value=opts.query||'';$('#ov-related').checked=opts.related!==false;
 $('#ov-stats').textContent=`${model.direct.size}页匹配 · ${model.shown.size-model.direct.size}页关联 · ${model.pairs.filter(p=>p.kind==='wire').reduce((n,p)=>n+p.edges.length,0)}条跨页接线`;
 $('#ov-page-list').innerHTML=model.ordered.length?model.ordered.map(t=>`<button data-overview-focus="${E(t.page.id)}" class="overview-page-row ${t.related?'related':''}"><b>PDF ${t.number} · 图${E(t.page.source?.sheet||'—')}</b><span>${E(t.title)}${t.related?' · 关联图页':''}</span></button>`).join(''):'<p>没有匹配图页。清除搜索或切换系统。</p>';
 const current=model.tiles.get(overviewFocusedPage)||model.ordered[0];if(current){overviewFocusedPage=current.page.id;$('#ov-meta').hidden=false;$('#ov-current').textContent='PDF '+current.number+' · 图页归类';$('#ov-page-system').innerHTML='<option value="">自动分组</option>'+systems.filter(s=>s.id!=='reference').map(s=>`<option value="${s.id}" ${current.page.overviewSystem===s.id?'selected':''}>${E(s.name)}</option>`).join('');$('#ov-page-title').value=current.page.overviewTitle||'';}else $('#ov-meta').hidden=true;
 $('#cb-mode').textContent=running?'总图运行 · 可操作元件':'总图浏览 · 双击图页进入编辑';$('#cb-page-notice').textContent=`全部电路页共同求解；筛选仅改变显示。${model.direct.size}页匹配、${model.shown.size-model.direct.size}页关联。实线为跨页接线，虚线为同器件联动。`;
 for(const id of ['cb-rotate','cb-delete'])$('#'+id).disabled=true;
}
function overviewFit(pageId){const m=getOverview(),t=pageId&&m.tiles.get(pageId),box=t?{x:t.x,y:t.y,width:t.width,height:t.height}:{x:0,y:0,width:Math.max(5100,m.width),height:Math.max(3800,m.height)},s=Math.max(.001,Math.min(wrap.clientWidth/box.width,wrap.clientHeight/box.height)*.88);camera={x:box.x-(wrap.clientWidth/s-box.width)/2,y:box.y-(wrap.clientHeight/s-box.height)/2,scale:s};draw();}
function overviewRoute(w,m){const a=portPosition(overviewComponent(m.components.get(w.from.component),m),w.from.port),b=portPosition(overviewComponent(m.components.get(w.to.component),m),w.to.port);if(!a||!b)return [];const t=m.tiles.get(w.pageId);if(!t||w.crossReference){const x=(a.x+b.x)/2;return[a,{x,y:a.y},{x,y:b.y},b];}return[a,...(w.points||[]).map(p=>({x:p.x+t.dx,y:p.y+t.dy})),b];}
function drawOverview(){
 delete svg.dataset.sheetView;
 const width=wrap.clientWidth||900,height=wrap.clientHeight||500,m=getOverview(),tiles=overviewVisibleTiles(m,camera,width,height),detailed=camera.scale>=.075,shownTiles=new Set(tiles.map(t=>t.page.id)),labelSize=Math.max(82,Math.min(220,14/camera.scale));svg.setAttribute('viewBox',`${camera.x} ${camera.y} ${width/camera.scale} ${height/camera.scale}`);
 let html=`<rect x="${camera.x}" y="${camera.y}" width="${width/camera.scale}" height="${height/camera.scale}" fill="#f3f6fb"/>`;let links='';
 for(const pair of m.pairs){if(!shownTiles.has(pair.a)&&!shownTiles.has(pair.b))continue;if(detailed&&pair.kind==='wire')continue;const a=m.tiles.get(pair.a),b=m.tiles.get(pair.b),left=b.x<a.x,ax=left?a.x:a.x+a.width,ay=a.y+(pair.kind==='wire'?260:280),bx=left?b.x+b.width:b.x,by=b.y+(pair.kind==='wire'?260:280),lane=left?a.x-130:a.x+a.width+130,active=running&&pair.edges.some(e=>e.wire&&result.wireStates?.[e.wire.id]==='supply');links+=`<g class="overview-link ${pair.kind} ${active?'active':''}" data-overview-link="${pair.kind}"><title>${E(pair.kind==='wire'?pair.edges.length+'条跨页接线：'+pair.edges.map(e=>e.signal).slice(0,5).join('、'):'同器件联动：'+[...new Set(pair.edges.map(e=>e.tag))].join('、'))}</title><path d="M${ax} ${ay}H${lane}V${by}H${bx}"/></g>`;}

 for(const t of tiles){html+=`<g class="overview-sheet ${t.related?'related':''}" data-overview-sheet="${E(t.page.id)}"><rect class="overview-sheet-bg" x="${t.x}" y="${t.y}" width="${t.width}" height="${t.height}" rx="30"/><g data-overview-page="${E(t.page.id)}" role="button" tabindex="0" aria-label="打开PDF第${t.number}页图纸"><rect x="${t.x}" y="${t.y}" width="${t.width}" height="240" fill="${t.color}"/><text x="${t.x+100}" y="${t.y+165}" fill="white" font-size="${labelSize}">PDF ${t.number} · 图${E(t.page.source?.sheet||'—')} · ${E(t.title)}${t.related?'（关联）':''}</text></g>`;
  const bg=overviewBackgrounds.get(project.documentRecognition.documentId+'|'+t.page.id);if(detailed&&bg&&overviewBackgroundVisible)html+=`<image class="pdf-background" href="${E(bg.data)}" x="${t.page.x+t.dx}" y="${t.page.y+t.dy}" width="${t.page.width}" height="${t.page.height}" opacity=".32" preserveAspectRatio="none" pointer-events="none"/>`;
  if(!detailed){for(const w of project.wires){if(w.simulationOnly||w.crossReference||w.pageId!==t.page.id)continue;html+=`<path class="overview-mini-wire" d="${pathOf(overviewRoute(w,m))}"/>`;}for(const c of t.cs.filter(c=>c.type!=='junction')){const q=overviewComponent(c,m),l=c.sourceLayout;html+=`<rect class="overview-mini-device" x="${q.x}" y="${q.y}" width="${Math.max(25,l?.width||100)}" height="${Math.max(25,l?.height||100)}"/>`;}const external=m.edges.filter(e=>(e.a===t.page.id||e.b===t.page.id)&&(!m.shown.has(e.a)||!m.shown.has(e.b))).length;html+=`<text x="${t.x+110}" y="${t.y+t.height-70}" class="overview-sheet-caption" font-size="${labelSize}">${t.cs.filter(c=>c.type!=='junction').length} 个器件${external?' · '+external+'条关联在筛选外':''} · 放大查看元件</text>`;}
  html+='</g>';
 }
 html+=links;
 if(detailed){
  const wires=project.wires.filter(w=>{
   const a=m.components.get(w.from.component)?.pageId,b=m.components.get(w.to.component)?.pageId;
   return !w.simulationOnly&&m.shown.has(a)&&m.shown.has(b)&&(shownTiles.has(a)||shownTiles.has(b));
  });
  for(const w of wires)html+=drawWire(w,pathOf(overviewRoute(w,m)),{detail:true});
  const boundaryAngles=boundaryLabelAngles(tiles.flatMap(t=>t.cs));
  for(const t of tiles)for(const c of t.cs){const q=overviewComponent(c,m),state=componentState(c),sel=selected?.kind==='component'&&selected.id===c.id;if(c.sourceLayout)html+=sourceComponentSvg(q,state,sel,camera.scale,boundaryAngles.get(c.id));else html+=`<g class="device builder-symbol ${sel?'selected':''} ${state.active?'active':''}" data-component="${E(c.id)}" transform="translate(${q.x} ${q.y}) rotate(${c.rotation||0} 50 50)" role="button" tabindex="0" aria-label="${E(c.tag+' '+defs[c.type].name)}">${symbolArt(c,state)}<text class="component-tag" x="50" y="125">${E(c.tag)}</text></g>`;}
  queueOverviewBackgrounds(tiles);
 }
 svg.innerHTML=html;
}
function queueOverviewBackgrounds(tiles){if(!overviewBackgroundVisible||!project.documentRecognition)return;for(const t of tiles.slice(0,8)){const key=project.documentRecognition.documentId+'|'+t.page.id;if(overviewBackgrounds.has(key)||overviewBackgroundPending.has(key)||overviewBackgroundFailures.has(key))continue;overviewBackgroundPending.add(key);const owner=project;overviewBackgroundQueue=overviewBackgroundQueue.catch(()=>{}).then(async()=>{if(project!==owner||!isOverview()){overviewBackgroundPending.delete(key);return;}try{const b=await originalPageBackground(owner,t.page);if(b){overviewBackgrounds.set(key,b);if(overviewBackgrounds.size>12)overviewBackgrounds.delete(overviewBackgrounds.keys().next().value);if(project===owner&&isOverview())draw();}}catch(error){overviewBackgroundFailures.add(key);$('#ov-progress').textContent='原图暂未载入，元件及网络仍可查看：'+error.message;}finally{overviewBackgroundPending.delete(key);}});}}
async function readOverviewTitles(){if(overviewMetadataBusy||project.pages.every(p=>p.source?.drawingTitle!==undefined))return;overviewMetadataBusy=true;const owner=project;$('#ov-progress').textContent='正在读取原图系统名称…';try{const titles=await originalPageTitles(owner,(n,total)=>{if(project===owner)$('#ov-progress').textContent=`读取原图名称 ${n}/${total}`;});if(project!==owner)return;for(const t of titles){const p=project.pages.find(p=>p.id===t.id);if(p)p.source={...p.source,drawingTitle:t.title};}overviewModel=null;persist();overviewUi();if(isOverview())overviewFit();$('#ov-progress').textContent='按原图文字自动分组，可在下方调整图页归类。';}catch(e){if(project===owner)$('#ov-progress').textContent='可先按已识别标签筛选；原图名称读取未完成：'+e.message;}finally{overviewMetadataBusy=false;}}
function enterOverview(){if(!project.documentRecognition)return;project.documentRecognition.view='overview';project.documentRecognition.overview??={system:'all',query:'',related:true};pending=null;bends=[];tool='select';overviewModel=null;renderAll();overviewFit();persist();readOverviewTitles();hint('全部电路页在同一总图；选择系统或搜索位号，放大查看接线，点击图页标题进入单页编辑。');}
$('#ov-close-filters').onclick=()=>$('.overview-sidebar').classList.remove('open');
$('#cb-overview-filters').onclick=()=>$('.overview-sidebar').classList.toggle('open');
$('#cb-overview').onclick=()=>{if(isOverview())showDocumentPage(overviewFocusedPage||project.documentRecognition.activePage);else enterOverview();};
function filterOverview(){project.documentRecognition.overview={system:$('#ov-system').value,query:$('#ov-search').value.slice(0,160),related:$('#ov-related').checked};overviewModel=null;selected=null;overviewUi();overviewFit();persist();}
$('#ov-system').onchange=filterOverview;$('#ov-related').onchange=filterOverview;let overviewSearchTimer;$('#ov-search').oninput=()=>{clearTimeout(overviewSearchTimer);overviewSearchTimer=setTimeout(filterOverview,180);};
$('#ov-clear').onclick=()=>{$('#ov-system').value='all';$('#ov-search').value='';filterOverview();};
$('#ov-background').onclick=()=>{overviewBackgroundVisible=!overviewBackgroundVisible;$('#ov-background').textContent=overviewBackgroundVisible?'隐藏总图底图':'显示总图底图';draw();};
$('#ov-page-list').onclick=e=>{const b=e.target.closest('[data-overview-focus]');if(!b)return;overviewFocusedPage=b.dataset.overviewFocus;overviewUi();overviewFit(overviewFocusedPage);$('.overview-sidebar').classList.remove('open');};
$('#ov-open-page').onclick=()=>showDocumentPage(overviewFocusedPage);
$('#ov-save-meta').onclick=()=>{const page=project.pages.find(p=>p.id===overviewFocusedPage);if(!page)return;remember();page.overviewSystem=$('#ov-page-system').value;page.overviewTitle=$('#ov-page-title').value.trim().slice(0,120);overviewModel=null;persist();renderAll();overviewFit();hint('图页归类已保存，接线和器件关联保留。');};
svg.addEventListener('keydown',e=>{const p=e.target.closest('[data-overview-page]');if(isOverview()&&p&&['Enter',' '].includes(e.key)){e.preventDefault();e.stopPropagation();showDocumentPage(p.dataset.overviewPage);}});
svg.addEventListener('dblclick',e=>{if(!isOverview())return;const c=e.target.closest('[data-component]'),p=e.target.closest('[data-overview-sheet]');const id=c?comp(c.dataset.component)?.pageId:p?.dataset.overviewSheet;if(id)showDocumentPage(id);});

renderPalette();if(running)solve();renderAll();switchWorkspace(true);hint(project.background?'原图底图已保留，橙线待核对。可调透明度、确认元件类型和接线。':'先试：按住启动 SB1，再松开；KM1自锁保持，电机与指示灯联动。按停止 SB0 释放。');requestAnimationFrame(tick);

function traceSelection(el){
 if(selected.kind==='candidate'){const c=project.traceDraft.candidates.find(c=>c.id===selected.id);if(!c)return;const suggested=/^DI/.test(c.code)?'plcDI':/^DO/.test(c.code)?'plcDO':/Q/.test(c.code)?'motorBreaker':c.kind.includes('线圈')?'contactorCoil':/K/.test(c.code)?'contactor3':'terminal';el.innerHTML=`<h3>${E(c.code)} · 待确认元件</h3><p>${E(c.kind)}。同位号的主触头、保护与辅助触点可属于同一器件；选“电动机保护断路器”会合并本页同位号候选。</p><label>元件类型<select id="cb-draft-type">${catalog.map(d=>`<option value="${d.type}" ${d.type===suggested?'selected':''}>${E(d.name)}</option>`).join('')}</select></label><button data-action="trace-convert">确认并生成元件</button>`;
 }else{const l=project.traceDraft.lines.find(l=>l.id===selected.id);if(!l)return;const options=project.components.flatMap(c=>defs[c.type].ports.map(p=>`<option value="${E(JSON.stringify([c.id,p[0]]))}">${E(c.tag+' : '+p[0])}</option>`)).join('');el.innerHTML=`<h3>待核对线段</h3><p>这条线尚未接入仿真。核对原图后，选择它实际连接的两个端子。</p>${options?`<label>起点端子<select id="cb-trace-from">${options}</select></label><label>终点端子<select id="cb-trace-to">${options}</select></label><button data-action="trace-wire">确认接线</button>`:'<p>请先确认元件，或从元件库放置元件，再连接端子。</p>'}<button data-action="trace-exclude">排除此候选线</button>`;}
}
function convertCandidate(){const c=project.traceDraft?.candidates.find(c=>c.id===selected?.id),type=$('#cb-draft-type')?.value;if(!c||!defs[type])return;remember();if(running)setRunning(false);const n=materializeCandidate(project,c.id,type,defaultComponent);if(defs[type].reference)n.ref=c.code;selected={kind:'component',id:n.id};persist();renderAll();hint('元件已生成，拖动对齐原图，再确认接线。');}
function confirmTrace(){const l=project.traceDraft?.lines.find(l=>l.id===selected?.id);if(!l)return;const a=JSON.parse($('#cb-trace-from').value),b=JSON.parse($('#cb-trace-to').value);if(a[0]===b[0]&&a[1]===b[1]){hint('起点和终点不能是同一个端子');return;}remember();if(running)setRunning(false);project.wires.push({id:crypto.randomUUID(),from:{component:a[0],port:a[1]},to:{component:b[0],port:b[1]},points:[{...l.a},{...l.b}],sourceTrace:l.id});l.confirmed=true;selected=null;persist();renderAll();hint('已确认的导线接入仿真；其余橙线仍为候选。');}
function excludeTrace(){const l=project.traceDraft?.lines.find(l=>l.id===selected?.id);if(!l)return;remember();l.excluded=true;selected=null;persist();renderAll();}
$('#cb-bg-toggle').onclick=()=>{if(!project.background)return;const value=project.background.visible===false;for(const b of [project.background,...project.pageBackgrounds||[]])b.visible=value;persist();modeUi();draw();};$('#cb-bg-opacity').oninput=e=>{if(!project.background)return;for(const b of [project.background,...project.pageBackgrounds||[]])b.opacity=Number(e.target.value);draw();};$('#cb-bg-opacity').onchange=persist;
const transferKey=new URL(location.href).searchParams.get('trace');if(!transferKey&&localStorage.getItem('circuit-builder-document-key')){try{const saved=await transferStore('get',localStorage.getItem('circuit-builder-document-key'));if(saved){validateProject(saved);project=saved;selected=null;running=false;runtime={};renderAll();fit(true);}}catch(e){hint('整份工程恢复未完成：'+e.message);}}if(transferKey){try{const incoming=await transferStore('get',transferKey);if(!incoming)throw Error('未找到待导入工程');validateProject(incoming);const imported=new URL(location.href).searchParams.get('append')==='1'?mergePageProjects(project.components.length||project.wires.length||project.background||project.notes?.length||project.pages?.length?[project,incoming]:[incoming]):incoming;validateProject(imported);await transferStore('put','backup-'+Date.now(),clone());remember();project=imported;selected=null;running=false;runtime={};persist();renderAll();fit(true);hint(project.documentRecognition?'已导入多图纸联动工程。明确线路和器件关联已接通；点击「多图纸联动」查看未完成项，再运行核对。':project.pageRecognition?`已导入本页识别：${project.pageRecognition.coverage.symbols}处符号和${project.pageRecognition.coverage.connections}条原图连接。明确线路已接入，点击「运行仿真」后操作开关与输出；原工程可撤销恢复。`:'已导入原图底图和识别草稿。橙线不导电；先确认元件类型和接线，再运行。原工程可用撤销恢复。');historyReplaceTrace();}catch(e){hint('导入未完成：'+e.message);}}
function historyReplaceTrace(){const u=new URL(location.href);u.searchParams.delete('trace');u.searchParams.delete('append');window.history.replaceState(null,'',u.href);}

const mapView={tab:'control',section:'plc',browse:'pages',views:new Map(),project:null};
let mapAudit=null,mapHtml='',mapRenderedView=null;
function currentMapView(){
 const key=mapView.tab==='control'?'control:'+mapView.section:mapView.tab==='devices'?'devices:'+mapView.browse:mapView.tab;
 if(!mapView.views.has(key))mapView.views.set(key,{query:'',filter:'all',item:null,detail:false,scroll:{}});
 return mapView.views.get(key);
}
function mapFeedback(message){
 const el=$('#cb-map-feedback');
 el.hidden=!message;
 el.textContent=message;
}
function saveMapScroll(view){
 const content=$('#cb-map-content');
 if(!$('#cb-map-dialog').open)return;
 view.scroll.outer=content.scrollTop;
 for(const pane of content.querySelectorAll('[data-map-scroll]'))if(pane.getClientRects().length)view.scroll[pane.dataset.mapScroll]=pane.scrollTop;
}
function renderCrossMap(live=false,resetScroll=false){
 const content=$('#cb-map-content'),search=$('#cb-map-search'),view=currentMapView();
 const identity=identityCache||analyzeProjectIdentity(project);
 if(!live){
  mapAudit=project.documentRecognition?documentLinkageAudit(project):null;
  $('#cb-map-project').textContent=project.name;
  $('#cb-map-metrics').innerHTML=linkageMetrics(project,identity,mapAudit);
  $('#cb-map-footer-summary').textContent=project.documentRecognition?'通断仿真 · 图纸与工程保存在本机':'可合并更多图页工程。';
  for(const button of $$('[data-linkage-tab]'))button.setAttribute('aria-pressed',String(button.dataset.linkageTab===mapView.tab));
  search.placeholder=linkagePlaceholder(mapView.tab,mapView.section,mapView.browse);
 }
 const simulation=running?result:mapView.tab==='review'&&project.documentRecognition?evaluateCircuit(project,{},performance.now()):{};
 const {html}=renderLinkage({
  project,tab:mapView.tab,section:mapView.section,browse:mapView.browse,filter:view.filter,item:view.item,query:view.query,
  running,simulation,identity,audit:mapAudit,deviceState:plcDeviceState,action:lastPlcAction?.project===project?lastPlcAction:null
 });
 const sameView=mapRenderedView===view;
 if(resetScroll)view.scroll={};
 else if(sameView)saveMapScroll(view);
 content.dataset.showDetail=String(view.detail);
 const focused=content.contains(document.activeElement)?document.activeElement.dataset.mapKey:null;
 if(!sameView||mapHtml!==html){
  const expanded=sameView&&content.querySelector('[data-map-details][open]');
  const previousItem=expanded&&content.querySelector('[data-linkage-item][aria-pressed="true"]')?.dataset.linkageItem;
  content.innerHTML=html;
  mapHtml=html;
  mapRenderedView=view;
  if(previousItem&&previousItem===content.querySelector('[data-linkage-item][aria-pressed="true"]')?.dataset.linkageItem){
   const details=content.querySelector('[data-map-details]');
   if(details)details.open=true;
  }
  if(focused)[...content.querySelectorAll('[data-map-key]')].find(el=>el.dataset.mapKey===focused)?.focus({preventScroll:true});
 }
 content.scrollTop=view.scroll.outer||0;
 for(const pane of content.querySelectorAll('[data-map-scroll]'))pane.scrollTop=view.scroll[pane.dataset.mapScroll]||0;
}
function selectMapView(tab,{section=mapView.section,browse=mapView.browse,item,query,filter}={}){
 saveMapScroll(currentMapView());
 Object.assign(mapView,{tab,section,browse});
 const view=currentMapView();
 if(item!==undefined||query!==undefined||filter!==undefined){
  Object.assign(view,{item:item||null,query:query||'',filter:filter||'all',detail:!!item});
 }
 $('#cb-map-search').value=view.query;
 mapFeedback('');
 renderCrossMap(false,item!==undefined||query!==undefined||filter!==undefined);
}
function canReturnToMap(){
 return !!mapReturn&&(mapReturn.project===project||!!mapReturn.documentId&&mapReturn.documentId===project.documentRecognition?.documentId);
}
function updateMapReturn(){
 $('#cb-map-return').hidden=!canReturnToMap();
}
function leaveMapForDrawing(){
 saveMapScroll(currentMapView());
 mapReturn={project,documentId:project.documentRecognition?.documentId};
 $('#cb-map-dialog').close();
 updateMapReturn();
}
function openCrossMap({showPower=false,returning=false}={}){
 const dialog=$('#cb-map-dialog'),restore=$('#cb-restore-whole');
 if(returning&&canReturnToMap())mapView.project=project;
 if(mapView.project!==project){
  Object.assign(mapView,{tab:project.documentRecognition?'control':'devices',section:'plc',browse:'pages',project});
  mapView.views.clear();
 }
 if(showPower){mapView.tab='control';mapView.section='power';}
 else if(!returning&&mapView.tab==='control'&&mapView.section==='plc'&&selected?.kind==='component'&&comp(selected.id)?.type==='plcDO'){
  const view=currentMapView();
  Object.assign(view,{item:selected.id,query:'',filter:'all',detail:true});
 }
 restore.hidden=true;
 if(!project.documentRecognition)transferStore('get','active-document-project').then(saved=>{
  if(!project.documentRecognition)restore.hidden=!saved?.documentRecognition;
 }).catch(()=>{});
 $('#cb-map-search').value=currentMapView().query;
 mapReturn=null;
 updateMapReturn();
 mapFeedback('');
 if(!dialog.open)dialog.showModal();
 renderCrossMap();
}
$('#cb-map-search').oninput=e=>{
 Object.assign(currentMapView(),{query:e.target.value,detail:false});
 renderCrossMap(true,true);
};
$('#cb-map').onclick=()=>openCrossMap();
$('#cb-map-return').onclick=()=>openCrossMap({returning:true});
$('#cb-map-close').onclick=()=>$('#cb-map-dialog').close();
$('#cb-map-merge').onclick=()=>$('#cb-merge-files').click();
$('.linkage-tabs').onclick=e=>{
 const button=e.target.closest('[data-linkage-tab]');
 if(button)selectMapView(button.dataset.linkageTab);
};
$('#cb-control-route').addEventListener('click',event=>{
 if(event.target.closest('[data-open-document-power]'))openCrossMap({showPower:true});
 const command=event.target.closest('[data-plc-command]');
 if(!command)return;
 const output=comp(command.dataset.plcId);
 if(output?.type!=='plcDO'||output.plcRule?.enabled||selected?.id!==output.id)return;
 if(!running)setRunning(true);
 if(!!output.state!==(command.dataset.plcCommand==='1'))operate(output.id);
});
$('#cb-map-content').onclick=e=>{
 const button=e.target.closest('button');
 if(!button)return;
 const data=button.dataset;
 if(data.linkageRun!==undefined){
  if(running&&currentMapView().filter==='unpowered')currentMapView().filter='all';
  setRunning(!running);renderCrossMap();return;
 }
 if(data.linkageSection){selectMapView('control',{section:data.linkageSection});return;}
 if(data.linkageBrowse){selectMapView('devices',{browse:data.linkageBrowse});return;}
 if(data.linkageTo){
  selectMapView(data.linkageTo,{browse:data.linkageSubview||mapView.browse,item:data.linkageTarget,query:data.linkageQuery,filter:data.linkageStatus});
  return;
 }
 if(data.linkageFilter){
  Object.assign(currentMapView(),{filter:data.linkageFilter,detail:false});
  renderCrossMap(true,true);
  return;
 }
 if(data.linkageItem){
  const view=currentMapView();
  const content=$('#cb-map-content'),mobile=window.matchMedia('(max-width:680px)').matches;
  if(mobile)view.listOuter=content.scrollTop;
  view.item=data.linkageItem;view.detail=true;
  mapFeedback('');renderCrossMap(true);
  const detail=content.querySelector('[data-map-scroll="detail"]');
  if(detail)detail.scrollTop=0;
  if(mobile){
   content.scrollTop=0;
   detail?.querySelector('[data-linkage-detail-heading]')?.focus({preventScroll:true});
  }
  return;
 }
 if(data.linkageBack!==undefined){
  const view=currentMapView(),content=$('#cb-map-content');
  view.detail=false;renderCrossMap(true);
  content.scrollTop=view.listOuter||0;
  content.querySelector('[data-linkage-item][aria-pressed="true"]')?.focus({preventScroll:true});
  return;
 }
 if(data.addDocumentPower||data.removeDocumentPower){
  try{
   const q=data.addDocumentPower?addDocumentPower(project,data.addDocumentPower):removeDocumentPower(project,data.removeDocumentPower);
   remember();project=q;mapView.project=project;runtime={};if(running)solve();
   persist();renderAll();renderCrossMap();
   mapFeedback(data.addDocumentPower?'仿真供电已添加。下游通断由原图保护开关和联锁决定。':'已移除仿真供电。');
  }catch(error){mapFeedback(error.message);}
  return;
 }
 if(data.documentCommand){
  const c=comp(data.documentCommand);
  if(!c||!(['ac','threephase','plcDO','motorBreaker','breaker','breaker2','breaker3','breaker4'].includes(c.type)||defs[c.type]?.model?.breakerOwner||defs[c.type]?.model?.poweredSwitch))return;
  if(c.type==='plcDO'&&c.plcRule?.enabled){openPlcRule(c.id);return;}
  if(!running)setRunning(true);
  operate(c.id);
  if(c.type==='plcDO'&&!c.state&&currentMapView().filter==='requested')currentMapView().filter='all';
  renderCrossMap();
  mapFeedback(c.type==='plcDO'?c.tag+(c.state?' 指令已接通。':' 指令已释放。'):c.tag+' · '+button.textContent.trim()+'已执行。');
  return;
 }
 if(data.auditPage){
  const pages=$('#cb-pages');
  if(!project.pages?.some(p=>p.id===data.auditPage)){mapFeedback('该页不在当前电路工程中，可在图纸资料中查找。');return;}
  leaveMapForDrawing();
  pages.value=data.auditPage;
  pages.onchange({target:pages});
  return;
 }
 if(data.mapFocus){
  if(!comp(data.mapFocus)){mapFeedback('这个器件已移出当前工程。');return;}
  leaveMapForDrawing();focus(data.mapFocus);return;
 }
 if(data.crossWire){
  const wire=project.wires.find(w=>w.id===data.crossWire);
  if(!wire)return;
  remember();running=false;runtime={};wire.confirmed=!wire.confirmed;persist();renderAll();renderCrossMap();
  if(currentMapView().filter!=='all'){currentMapView().detail=false;renderCrossMap(true);}
  mapFeedback('已更新跨页接线。可运行仿真核对通断。');
  return;
 }
 if(data.reviewPage){
  remember();running=false;runtime={};
  for(const wire of project.wires)if(wire.pageId===data.reviewPage&&!wire.crossReference&&!wire.simulationOnly&&wire.confirmed===false)wire.confirmed=true;
  persist();renderAll();renderCrossMap();mapFeedback('该图页的已核对接线已启用。');
  return;
 }
 if(data.mapGroup===undefined)return;
 const group=analyzeProjectIdentity(project).groups.find(g=>g.signature===data.mapGroup&&g.crossPage);
 if(!group)return;
 try{
  remember();running=false;runtime={};
  if(data.mapOperation==='confirm')confirmIdentityGroup(project,group.signature);
  else unlinkIdentityGroup(project,group.signature);
  persist();renderAll();renderCrossMap();
  if(currentMapView().filter!=='all'){currentMapView().detail=false;renderCrossMap(true);}
  mapFeedback('已更新跨页器件关联。可运行仿真核对通断。');
 }catch(error){mapFeedback(error.message);}
};
$('#cb-merge-files').onchange=async e=>{try{const files=[...e.target.files];if(!files.length)return;const sources=[];for(const f of files){if(f.size>50*1024*1024)throw Error('单个工程超过50MB');const p=JSON.parse(await f.text());validateProject(p);sources.push(p);}const merged=mergePageProjects(project.components.length||project.wires.length||project.background||project.notes?.length||project.pages?.length?[project,...sources]:sources);validateProject(merged);remember();await transferStore('put','backup-'+Date.now(),clone());project=merged;selected=null;running=false;runtime={};persist();renderAll();fit(true);renderCrossMap();hint('图页已合并。跨页同位号尚未接通，请在关联表中逐项核对。');}catch(error){hint('合并未完成：'+error.message);}finally{e.target.value='';}};
$('#cb-pages').onchange=e=>{if(project.documentRecognition){showDocumentPage(e.target.value);return;}const p=project.pages?.find(p=>p.id===e.target.value);if(!p)return;const s=Math.max(.05,Math.min(wrap.clientWidth/p.width,wrap.clientHeight/p.height)*.9);camera={x:p.x-(wrap.clientWidth/s-p.width)/2,y:p.y-(wrap.clientHeight/s-p.height)/2,scale:s};draw();};
root.addEventListener('change',e=>{const c=selected?.kind==='component'?comp(selected.id):null,num=e.target.dataset.terminalNumber,layer=e.target.dataset.terminalLayer;if(!c||(!num&&!layer))return;remember();running=false;runtime={};const value=e.target.value.trim();delete c.simulationBlocked;if(c.type==='terminal'||c.type==='terminal2'||c.type==='terminal3'){if(num)c.terminalNumber=value;else if(c.type==='terminal')c.terminalLayer=value;else c.terminalLayers={...c.terminalLayers,[layer]:value};}else if(num)c.terminalNumbers={...c.terminalNumbers,[num]:value};else c.terminalLayers={...c.terminalLayers,[layer]:value};persist();renderAll();});

async function ensureDocumentSections(){if(!project.documentRecognition||project.documentRecognition.sectionRevision===SECTION_REVISION)return;const owner=project;try{hint('正在把目录和资料页与仿真电路分开…');const data=await originalDocumentSections(owner,(n,total)=>hint(`正在核对图页类型 ${n}/${total}，保留现有元件与接线…`));if(project!==owner)return;await transferStore('put','backup-before-page-separation-'+Date.now(),clone());remember();const info=new Map(data.rows.map(r=>[r.id,r.info]));for(const page of allDocumentPages(project)){const t=info.get(page.id);if(t)page.source={...page.source,drawingTitle:t.title,sheet:page.source?.sheet||t.sheet};}project=partitionDocument(project,data.decisions);if(project.documentRecognition.overview?.system==='reference')project.documentRecognition.overview.system='all';validateProject(project);selected=null;runtime={};if(running)solve();persist();renderAll();hint(`已分开：${project.pages.length}页仿真电路、${project.referencePages.length}页图纸资料。原图及移出页数据完整保留。`);}catch(e){hint('图页分离暂未完成，现有工程保持：'+e.message);}}
async function moveDocumentPage(id,kind){const full=restoreDocumentSections(project),page=full.pages.find(p=>p.id===id);if(!page)return;remember();page.sectionOverride=kind;project=partitionDocument(full);validateProject(project);selected=null;runtime={};if(running)solve();persist();renderAll();if(kind==='reference'){if(project.pages.length)await showDocumentPage(project.documentRecognition.activePage);else{delete project.background;draw();hint('所有图页已放入资料区，可从「图纸资料」放回仿真。');}}}

async function showDocumentPage(id){
 const recognition=project.documentRecognition,page=project.pages?.find(p=>p.id===id);
 if(!recognition||!page)return;
 const request=++originalPageRequest,owner=project;
 recognition.view='page';recognition.activePage=id;arrowHighlight=null;
 delete project.background;selected=null;
 modeUi();fit(true);hint('正在加载原图…');
 try{
  const background=await originalPageBackground(owner,page,{scale:1.65});
  if(request!==originalPageRequest||project!==owner||isOverview())return;
  project.background=background?{...background,opacity:.72}:null;
  if(!background&&sheetView==='original')sheetView='overlay';
  renderAll();
  hint(background?'原图已加载。可切换图层或查找本页器件。':'当前显示识别后的仿真图层。');
  await ensureFeedbackSupplement(id);
 }catch(error){
  if(request!==originalPageRequest||project!==owner)return;
  if(sheetView==='original')sheetView='overlay';
  updateSheetUi();draw();hint(error.message);
 }
 persist();
}

let feedbackBusy=false;
async function ensureFeedbackSupplement(id,force=false){
 const page=project.pages?.find(p=>p.id===id);if(!page||feedbackBusy||!force&&page.feedbackRevision===FEEDBACK_REVISION)return;
 feedbackBusy=true;const button=$('#cb-supplement-feedback');button.disabled=true;const owner=project,baseline=JSON.stringify(project);
 try{
  const record=await originalFeedbackRecord(owner,page);if(project!==owner||JSON.stringify(project)!==baseline)return;
  if(!record){page.feedbackRevision=FEEDBACK_REVISION;persist();if(force)hint('本页未发现符合完整几何规则的消防反馈触点；未补造线路。');return;}
  const update=supplementFeedback(owner,id,record);validateProject(update.project);
  if(update.contacts){await transferStore('put','backup-before-feedback-'+Date.now(),clone());if(project!==owner||JSON.stringify(project)!==baseline)return;remember();project=update.project;selected=null;runtime={};if(running)solve();renderAll();}
  else Object.assign(page,{feedbackRevision:FEEDBACK_REVISION,feedbackSupplement:update.project.pages.find(p=>p.id===id).feedbackSupplement});
  persist();hint(update.contacts?`本页已补全 ${update.contacts} 个现场反馈触点、${update.banks} 组端子及对应接线；跨页连接保留，运行时可点击反馈触点。${update.skipped.length?'另有 '+update.skipped.length+' 组因人工修改保留核对。':''}`:update.skipped.length?'本页反馈支路存在人工修改，保持原接线：'+update.skipped.join('；'): '本页已识别的现场反馈触点已齐备；可运行后逐组点击观察。');
 }catch(e){hint('本页反馈补全未改变现有工程：'+e.message);}
 finally{feedbackBusy=false;button.disabled=false;}
}
$('#cb-supplement-feedback').onclick=()=>ensureFeedbackSupplement(project.documentRecognition.activePage,true);

$('#cb-restore-whole').onclick=async()=>{
 const button=$('#cb-restore-whole'),current=project;
 button.disabled=true;
 try{
  const saved=await transferStore('get','active-document-project');
  if(!saved?.documentRecognition)throw Error('本机尚无已保存的整份 PDF 工程');
  validateProject(saved);
  if(project!==current)return;
  remember();project=saved;selected=null;running=false;runtime={};pending=null;persist();renderAll();
  $('#cb-map-dialog').close();
  await ensureDocumentSections();
  const notice=[await repairSavedLinkage(),await repairSavedSheetWiring()].filter(Boolean).join(' ');
  if(isOverview())enterOverview();else await showDocumentPage(project.documentRecognition.activePage||project.pages[0]?.id);
  hint(notice||'已恢复上次保存的整份 PDF 工程。');
 }catch(error){hint('恢复整份 PDF 工程未完成。'+error.message);}
 finally{button.disabled=false;}
};

async function repairSavedLinkage(){
 const source=project.documentRecognition;
 if(!source?.documentId||source.repairRevision===RECOGNITION_REVISION)return '';
 const plan=findLinkageRepairs(project);
 if(!plan.pages.length)return '';
 const owner=project,original=clone(),fingerprint=JSON.stringify(original);
 try{
  const repaired=await repairRecognizedLinks(original,plan,(i,total)=>hint(`正在对照原 PDF 修复跨页识别 ${i}/${total} 页…`));
  if(project!==owner||JSON.stringify(project)!==fingerprint)return '工程正在编辑。重新打开后可继续核对跨页识别。';
  validateProject(repaired.project);
  if(repaired.changes||repaired.links||repaired.project.documentRecognition.repairRevision===RECOGNITION_REVISION){
   delete original.background;
   await transferStore('put','backup-before-cross-page-repair-'+Date.now(),original);
   if(project!==owner||JSON.stringify(project)!==fingerprint)return '工程正在编辑。重新打开后可继续核对跨页识别。';
   remember();
   project=repaired.project;
   runtime={};if(running)solve();persist();renderAll();
   if($('#cb-map-dialog').open)renderCrossMap();
  }
  if(repaired.skipped.length||repaired.remaining||repaired.project.documentRecognition.repairRevision!==RECOGNITION_REVISION)
   return '部分跨页项保留核对。'+repaired.skipped.join('；');
  return `跨页识别已修复，补齐 ${repaired.links} 条跨页接线。原工程可撤销恢复。`;
 }catch(error){return '跨页修复保留原工程。'+error.message;}
}

async function repairSavedSheetWiring(){
 if(!project.documentRecognition?.documentId)return '';
 const jobs=[
  ...findOffsetCableRepairs(project).map(page=>({page,kind:'offset'})),
  ...findShieldOutlineRepairs(project,wireColors).map(page=>({page,kind:'shield'})),
  ...findProximityRepairs(project).map(page=>({page,kind:'proximity'})),
 ];
 if(!jobs.length)return '';
 const owner=project,original=clone(),fingerprint=JSON.stringify(original);
 try{
  const repaired=await repairRecognizedSheetWiring(original,jobs,(n,total)=>hint(`正在按原图核对元件和电缆接线 ${n}/${total}…`));
  if(repaired.changes){
   validateProject(repaired.project);
   if(project!==owner||JSON.stringify(project)!==fingerprint)return '工程正在编辑，下次打开时可继续核对接线。';
   delete original.background;
   await transferStore('put','backup-before-sheet-wiring-'+Date.now(),original);
   if(project!==owner||JSON.stringify(project)!==fingerprint)return '工程正在编辑，下次打开时可继续核对接线。';
   remember();
   project=repaired.project;
   runtime={};if(running)solve();persist();renderAll();
  }
  return [
   repaired.appliedKinds.has('offset')?'已按原 PDF 补齐漏识别的虚线芯线。':'',
   repaired.appliedKinds.has('shield')?'已按原 PDF 修正屏蔽层与信号芯线的误接。':'',
   repaired.appliedKinds.has('proximity')?'已按原 PDF 补齐接近开关及四根独立接线。':'',
   repaired.skipped.length?'部分接线保留核对。'+repaired.skipped.join('。'):'',
  ].filter(Boolean).join(' ');
 }catch(error){return '电缆接线核对未完成。'+error.message;}
}

if(project.documentRecognition){
 await ensureDocumentSections();
 const repair=[await repairSavedLinkage(),await repairSavedSheetWiring()].filter(Boolean).join(' ');
 if(isOverview())enterOverview();else await showDocumentPage(project.documentRecognition.activePage||project.pages[0]?.id);
 if(repair)hint(repair);
}

$('#cb-refresh-recognition').onclick=async()=>{const button=$('#cb-refresh-recognition');button.disabled=true;hint('正在用原PDF更新元件与接线，原工程会保存备份…');try{const incoming=carryPlcRules(project,await refreshRecognizedPage(project));validateProject(incoming);await transferStore('put','backup-'+Date.now(),clone());remember();project=incoming;selected=null;running=false;runtime={};persist();renderAll();fit(true);hint('已更新本页自动接线。点击运行仿真后可操作开关和输出；原工程可撤销恢复。');}catch(e){hint('更新未完成：'+e.message);}finally{button.disabled=false;}};

$('#cb-refresh-document').onclick=async()=>{const button=$('#cb-refresh-document');if(button.disabled)return;button.disabled=true;const original=clone(),baseline=JSON.stringify(project);try{await transferStore('put','backup-'+Date.now(),original);const incoming=await refreshRecognizedDocument(original,(n,total)=>hint(`正在更新整份PDF ${n}/${total} 页；原工程已备份，完成前仍保留。`));carryPlcRules(original,incoming);validateProject(incoming);if(JSON.stringify(project)!==baseline)throw Error('更新期间当前工程发生修改，保留你的修改；请在停止编辑后再次更新');remember();project=incoming;selected=null;running=false;runtime={};persist();renderAll();await showDocumentPage(incoming.documentRecognition.activePage);hint('整份识别已更新。打开「多图纸联动」启用外部供电、操作输出并查看核对项；原工程可撤销恢复。');}catch(error){hint('更新未替换当前工程：'+error.message);}finally{button.disabled=false;}};
