import {recognizePdf,openPdf,imagePage,recognizeImage,createOCRWorker,kinds,classify} from './recognition.js?v=generic-release-v1';
import {listDocuments,putDocument,download,importedDocumentIdentity,restoredDocumentIdentity} from './storage.js?v=workflow-v1';
import {solveNetwork,validateNetwork,emptyNetwork} from './engine.js?v=sim-audit';
import {drawFanOverlay} from './simulation-view.js';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let documents=[],doc=null,pdf=null,pg=1,mode='read',listMode='pages',selection=null,camera={x:0,y:0,scale:1},renderTask=null,renderSeq=0,busy=false,cancel=false,imageBitmap=null,regionMode=false,regionDraft=null,editCandidate=null,modelDraft=null,traceEdge=null,tracePoints=[],simPrevious={},simResult=null;
const area=$('#drawing-area'),paper=$('#paper'),canvas=$('#pdf-canvas'),overlay=$('#overlay');
function status(message){$('#status').textContent=message;}
function fail(e){console.error(e);status('操作未完成：'+(e.message||e));}
const run=fn=>(...a)=>{if(a[0]?.type==='submit')a[0].preventDefault();return Promise.resolve().then(()=>fn(...a)).catch(fail);};
function setBusy(value){busy=value;for(const id of ['documents','import-file','restore-file','ocr','ocr-scanned','open-demo','new-network','edit-network','export-project','add-region','empty-demo']){const el=document.getElementById(id);if(el)el.disabled=value;}}
async function persist(){if(!doc)return;doc.updated=Date.now();await putDocument(doc);const i=documents.findIndex(d=>d.id===doc.id);if(i>=0)documents[i]=doc;else documents.unshift(doc);localStorage.setItem('circuit-active',doc.id);documentList();}
function documentList(){$('#documents').innerHTML=documents.length?documents.map(d=>`<option value="${esc(d.id)}">${esc(d.name)}</option>`).join(''):'<option>尚未导入图纸</option>';if(doc)$('#documents').value=doc.id;}
function progress(done,total,label){$('#progress').hidden=false;$('#progress-text').textContent=`${label} ${done} / ${total}`;$('#progress-bar').value=done/Math.max(1,total);}
async function importFile(file,preset=false){
 if(busy)throw Error('请等待当前任务完成');if(file.size>250*1024*1024)throw Error('文件超过250 MB');setBusy(true);cancel=false;$('#cancel-import').hidden=false;
 try{const isPdf=file.type==='application/pdf'||file.name.toLowerCase().endsWith('.pdf');if(!isPdf&&!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('支持PDF、PNG、JPEG、WebP图片');
 const bytes=await file.arrayBuffer(),mime=isPdf?'application/pdf':file.type;
 const identity=await importedDocumentIdentity(bytes,mime);
 if(identity.existing){documents=await listDocuments();await activate(identity.id);status('已打开保存过的图纸，继续使用原有识别与校对结果');return;}
 let pages;
 if(isPdf)pages=await recognizePdf(bytes,(n,t)=>progress(n,t,'正在提取位号'),()=>cancel);
 else{const img=await createImageBitmap(file);pages=[imagePage(img.width,img.height)];img.close();}
 if(cancel)throw Error('已取消导入，原工程保持不变');
 const next={id:identity.id,name:file.name,mime,bytes,pages,updated:Date.now(),network:null,inputs:{}};

 await putDocument(next);documents.unshift(next);await activate(next.id);status(`导入完成 · ${pages.length} 页，${new Set(pages.flatMap(p=>p.candidates.map(c=>c.code))).size} 个位号候选 · 未自动确认接线`);
 }finally{setBusy(false);$('#progress').hidden=true;}
}
async function activate(id){
 const next=documents.find(d=>d.id===id);if(!next)return;
 renderTask?.cancel();renderTask=null;if(pdf){await pdf.destroy();pdf=null;}imageBitmap?.close();imageBitmap=null;
 doc=next;pg=1;selection=null;simPrevious={};if(doc.mime==='application/pdf')pdf=await openPdf(doc.bytes);else imageBitmap=await createImageBitmap(new Blob([doc.bytes],{type:doc.mime}));
 localStorage.setItem('circuit-active',doc.id);documentList();$('#empty').hidden=true;paper.hidden=false;$('#page-total').textContent='/ '+doc.pages.length;$('#page-number').max=doc.pages.length;
 if(doc.network)for(const input of doc.network.inputs||[])if(doc.inputs[input.key]===undefined)doc.inputs[input.key]=input.value;
 renderList();renderInspector();renderSimulation();await renderPage(true);$('.library').classList.remove('open');
}
function allOccurrences(code){return doc?.pages.flatMap(p=>p.candidates.filter(c=>c.code===code).map(c=>({p,c})))||[];}
function renderList(){
 const list=$('#list');if(!doc){list.innerHTML='';return;}const query=$('#search').value.trim().toUpperCase();
 $('#index-status').textContent=`${doc.pages.length} 页 · ${new Set(doc.pages.flatMap(p=>p.candidates.map(c=>c.code))).size} 个位号候选`;
 if(listMode==='components'){
 const codes=[...new Set(doc.pages.flatMap(p=>p.candidates.map(c=>c.code)))].filter(c=>!query||c.includes(query)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
 list.innerHTML=codes.length?codes.map(code=>`<button class="list-row" data-code="${esc(code)}" aria-current="${selection?.code===code}"><span class="row-title">${esc(code)}</span><span class="count">${allOccurrences(code).length} 处</span></button>`).join(''):'<p class="subtle" style="padding:16px">没有匹配位号。扫描页可在「识别校对」中识别图片文字。</p>';
 }else{
 const pages=doc.pages.filter(p=>!query||p.candidates.some(c=>c.code.includes(query))||p.blocks.some(b=>b.text.toUpperCase().includes(query)));
 list.innerHTML=pages.map(p=>`<button class="list-row" data-page="${p.number}" aria-current="${p.number===pg}"><span class="row-num">${p.number}</span><span class="row-title">${esc(p.title)}</span>${p.status==='待图像识别'?'<span class="count">待识别</span>':''}</button>`).join('')||'<p class="subtle" style="padding:16px">未找到匹配内容</p>';
 }
}
async function gotoPage(n,focus=null){if(!doc)return;const next=Math.max(1,Math.min(doc.pages.length,Number(n)||1));pg=next;$('#page-number').value=pg;renderList();await renderPage(true);if(focus)focusRect(focus);$('.library').classList.remove('open');}
async function renderPage(fit=false){
 if(!doc)return;const seq=++renderSeq,p=doc.pages[pg-1];renderTask?.cancel();renderTask=null;
 canvas.width=Math.ceil(p.width*1.8);canvas.height=Math.ceil(p.height*1.8);paper.style.width=p.width+'px';paper.style.height=p.height+'px';overlay.setAttribute('viewBox',`0 0 ${p.width} ${p.height}`);
 if(pdf){const page=await pdf.getPage(pg);if(seq!==renderSeq)return;renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport:page.getViewport({scale:1.8})});try{await renderTask.promise;}catch(e){if(e.name==='RenderingCancelledException')return;throw e;}}
 else{const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(imageBitmap,0,0,canvas.width,canvas.height);}
 if(seq!==renderSeq)return;$('#page-number').value=pg;$('#prev').disabled=pg===1;$('#next').disabled=pg===doc.pages.length;if(fit){fitPage();}drawOverlay();
}
function fitPage(){if(!doc)return;const p=doc.pages[pg-1],s=Math.min((area.clientWidth-30)/p.width,(area.clientHeight-30)/p.height);camera={scale:Math.max(.02,s),x:(area.clientWidth-p.width*s)/2,y:(area.clientHeight-p.height*s)/2};applyCamera();}
function focusCircuit(){if(!doc)return;if(selection)focusRect(selection.rect);else fitPage();}
function applyCamera(){paper.style.transform=`translate(${camera.x}px,${camera.y}px) scale(${camera.scale})`;$('#zoom-value').textContent=Math.round(camera.scale*100)+'%';}
function zoom(f,cx=area.clientWidth/2,cy=area.clientHeight/2){if(!doc)return;const old=camera.scale,scale=Math.min(8,Math.max(.02,old*f));camera.x=cx-(cx-camera.x)*scale/old;camera.y=cy-(cy-camera.y)*scale/old;camera.scale=scale;applyCamera();}
function focusRect(rect){if(!doc)return;const p=doc.pages[pg-1],scale=Math.min(3,Math.max(camera.scale,1.4));camera={scale,x:area.clientWidth/2-(rect.x+rect.w/2)*p.width*scale,y:area.clientHeight/2-(rect.y+rect.h/2)*p.height*scale};applyCamera();}
function drawOverlay(){if(!doc)return;const p=doc.pages[pg-1];let content='';
 if(mode==='simulate'&&doc.network&&simResult){const values=inputValues();content+=drawFanOverlay(doc.network,pg,simResult,values,p.width,p.height);
 for(const e of doc.network.edges)if(e.page===pg&&e.confirmed&&e.path?.length>1&&(simResult.closed[e.id]&&simResult.poweredNodes.includes(e.from)||simResult.energized.includes(e.id)))content+=`<polyline class="sim-wire" points="${e.path.map(pt=>`${pt[0]*p.width},${pt[1]*p.height}`).join(' ')}" pointer-events="none"/>`;
 }
 const query=$('#search').value.trim().toUpperCase();
 const shown=p.candidates.filter(c=>mode!=='read'||c.code===selection?.code||query&&c.code.includes(query));
 content+=shown.map(c=>{const r=c.rect;return `<rect class="hit ${c.id===selection?.id?'selected':''}" x="${r.x*p.width}" y="${r.y*p.height}" width="${Math.max(4,r.w*p.width)}" height="${Math.max(4,r.h*p.height)}" data-candidate="${esc(c.id)}"><title>${esc(c.code)} · ${c.source==='corrected'?'人工修正':'候选'}</title></rect>`;}).join('');
 if(regionDraft)content+=`<rect x="${regionDraft.x*p.width}" y="${regionDraft.y*p.height}" width="${regionDraft.w*p.width}" height="${regionDraft.h*p.height}" fill="#1769f522" stroke="#1769f5"/>`;
 if(tracePoints.length)content+=`<polyline class="sim-wire" points="${tracePoints.map(pt=>`${pt[0]*p.width},${pt[1]*p.height}`).join(' ')}"/>`;
 overlay.innerHTML=content;
}
function renderInspector(){const el=$('#selection'),occ=$('#occurrences');if(!selection){el.innerHTML='<p class="subtle">点击原图中的位号，查看跨页位置。</p>';occ.innerHTML='';return;}
 el.innerHTML=`<div class="code-title">${esc(selection.code)}<span class="kind">${esc(kinds[selection.kind]||'元件候选')}</span></div><p class="selected-meta">来源：<strong>${{pdf:'PDF原生文字',ocr:'本机图像识别',corrected:'人工修正'}[selection.source]||'候选'}</strong>${selection.confidence===null?'':selection.confidence!==undefined?' · OCR置信度 '+Math.round(selection.confidence)+'%':''}</p><p class="selected-meta">原始文字：${esc(selection.original)}</p><button id="correct-code">修正位号 / 类型</button>`;
 occ.innerHTML='<h3>在图纸中的出现位置</h3>'+allOccurrences(selection.code).map(({p,c})=>`<button class="occurrence" data-occurrence="${esc(c.id)}" data-page="${p.number}"><span>第 ${p.number} 页</span><span>${esc(p.title)}</span></button>`).join('');
}
function selectCandidate(c){selection=c;renderInspector();renderList();drawOverlay();if(innerWidth<900)$('#inspector').classList.add('open');}
function setMode(next){mode=next;$$('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===mode));$('#review-tools').hidden=mode!=='review';$('#simulation-tools').hidden=mode!=='simulate';renderSimulation();drawOverlay();}
function inputValues(){return Object.fromEntries(Object.entries(doc?.inputs||{}).map(([k,v])=>[k,v==='on'?true:v==='off'||v==='trip'?false:v]));}
function renderSimulation(){const form=$('#sim-inputs'),out=$('#sim-results');if(!doc?.network){form.innerHTML='';out.innerHTML='<p class="subtle">本图纸尚未建立确认回路。切换「仿真」后可新建连接表；文字位号索引不会自动当作接线。</p>';$('#network-state').textContent='尚未建立确认回路';simResult=null;return;}
 const model=doc.network;simResult=solveNetwork(model,inputValues(),simPrevious);simPrevious=simResult.coils;
 form.innerHTML=(model.inputs||[]).map(i=>i.type==='breaker'?`<label>${esc(i.label)}<select data-sim="${esc(i.key)}"><option value="on" ${doc.inputs[i.key]==='on'?'selected':''}>合闸</option><option value="off" ${doc.inputs[i.key]==='off'?'selected':''}>分闸</option><option value="trip" ${doc.inputs[i.key]==='trip'?'selected':''}>保护脱扣</option></select></label>`:`<label class="toggle"><span>${esc(i.label)}</span><input type="checkbox" data-sim="${esc(i.key)}" ${doc.inputs[i.key]?'checked':''}></label>`).join('');
 let output='';if(simResult.unstable)output='<p class="warning">回路没有稳定状态：可能存在自断续或缺少延时模型，已停止显示负载得电。</p>';if(simResult.shorts.length)output+='<p class="warning">检测到电源短接、相间短接或不支持的电源并联，请核对连接表：'+esc(simResult.shorts.join('、'))+'</p>';
 output+=(simResult.warnings||[]).map(t=>`<p class="warning">${esc(t)}</p>`).join('');
 output+=model.edges.filter(e=>['coil','load','motor3'].includes(e.kind)).map(e=>`<div class="sim-result"><span>${esc(e.id)}</span><b>${e.confirmed?(simResult.energized.includes(e.id)?e.kind==='motor3'?'供电':'得电':'失电'):'未确认'}</b></div>`).join('');
 out.innerHTML=output+'<p class="sim-message">着色表示供电与回流路径。三相电机仅检查三相接通条件；不计算转速或电流。</p>';
 $('#network-state').textContent=`${model.edges.filter(e=>e.confirmed).length} 条已确认 · ${simResult.unconfirmed} 条待核对`;
}
async function loadDemo(){status('请选择你电脑上的PDF或图片；文件在本机处理');}
function regionDialog(c=null){if(!doc||busy)return;editCandidate=c;const f=$('#region-form');f.elements.code.value=c?.code||'';f.elements.kind.value=c?.kind||'K';$('#region-dialog').showModal();}
function networkEditor(){if(!doc)return;modelDraft=structuredClone(doc.network||emptyNetwork());renderNetworkEditor();$('#network-dialog').showModal();}
function renderNetworkEditor(){const m=modelDraft;const inputKeys=new Set((m.inputs||[]).map(i=>i.key));$('#network-editor').innerHTML=`<div class="node-fields"><label>回路名称<input data-model="name" value="${esc(m.name)}"></label><label>电源控制<input value="已确认支路才参与计算" disabled></label></div><h3>电源边界</h3><div class="network-scroll"><table class="network-table"><thead><tr><th>标识</th><th>正端 / 相端</th><th>回流端（相源留空）</th><th>供电开关</th></tr></thead><tbody>${m.sources.map((s,n)=>`<tr>${['id','positive','negative','input'].map(k=>`<td><input data-source="${n}" data-field="${k}" value="${esc(s[k]||'')}"></td>`).join('')}</tr>`).join('')}</tbody></table></div><button id="add-source">添加电源</button><h3>支路与器件</h3><div class="network-scroll"><table class="network-table"><thead><tr><th>位号</th><th>类型</th><th>节点 A</th><th>节点 B</th><th>控制开关 / 线圈</th><th>确认</th><th>原图</th><th></th></tr></thead><tbody>${m.edges.map((e,n)=>`<tr><td><input data-edge="${n}" data-field="id" value="${esc(e.id)}"></td><td><select data-edge="${n}" data-field="kind">${Object.entries({wire:'导线',switch:'手动 / PLC开关',no:'常开触点',nc:'常闭触点',coil:'线圈',load:'两端负载',motor3:'三相电机'}).map(([v,t])=>`<option value="${v}" ${e.kind===v?'selected':''}>${t}</option>`).join('')}</select></td><td><input data-edge="${n}" data-field="from" value="${esc(e.kind==='motor3'?e.terminals.join(','):e.from)}" aria-label="节点A；三相电机用逗号分隔三个端子"></td><td><input data-edge="${n}" data-field="to" value="${esc(e.kind==='motor3'?e.phaseSources.join(','):e.to)}" aria-label="节点B；三相电机填三个相源"></td><td><input data-edge="${n}" data-field="control" value="${esc(e.control)}"></td><td><input type="checkbox" data-edge="${n}" data-field="confirmed" ${e.confirmed?'checked':''} aria-label="确认 ${esc(e.id)}"></td><td><button data-trace="${n}">标注${e.path?.length?' ✓':''}</button></td><td><button data-delete-edge="${n}" aria-label="删除支路">×</button></td></tr>`).join('')}</tbody></table></div><p class="subtle">常开 / 常闭触点的控制栏填写线圈位号。手动开关的控制栏为操作开关名称。三相电机节点A填三个端子，节点B填对应相源，均以英文逗号分隔。标注时沿原导线逐点点击，双击结束。</p>`;}
function readDraft(){const m=modelDraft;m.name=$('[data-model="name"]').value;$$('[data-source]').forEach(i=>m.sources[Number(i.dataset.source)][i.dataset.field]=i.value.trim());$$('[data-edge]').forEach(i=>{const e=m.edges[Number(i.dataset.edge)],k=i.dataset.field,v=i.type==='checkbox'?i.checked:i.value.trim();if(e.kind==='motor3'&&['from','to'].includes(k))e[k==='from'?'terminals':'phaseSources']=v.split(',').map(s=>s.trim());else e[k]=v;});}
function prepareModel(m){m.inputs=m.inputs||[];const keys=new Set(m.inputs.map(i=>i.key));for(const key of [...m.sources.map(s=>s.input),...m.edges.filter(e=>e.kind==='switch').map(e=>e.control||e.id)].filter(Boolean))if(!keys.has(key)){m.inputs.push({key,label:key,type:'boolean',value:false});keys.add(key);}validateNetwork(m);return m;}
async function saveModel(){readDraft();const m=prepareModel(modelDraft);delete m.preset;doc.network=m;for(const i of m.inputs)if(doc.inputs[i.key]===undefined)doc.inputs[i.key]=i.value;simPrevious={};await persist();$('#network-dialog').close();renderSimulation();drawOverlay();status('连接表已保存 · 仅运行已确认支路');}
function normalPoint(e){const box=paper.getBoundingClientRect();return {x:(e.clientX-box.left)/box.width,y:(e.clientY-box.top)/box.height};}
const pointers=new Map();let drag=null,moved=false;
area.addEventListener('pointerdown',e=>{if(!doc)return;if(e.button!==0)return;area.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=false;drag={x:e.clientX,y:e.clientY,camera:{...camera},start:normalPoint(e),candidate:e.target.closest('[data-candidate]')?.dataset.candidate};if(pointers.size===2){const[a,b]=[...pointers.values()];drag={distance:Math.hypot(a.x-b.x,a.y-b.y),camera:{...camera}};}});
area.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId)||!drag)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const[a,b]=[...pointers.values()];const f=Math.hypot(a.x-b.x,a.y-b.y)/drag.distance;if(Number.isFinite(f)){const rect=area.getBoundingClientRect();camera={...drag.camera};zoom(f,(a.x+b.x)/2-rect.left,(a.y+b.y)/2-rect.top);moved=true;}return;}const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)moved=true;
 if(regionMode){const p=normalPoint(e);regionDraft={x:Math.min(p.x,drag.start.x),y:Math.min(p.y,drag.start.y),w:Math.abs(p.x-drag.start.x),h:Math.abs(p.y-drag.start.y)};drawOverlay();return;}
 if(!traceEdge){camera.x=drag.camera.x+dx;camera.y=drag.camera.y+dy;applyCamera();}});
