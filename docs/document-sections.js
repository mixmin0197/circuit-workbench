export const SECTION_REVISION='document-sections-1';
const number=p=>p.source?.page??p.page??0;
export const sectionNames={cover:'封面',revision:'更改记录',contents:'图纸目录',parts:'器件清单',bom:'BOM清单',layout:'安装布置资料',manual:'手动归入资料',circuit:'电路图'};
export function pageTextInfo(blocks,width,height){
 const top=blocks.filter(b=>b.y<height*.23&&(b.h??9)>=8).map(b=>b.text).join(' '),footer=blocks.filter(b=>b.x>width*.58&&b.y>height*.905&&b.y<height*.955&&(b.h??9)>=8),title=footer.filter(b=>!/^\d+(?:[.-]\d+)?$|^(?:A\d+|IH)$/.test(b.text)).map(b=>b.text).join(' ').slice(0,160),sheets=footer.filter(b=>/^\d+(?:[.-]\d+)?$/.test(b.text)&&b.x>width*.88).sort((a,b)=>a.y-b.y);
 return {top,title,sheet:sheets[0]?.text||null,text:blocks.map(b=>b.text).join(' ').slice(0,30000),blank:blocks.every(b=>!b.text?.trim())};
}
export function classifyDocumentPages(infos){
 const rows=infos.slice().sort((a,b)=>number(a)-number(b)),result=new Map();
 for(const r of rows){const t=r.info||r,head=t.top||'',title=t.title||'',text=t.text||'';let category='circuit',reason='保留为电路页；不因符号未识别而移出';
  if(/(?:电气)?图纸目录|TABLE OF CONTENTS|DRAWING INDEX/i.test(head)){category='contents';reason='页面标题为图纸目录';}
  else if(/更改记录|更改履历|REVISION HISTORY/i.test(head)){category='revision';reason='页面标题为更改记录';}
  else if(/器件清单|元器件清单|PARTS LIST/i.test(head)){category='parts';reason='页面标题为器件清单';}
  else if(/\bBOM\b/i.test(title)||['子件编码','子件名称','子件规格','制造商','数量'].filter(w=>head.includes(w)).length>=4){category='bom';reason='BOM标题或物料表头';}
  else if(/安装布置|柜内布置|安装布局|MOUNTING LAYOUT|CABINET LAYOUT/i.test(title)){category='layout';reason='页面标题为安装布置资料';}
  result.set(r.id,{kind:category==='circuit'?'circuit':'reference',category,label:sectionNames[category],reason});
 }
 const toc=rows.find(r=>result.get(r.id).category==='contents');
 if(toc)for(const r of rows.filter(r=>number(r)<number(toc)&&(r.info||r).blank)){result.set(r.id,{kind:'reference',category:'cover',label:sectionNames.cover,reason:'目录前的无文字封面；保留原PDF'});}
 // Installation drawings form a separate numbered series after the lists.
 // Require multiple mounting/rail/layout headings in that series, not simply
 // a late PDF page number. PLC pin and communication sheets stay in circuits.
 const listEnd=Math.max(0,...rows.filter(r=>['parts','bom'].includes(result.get(r.id).category)).map(number)),series=new Map();
 for(const r of rows.filter(r=>number(r)>listEnd&&listEnd>0)){const t=r.info||r,m=(t.sheet||'').match(/^(\d+)-\d+$/);if(m){if(!series.has(m[1]))series.set(m[1],[]);series.get(m[1]).push(r);}}
 for(const group of series.values())if(group.filter(r=>/安装板|安装布置|布置|导轨|距\s*离\s*[\d.-]+\s*mm|MOUNTING|LAYOUT/i.test((r.info||r).text||'')).length>=2)for(const r of group)result.set(r.id,{kind:'reference',category:'layout',label:sectionNames.layout,reason:'物料清单后的独立安装图号序列，含多页安装板/导轨布置证据'});
 return result;
}
export function allDocumentPages(p){return [...p.pages||[],...p.referencePages||[]].sort((a,b)=>number(a)-number(b));}
export function restoreDocumentSections(p){
 const a=p.referenceArchive||{},out={...p,pages:allDocumentPages(p),components:[...p.components,...a.components||[]],wires:[...p.wires,...a.wires||[]],crossPage:{...p.crossPage,links:[...p.crossPage?.links||[],...a.links||[]]}};
 for(const key of ['sourceLabels','notes','pageBackgrounds'])if(p[key]||a[key])out[key]=[...p[key]||[],...a[key]||[]];
 for(const [key,order]of [['components',a.componentOrder],['wires',a.wireOrder]])if(order){const at=new Map(order.map((id,i)=>[id,i]));out[key].sort((a,b)=>(at.get(a.id)??1e9)-(at.get(b.id)??1e9));}
 delete out.referencePages;delete out.referenceArchive;return out;
}
export function partitionDocument(p,decisions=new Map()){
 const out=structuredClone(restoreDocumentSections(p));
 for(const page of out.pages){const decision=decisions.get(page.id);if(decision)page.automaticSection=structuredClone(decision);page.automaticSection??=page.documentSection?structuredClone(page.documentSection):undefined;if(page.automaticSection)page.documentSection=structuredClone(page.automaticSection);if(page.sectionOverride){const category=page.sectionOverride==='circuit'?'circuit':page.automaticSection?.kind==='reference'?page.automaticSection.category:'manual';page.documentSection={kind:page.sectionOverride,category,label:sectionNames[category],reason:'用户手动归类'};}}
 const refs=new Set(out.pages.filter(p=>p.documentSection?.kind==='reference').map(p=>p.id)),componentIds=new Set(out.components.filter(c=>refs.has(c.pageId)).map(c=>c.id));
 const archive={components:out.components.filter(c=>componentIds.has(c.id)),wires:out.wires.filter(w=>componentIds.has(w.from.component)||componentIds.has(w.to.component)||refs.has(w.pageId)),links:(out.crossPage?.links||[]).filter(l=>componentIds.has(l.a)||componentIds.has(l.b)),componentOrder:out.components.map(c=>c.id),wireOrder:out.wires.map(w=>w.id)};
 out.referencePages=out.pages.filter(p=>refs.has(p.id));out.pages=out.pages.filter(p=>!refs.has(p.id));out.components=out.components.filter(c=>!componentIds.has(c.id));const wireIds=new Set(archive.wires.map(w=>w.id));out.wires=out.wires.filter(w=>!wireIds.has(w.id));out.crossPage.links=out.crossPage.links.filter(l=>!componentIds.has(l.a)&&!componentIds.has(l.b));
 const pageOf=item=>item.pageId||out.referencePages.find(p=>item.x>=p.x&&item.x<=p.x+p.width&&item.y>=p.y&&item.y<=p.y+p.height)?.id;
 for(const key of ['sourceLabels','notes','pageBackgrounds'])if(out[key]){archive[key]=out[key].filter(item=>refs.has(pageOf(item)));out[key]=out[key].filter(item=>!refs.has(pageOf(item)));}
 if(out.background&&refs.has(out.background.pageId)){archive.pageBackgrounds??=[];archive.pageBackgrounds.push(out.background);delete out.background;}
 out.referenceArchive=archive;
 if(out.documentRecognition){out.documentRecognition.sectionRevision=SECTION_REVISION;if(!out.pages.some(p=>p.id===out.documentRecognition.activePage))out.documentRecognition.activePage=out.pages[0]?.id||null;}
 return out;
}
