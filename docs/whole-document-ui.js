import {readVisionReview,visionCategories} from './vision-review.js?v=visual-review-v1';
import {documentLinkageAudit} from './document-linkage.js?v=public-generic-symbols-v2';
import {tracePage} from './vector-trace.js?v=public-generic-symbols-v2';
import * as pdfjs from './vendor/pdf.min.mjs';
import {pageRecord,documentAudit,documentProject,inventoryCSV,sectionedRecords,DOCUMENT_ENGINE,RECOGNITION_REVISION} from './document-network.js?v=public-generic-symbols-v2';
import {traceSession} from './trace-session.js';
import {transferStore} from './trace-transfer.js?v=public-generic-symbols-v2';
import {download,getDocument} from './storage.js?v=workflow-v1';
import {validateProject} from './circuit-solver.js?v=public-generic-symbols-v2';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const WHOLE_CACHE_VERSION='generic-symbols-1';

export function mountWholeDocument({context,openPage,setBusy}){const bar=document.createElement('section');bar.className='whole-controls';bar.innerHTML='<button id="whole-start">整份PDF识别 / 继续</button><button id="whole-stop" disabled>暂停</button><button id="whole-report">核对整份图纸 / 导入仿真</button><span id="whole-progress" role="status">逐页识别 · 本机保存 · 保留原PDF</span>';document.querySelector('.controls').after(bar);const dialog=document.createElement('dialog');dialog.className='whole-report';dialog.innerHTML='<header><h2>整份PDF工程核对</h2><button id="whole-close">关闭</button></header><p>已识别元件与未分类图形分开统计。双向引用与唯一端子匹配的线路自动贯通；有原图依据的同一器件自动联动。歧义和未知内部功能保留核对，不以“批量完成”表示全部识别正确。</p><nav><button id="whole-csv">导出元件端子CSV</button><button id="whole-ai-import" type="button" aria-expanded="false">导入 AI 复核结果</button><button id="whole-json">导出接线网络JSON</button><button id="whole-simulator">导入整份工程到仿真</button></nav><input id="whole-search" type="search" aria-label="筛选全图元件或图页" placeholder="搜索位号、端子、图页、信号或问题"><section id="whole-ai-editor" hidden><label for="whole-ai-json">粘贴 AI 复核 JSON</label><textarea id="whole-ai-json" rows="4" spellcheck="false"></textarea><button id="whole-ai-save" type="button">保存复核结果</button></section><p id="whole-ai-status" role="status" hidden></p><div id="whole-content"></div>';document.body.append(dialog);const $=s=>document.querySelector(s);let records=[],review=null,owner=null,running=false,paused=false;const status=t=>$('#whole-progress').textContent=t;const key=id=>id+':whole:'+DOCUMENT_ENGINE+':'+RECOGNITION_REVISION+':'+WHOLE_CACHE_VERSION;
async function restore(){const c=context();if(!c.documentId)throw Error('请先在图纸库选择或导入PDF');if(owner===c.documentId)return c;records=[];owner=c.documentId;$('#whole-ai-status').hidden=true;review=await traceSession('get',owner+':vision-review-v1');const manifest=await traceSession('get',key(owner));if(manifest)for(const n of manifest.pages||[]){const r=await traceSession('get',key(owner)+':'+n);if(r)records.push(r);}records.sort((a,b)=>a.page-b.page);return c;}
function render(){records=sectionedRecords(records);const audit=documentAudit(records),s=audit.stats,q=$('#whole-search').value.trim().toLowerCase(),match=t=>!q||String(t).toLowerCase().includes(q);let html=`<p class="whole-totals">已处理 ${s.completed}/${context().pdf?.numPages||0} 页 · ${s.failed} 页失败 · ${s.circuitPages}页电路 / ${s.referencePages}页资料 · ${s.devices} 处器件/接口 · ${s.ports} 个端口 · ${s.connections} 条本页连接 · ${s.crossPageCandidates} 对明确跨页接线</p><p>待核对：${s.unknown} 处未分类轮廓、${s.untyped} 条未关联文字候选、${audit.unresolved.length} 条跨页引用、${s.blocked} 个端子冲突元件已隔离。轮廓可能包含表格或图框，不等同于漏识别元件数。</p><details open><summary>图页与遗漏核对</summary><div class="whole-pages">`;for(const r of records.filter(r=>match([r.page,r.sheet,r.error,...r.inventory?.map(c=>c.tag)||[]].join(' '))))html+=`<button data-whole-page="${r.page}" ${running?'disabled':''}>PDF ${r.page}${r.sheet?' / 图 '+E(r.sheet):''}：${r.error?'失败 '+E(r.error):r.documentSection?.kind==='reference'?`资料 · ${E(r.documentSection.label)}（不参与仿真）`:`${r.stats.devices} 处器件 · ${r.stats.connections} 条连接 · ${r.stats.unknown} 处未分类${r.unsupported?' · '+E(r.unsupported):''}`}</button>`;html+='</div></details><details open><summary>元件与端子清单（最多显示300行，CSV包含全部）</summary><div class="whole-table-wrap"><table><thead><tr><th>PDF页 / 图号</th><th>位号</th><th>类型</th><th>端子与功能</th></tr></thead><tbody>';let n=0;for(const r of records.filter(r=>!r.error&&r.documentSection?.kind!=='reference'))for(const c of r.inventory){if(!match([r.page,r.sheet,c.tag,c.name,...c.ports.map(t=>t.label)].join(' '))||n++>=300)continue;html+=`<tr><td><button data-whole-page="${r.page}" ${running?'disabled':''}>${r.page} / ${E(r.sheet||'未提取')}</button></td><td>${E(c.tag)}</td><td>${E(c.name)}</td><td>${E(c.ports.map(t=>t.label).join('；'))}</td></tr>`;}html+='</tbody></table></div></details><details open><summary>自动跨页接线（双向引用、同名信号与唯一端子）</summary>';for(const l of audit.links.filter(l=>match(l.signal+' '+l.fromPage+' '+l.toPage)))html+=`<p>${E(l.signal)}：<button data-whole-page="${l.fromPage}" ${running?'disabled':''}>PDF ${l.fromPage} ${E(l.fromRef)}</button> ↔ <button data-whole-page="${l.toPage}" ${running?'disabled':''}>PDF ${l.toPage} ${E(l.toRef)}</button> · 导入后自动贯通</p>`;html+='</details><details><summary>跨页未接通原因</summary>';for(const u of audit.unresolved.filter(u=>match([u.page,u.ref.signal,u.reason].join(' '))).slice(0,300))html+=`<p>PDF ${u.page} · ${E(u.ref.signal||u.ref.text)}：${E(u.reason)}</p>`;html+='</details><details><summary>跨页器件身份（带原图依据自动关联，歧义保留核对）</summary>';for(const g of audit.shared.filter(g=>match(g.tag)))html+=`<p>${E(g.tag)}：${g.members.map(m=>'PDF '+m.page).join('、')}</p>`;html+='</details>';const linkage=documentLinkageAudit(documentProject(records,{documentId:owner,totalPages:context().pdf?.numPages})),ls=linkage.stats;html=`<section class="network-summary"><h3>多图纸联动准备 · ${linkage.status==='checks-passed'?'规则检查通过':'仍需核对'}</h3><p>导入后自动接通${ls.crossConnected}条跨页接线，关联${ls.linkedDevices}组跨页器件；${ls.pendingDevices}组器件身份仍有疑点。${ls.suppressedSources}处页内测试源改由上游供电，避免绕过上游开关。</p><p>运行时仅电路页共同求解，目录、清单与安装资料独立保留；切换原图保留状态。点击仿真台「多图纸联动」定位未完成项。</p></section>`+html;$('#whole-content').innerHTML=(review?visionReviewHtml(review,match):'')+html;$('#whole-json').disabled=running||!s.completed;$('#whole-csv').disabled=running||!s.completed;$('#whole-simulator').disabled=running||!s.completed;}
function visionReviewHtml(report,match){
 const rows=report.findings.map((r,index)=>({r,index})).filter(({r})=>match([r.page,r.title,r.evidence].join(' ')));
 return `<details class="whole-vision-review" open><summary>AI 图形复核 · ${report.findings.length} 处</summary>
  <p>${E(report.model)} · 原图区域及识别依据</p>
  <div class="whole-vision-list">${rows.map(({r,index})=>`<div class="whole-vision-row">
   <div><b>PDF ${r.page} · ${E(r.title)}</b><small>${E(visionCategories[r.category])} · ${E(r.evidence)}</small></div>
   <button type="button" data-whole-ai-row="${index}" ${running?'disabled':''}>定位原图</button>
  </div>`).join('')||'<p>没有匹配的 AI 复核结果。</p>'}</div></details>`;
}
$('#whole-ai-import').onclick=()=>{
 const editor=$('#whole-ai-editor');
 editor.hidden=!editor.hidden;
 $('#whole-ai-import').setAttribute('aria-expanded',String(!editor.hidden));
 if(!editor.hidden)$('#whole-ai-json').focus();
};
$('#whole-ai-save').onclick=async()=>{
 const input=$('#whole-ai-json'),button=$('#whole-ai-save'),state=$('#whole-ai-status');
 button.disabled=true;
 try{
  const c=await restore(),id=c.documentId,raw=input.value;
  if(!c.pdf||!raw.trim()||raw.length>1_000_000)throw Error('请选择原 PDF 并粘贴有效的复核 JSON');
  const doc=await getDocument(id);
  if(!doc)throw Error('未找到本机原 PDF');
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',doc.bytes)),n=>n.toString(16).padStart(2,'0')).join('');
  const parsed=readVisionReview(JSON.parse(raw),digest,c.pdf.numPages);
  if(context().documentId!==id)throw Error('原图已切换，请重新导入');
  await traceSession('put',id+':vision-review-v1',parsed);
  if(context().documentId!==id)return;
  review=parsed;
  input.value='';
  $('#whole-ai-editor').hidden=true;
  $('#whole-ai-import').setAttribute('aria-expanded','false');
  state.textContent='AI 复核结果已保存到这份原图。';
  render();
 }catch(error){state.textContent=error.message;}
 finally{state.hidden=false;button.disabled=false;}
};
$('#whole-close').onclick=()=>dialog.close();$('#whole-search').oninput=render;$('#whole-content').onclick=async e=>{if(running)return;
 const suggestion=e.target.closest('[data-whole-ai-row]');
 if(suggestion){
  const row=review?.findings[Number(suggestion.dataset.wholeAiRow)];
  if(row){dialog.close();await openPage(row.page,row);}
  return;
 }
 const b=e.target.closest('[data-whole-page]');if(!b)return;dialog.close();await openPage(Number(b.dataset.wholePage));};$('#whole-report').onclick=async()=>{try{await restore();render();dialog.showModal();}catch(e){status(e.message);}};
$('#whole-start').onclick=async()=>{if(running)return;try{const c=await restore();if(!c.pdf)throw Error('请先导入PDF');if(c.busy)throw Error('请等待当前单页分析完成后再启动整份识别');if(c.pdf.numPages>256)throw Error('当前整份工程最多256页，请拆分图纸');running=true;paused=false;setBusy(true);$('#whole-start').disabled=true;$('#whole-stop').disabled=false;for(let n=1;n<=c.pdf.numPages;n++){if(paused)break;if(records.some(r=>r.page===n&&!r.error))continue;status(`正在识别 PDF 第 ${n}/${c.pdf.numPages} 页，结果逐页保存…`);let r;try{const page=await c.pdf.getPage(n),result=await tracePage(page,pdfjs.OPS,{whole:true});r=pageRecord(result,n,c.filename);validateProject(r.project);page.cleanup();}catch(e){r={page:n,error:e.message,engine:DOCUMENT_ENGINE};}records=records.filter(q=>q.page!==n);records.push(r);records.sort((a,b)=>a.page-b.page);await traceSession('put',key(owner)+':'+n,r);await traceSession('put',key(owner),{pages:records.map(r=>r.page),total:c.pdf.numPages,engine:DOCUMENT_ENGINE,updated:Date.now()});if(dialog.open)render();await new Promise(resolve=>setTimeout(resolve,0));}const s=documentAudit(records).stats;status(`${paused?'已暂停，可继续':'批量识别完成'}：${s.completed}/${c.pdf.numPages} 页，${s.failed} 页失败；${s.devices} 处器件/接口，${s.crossPageCandidates} 对明确跨页接线`);}catch(e){status('批量识别未完成：'+e.message);}finally{running=false;setBusy(false);$('#whole-start').disabled=false;$('#whole-stop').disabled=true;render();}};
$('#whole-stop').onclick=()=>{paused=true;status('正在保存当前页，随后暂停…');};$('#whole-csv').onclick=()=>download(context().filename+'-元件端子.csv',inventoryCSV(records),'text/csv;charset=utf-8');$('#whole-json').onclick=()=>download(context().filename+'-接线网络.json',JSON.stringify({filename:context().filename,audit:documentAudit(records),pages:records.map(({project,...r})=>r)},null,2));$('#whole-simulator').onclick=async()=>{try{const p=documentProject(records,{name:context().filename+' · 整份PDF工程',documentId:owner,totalPages:context().pdf?.numPages});validateProject(p);const id=crypto.randomUUID();await transferStore('put',id,p);(window.top||window).location.href='index.html?v=public-generic-symbols-v2&trace='+encodeURIComponent(id);}catch(e){status('工程导入未完成：'+e.message);}};
}