area.addEventListener('pointerup',e=>{if(!pointers.has(e.pointerId))return;
 if(regionMode&&regionDraft&&regionDraft.w>.002&&regionDraft.h>.002){regionMode=false;area.classList.remove('region-mode');regionDialog();}
 else if(traceEdge&&!moved){const p=normalPoint(e);if(p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1){tracePoints.push([p.x,p.y]);drawOverlay();}}
 else if(!moved&&drag?.candidate){const p=normalPoint(e),all=doc.pages[pg-1].candidates.filter(c=>p.x>=c.rect.x&&p.x<=c.rect.x+c.rect.w&&p.y>=c.rect.y&&p.y<=c.rect.y+c.rect.h);if(new Set(all.map(c=>c.code)).size===1){const c=all.find(c=>c.id===drag.candidate)||all[0];if(c){selectCandidate(c);if(mode==='review')regionDialog(c);}}}
 pointers.delete(e.pointerId);drag=null;});
area.addEventListener('pointercancel',e=>{pointers.delete(e.pointerId);drag=null;});
area.addEventListener('dblclick',run(async()=>{if(!traceEdge)return;traceEdge.path=tracePoints.filter((p,i,a)=>!i||Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>.001);traceEdge.page=pg;traceEdge=null;tracePoints=[];modelDraft.preset=null;area.classList.remove('region-mode');renderNetworkEditor();$('#network-dialog').showModal();status('导线路径已标注；请核对支路后保存');}));
area.addEventListener('wheel',e=>{if(!doc)return;e.preventDefault();const b=area.getBoundingClientRect();zoom(Math.exp(-e.deltaY*.0014),e.clientX-b.left,e.clientY-b.top);},{passive:false});
$('#import-file').addEventListener('change',run(async e=>{for(const f of [...e.target.files])await importFile(f);e.target.value='';}));
$('#cancel-import').onclick=()=>{cancel=true;status('正在取消，原工程保持不变');};
$('#documents').onchange=run(e=>activate(e.target.value));
$('#search').oninput=()=>{renderList();drawOverlay();};$('#list-pages').onclick=()=>{listMode='pages';$('#list-pages').setAttribute('aria-pressed',true);$('#list-components').setAttribute('aria-pressed',false);renderList();};$('#list-components').onclick=()=>{listMode='components';$('#list-pages').setAttribute('aria-pressed',false);$('#list-components').setAttribute('aria-pressed',true);renderList();};
$('#list').onclick=run(async e=>{const code=e.target.closest('[data-code]')?.dataset.code;if(code){const first=allOccurrences(code)[0];if(first){selectCandidate(first.c);await gotoPage(first.p.number,first.c.rect);}return;}const b=e.target.closest('[data-page]');if(b)await gotoPage(b.dataset.page);});
$('#occurrences').onclick=run(async e=>{const b=e.target.closest('[data-occurrence]');if(!b)return;const p=doc.pages[Number(b.dataset.page)-1],c=p.candidates.find(c=>c.id===b.dataset.occurrence);selectCandidate(c);await gotoPage(p.number,c.rect);});
$('#selection').onclick=e=>{if(e.target.closest('#correct-code'))regionDialog(selection);};
$('#prev').onclick=run(()=>gotoPage(pg-1));$('#next').onclick=run(()=>gotoPage(pg+1));$('#page-number').onchange=run(e=>gotoPage(e.target.value));$('#zoom-in').onclick=()=>zoom(1.3);$('#zoom-out').onclick=()=>zoom(1/1.3);$('#fit').onclick=fitPage;$('#focus-circuit').onclick=focusCircuit;$$('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
$('#sim-inputs').onchange=run(async e=>{const key=e.target.dataset.sim;if(!key)return;doc.inputs[key]=e.target.type==='checkbox'?e.target.checked:e.target.value;renderSimulation();drawOverlay();await persist();});
$('#show-library').onclick=()=>{$('#library').classList.toggle('open');$('#inspector').classList.remove('open');};$('#show-inspector').onclick=()=>{$('#inspector').classList.toggle('open');$('#library').classList.remove('open');};
$('#add-region').onclick=()=>{if(!doc)return;setMode('review');regionMode=!regionMode;area.classList.toggle('region-mode',regionMode);status(regionMode?'拖动框选需要补录的元件位号':'已退出框选');};
$('#cancel-region').onclick=()=>{$('#region-dialog').close();regionDraft=null;drawOverlay();};$('#region-dialog').addEventListener('cancel',()=>{regionDraft=null;drawOverlay();});
$('#region-form').onsubmit=run(async e=>{e.preventDefault();const code=e.target.elements.code.value.trim().toUpperCase(),kind=e.target.elements.kind.value;
 if(!/^\d{1,4}[A-Z]{1,3}\d{1,4}(?:[.-]\d{1,3})?$/.test(code))throw Error('请填写完整位号，例如01K1');
 if(editCandidate){editCandidate.originalSource=editCandidate.originalSource||editCandidate.source;editCandidate.code=code;editCandidate.kind=kind;editCandidate.source='corrected';selection=editCandidate;}
 else{if(!regionDraft)throw Error('先在原图框选位置');if(regionDraft.x<0||regionDraft.y<0||regionDraft.x+regionDraft.w>1||regionDraft.y+regionDraft.h>1)throw Error('框选范围须在图纸内');const c={id:fileId(),code,kind,source:'corrected',original:'人工补录',rect:{...regionDraft}};doc.pages[pg-1].candidates.push(c);selection=c;}
 regionDraft=null;editCandidate=null;await persist();$('#region-dialog').close();renderList();renderInspector();drawOverlay();status('元件候选已修正，原始文字及位置已保留');});
$('#ocr').onclick=run(async()=>{if(!doc||busy)return;setBusy(true);$('#cancel-import').hidden=true;progress(0,100,'本机识别本页');try{const result=await recognizeImage(canvas,p=>progress(Math.round(p*100),100,'本机识别本页'));const page=doc.pages[pg-1];page.blocks.push(...result.blocks);const keep=page.candidates.filter(c=>c.source!=='ocr');page.candidates=keep.concat(result.candidates.filter(c=>!keep.some(k=>k.code===c.code&&Math.abs(k.rect.x-c.rect.x)<.01&&Math.abs(k.rect.y-c.rect.y)<.01)));page.status='图像文字已识别';await persist();renderList();drawOverlay();status(`本机OCR完成 · ${result.candidates.length} 个位号候选，需核对`);}finally{setBusy(false);$('#progress').hidden=true;}});
$('#ocr-scanned').onclick=run(async()=>{if(!doc||busy)return;const targets=doc.pages.filter(p=>p.status==='待图像识别');if(!targets.length){status('整本已有文字索引；需要重识别时请使用本页识别');return;}setBusy(true);cancel=false;$('#cancel-import').hidden=false;let worker=null;try{let current=0;worker=await createOCRWorker(f=>progress(current+f,targets.length,'整本扫描页OCR'));const staged=[];for(const p of targets){if(cancel)throw Error('已取消整本OCR，原索引保持不变');const temp=document.createElement('canvas');const scale=Math.min(2.5,3200/Math.max(p.width,p.height));temp.width=Math.ceil(p.width*scale);temp.height=Math.ceil(p.height*scale);if(pdf){const source=await pdf.getPage(p.number);await source.render({canvasContext:temp.getContext('2d'),viewport:source.getViewport({scale})}).promise;}else temp.getContext('2d').drawImage(imageBitmap,0,0,temp.width,temp.height);const result=await recognizeImage(temp,()=>{},worker);staged.push({page:p,result});current++;progress(current,targets.length,'整本扫描页OCR');temp.width=0;temp.height=0;}if(cancel)throw Error('已取消整本OCR，原索引保持不变');for(const {page,result} of staged){page.blocks.push(...result.blocks);page.candidates.push(...result.candidates);page.status='图像文字已识别';}await persist();renderList();drawOverlay();status(`整本扫描识别完成 · ${targets.length} 页，所有位号仍需核对`);}finally{await worker?.terminate();setBusy(false);$('#progress').hidden=true;}});
$('#new-network').onclick=()=>{if(!doc)return;modelDraft=emptyNetwork();renderNetworkEditor();$('#network-dialog').showModal();};$('#edit-network').onclick=networkEditor;
$('#network-editor').onclick=e=>{const del=e.target.closest('[data-delete-edge]'),trace=e.target.closest('[data-trace]');if(del){readDraft();modelDraft.edges.splice(Number(del.dataset.deleteEdge),1);renderNetworkEditor();}if(e.target.closest('#add-source')){readDraft();modelDraft.sources.push({id:'S'+(modelDraft.sources.length+1),positive:'',negative:'',input:''});renderNetworkEditor();}if(trace){readDraft();traceEdge=modelDraft.edges[Number(trace.dataset.trace)];tracePoints=[];$('#network-dialog').close();area.classList.add('region-mode');status('沿原导线逐点点击，双击结束；完成后保存连接表');}};
$('#add-edge').onclick=()=>{readDraft();modelDraft.edges.push({id:'E'+(modelDraft.edges.length+1),kind:'wire',from:'',to:'',control:'',confirmed:false,page:pg});renderNetworkEditor();};$('#save-network').onclick=run(saveModel);
$('#export-project').onclick=run(async()=>{if(!doc)throw Error('请先导入图纸');await persist();const array=new Uint8Array(doc.bytes);let binary='';for(let i=0;i<array.length;i+=32768)binary+=String.fromCharCode(...array.subarray(i,i+32768));download(doc.name.replace(/\.[^.]+$/,'')+'.drawing.json',JSON.stringify({schema:'circuit-workbench/1',document:{...doc,bytes:btoa(binary)}}));status('已导出原图、识别坐标、修正及回路连接表');});
$('#restore-file').onchange=run(async e=>{const file=e.target.files[0];if(!file)return;if(file.size>350*1024*1024)throw Error('工程文件过大');const data=JSON.parse(await file.text());if(data.schema!=='circuit-workbench/1'||!data.document?.pages?.length||data.document.pages.length>1000||typeof data.document.bytes!=='string')throw Error(data.schema==='circuit-builder/1'?'这是仿真电路，请到「电路搭建 → 属性 → 导入电路」恢复':'请选择图纸备份文件');const next=data.document;if(next.network)validateNetwork(next.network);for(const p of next.pages){if(!Number.isFinite(p.width)||!Number.isFinite(p.height)||p.width<=0||p.height<=0||!Array.isArray(p.candidates)||!Array.isArray(p.blocks))throw Error('工程页数据无效');for(const c of p.candidates)if(!c.code||!c.rect||!['x','y','w','h'].every(k=>Number.isFinite(c.rect[k])))throw Error('工程元件坐标无效');}
 next.bytes=Uint8Array.from(atob(next.bytes),c=>c.charCodeAt(0)).buffer;next.id=await restoredDocumentIdentity(next);next.updated=Date.now();next.inputs=next.inputs||{};if(next.mime==='application/pdf'){const check=await openPdf(next.bytes);if(check.numPages!==next.pages.length){await check.destroy();throw Error('原图与索引页数不一致');}await check.destroy();}else if(!/^image\/(png|jpeg|webp)$/.test(next.mime))throw Error('不支持的工程原图类型');await putDocument(next);documents=await listDocuments();await activate(next.id);e.target.value='';status('工程恢复完成');});
new ResizeObserver(()=>{if(doc)fitPage();}).observe(area);
window.addEventListener('keydown',e=>{if(e.key==='Escape'){regionMode=false;traceEdge=null;tracePoints=[];regionDraft=null;area.classList.remove('region-mode');$('#library').classList.remove('open');$('#inspector').classList.remove('open');drawOverlay();}});

// Reuse the current drawing/page inside the main workspace.
let traceContext='',forceTracePage=false;
window.addEventListener('open-pdf-trace',()=>{let last;try{last=JSON.parse(localStorage.getItem('circuit-trace-active')||'null');}catch{}const activeId=forceTracePage?doc?.id:(localStorage.getItem('circuit-active')||doc?.id);const page=forceTracePage?pg:(last&&last.id===activeId?last.page:pg);forceTracePage=false;const frame=$('#trace-frame'),context=activeId?activeId+':'+page:'saved';if(frame.getAttribute('src')&&traceContext===context)return;traceContext=context;frame.src='trace.html?v=public-generic-symbols-v2&embedded=1'+(activeId?'&document='+encodeURIComponent(activeId)+'&page='+page:'');});
$('#trace-current').onclick=()=>{forceTracePage=true;$('#open-trace').click();};
window.addEventListener('refresh-pdf-library',run(async()=>{documents=await listDocuments();documentList();const id=localStorage.getItem('circuit-active');if(id&&id!==doc?.id&&documents.some(d=>d.id===id))await activate(id);}));
if($('#open-trace').getAttribute('aria-pressed')==='true')window.dispatchEvent(new Event('open-pdf-trace'));
await run(async()=>{documents=await listDocuments();documentList();const id=localStorage.getItem('circuit-active');if(documents.length)await activate(documents.some(d=>d.id===id)?id:documents[0].id);})();
if(new URLSearchParams(location.search).get('workspace')==='trace')$('#open-trace').click();
