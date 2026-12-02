import {sectionNames} from './document-sections.js?v=page-sections-v1';
import {originalPageBackground} from './document-background.js?v=public-generic-symbols-v2';
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountReferenceLibrary(root,{getProject,movePage,openCircuit}){
 const button=document.createElement('button');button.id='cb-references';button.hidden=true;root.querySelector('#cb-pages').before(button);
 const move=document.createElement('button');move.id='cb-to-references';move.textContent='移到资料';move.title='当前页及其元件、接线会保留在资料区，可放回仿真';move.hidden=true;root.querySelector('#cb-pages').after(move);
 const dialog=document.createElement('dialog');dialog.className='document-references';dialog.id='reference-dialog';dialog.innerHTML=`<header><div><h2>图纸资料</h2><p id="reference-summary"></p></div><button id="reference-close">关闭 ×</button></header><div class="reference-filters"><label>资料类型<select id="reference-kind"><option value="">全部资料</option>${Object.entries(sectionNames).filter(([k])=>k!=='circuit').map(([k,v])=>`<option value="${k}">${E(v)}</option>`).join('')}</select></label><input id="reference-search" type="search" aria-label="搜索资料页" placeholder="PDF页码、目录、清单或图号"></div><div class="reference-layout"><nav id="reference-pages" aria-label="资料页列表"></nav><section class="reference-preview"><div class="reference-preview-heading"><strong id="reference-current"></strong><div><button id="reference-zoom-out" aria-label="缩小资料原图">−</button><button id="reference-fit">适应宽度</button><button id="reference-zoom-in" aria-label="放大资料原图">＋</button><button id="reference-restore">放回仿真</button></div></div><p id="reference-status" role="status"></p><div class="reference-image-scroll"><img id="reference-image" alt="资料页原图" hidden></div></section></div>`;root.append(dialog);
 const $=s=>dialog.querySelector(s);let selected=null,request=0,zoom=1;
 const pages=()=>getProject().referencePages||[];
 function render(){const p=getProject();button.hidden=!p.documentRecognition;button.textContent=`图纸资料${p.referencePages?.length?' · '+p.referencePages.length:''}`;move.hidden=!p.documentRecognition||!p.pages?.some(q=>q.id===p.documentRecognition.activePage);if(!dialog.open)return;$('#reference-summary').textContent=`${p.pages.length} 页仿真电路 · ${pages().length} 页资料。目录、清单与安装图独立保留，不参与通断求解。`;
  const q=$('#reference-search').value.trim().toLowerCase(),kind=$('#reference-kind').value,shown=pages().filter(p=>(!kind||p.documentSection?.category===kind)&&(!q||[p.source?.page,p.source?.sheet,p.name,p.documentSection?.label,p.source?.drawingTitle].join(' ').toLowerCase().includes(q)));
  const changed=!shown.some(p=>p.id===selected);if(changed)selected=shown[0]?.id||null;
  $('#reference-pages').innerHTML=shown.length?shown.map(p=>`<button data-reference-page="${E(p.id)}" aria-pressed="${p.id===selected}"><b>PDF ${p.source?.page||''} · ${E(p.documentSection?.label||'资料')}</b><span>${p.source?.sheet?'图号 '+E(p.source.sheet):'原PDF页'}</span></button>`).join(''):'<p>没有符合条件的资料页。</p>';
  if(changed)show(selected);$('#reference-restore').disabled=!selected;
 }
 async function show(id){selected=id;const n=++request,page=pages().find(p=>p.id===id);$('#reference-image').hidden=true;$('#reference-current').textContent=page?`PDF ${page.source?.page} · ${page.documentSection?.label||'资料'}`:'';$('#reference-status').textContent=page?'正在读取已保存的原PDF…':'选择左侧资料页';zoom=1;$('#reference-image').style.width='100%';if(!page)return;
  try{const p=getProject(),saved=p.referenceArchive?.pageBackgrounds?.find(b=>b.pageId===id),b=saved||await originalPageBackground(p,page);if(n!==request||!dialog.open)return;if(!b)throw Error('未找到资料原图');$('#reference-image').src=b.data;$('#reference-image').alt=`PDF第${page.source?.page}页 · ${page.documentSection?.label||'资料'}原图`;$('#reference-image').hidden=false;$('#reference-status').textContent='资料页原图 · 元件及接线数据保留在归档中，不参与当前仿真。';}catch(e){if(n===request)$('#reference-status').textContent=e.message;}
 }
 function open(id){if(id){$('#reference-kind').value='';$('#reference-search').value='';}selected=id||pages()[0]?.id||null;dialog.showModal();render();show(selected);}
 button.onclick=()=>open();move.onclick=async()=>{const id=getProject().documentRecognition?.activePage;if(id){await movePage(id,'reference');open(id);}};
 $('#reference-close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{request++;$('#reference-image').removeAttribute('src');});
 $('#reference-search').oninput=render;$('#reference-kind').onchange=render;$('#reference-pages').onclick=e=>{const b=e.target.closest('[data-reference-page]');if(b){show(b.dataset.referencePage);render();}};
 $('#reference-restore').onclick=async()=>{if(!selected)return;const id=selected;await movePage(id,'circuit');dialog.close();await openCircuit(id);};
 const setZoom=z=>{zoom=Math.max(.5,Math.min(4,z));$('#reference-image').style.width=100*zoom+'%';};$('#reference-zoom-in').onclick=()=>setZoom(zoom*1.35);$('#reference-zoom-out').onclick=()=>setZoom(zoom/1.35);$('#reference-fit').onclick=()=>setZoom(1);
 return {render,open};
}
