import {sheetArrowText} from './sheet-arrow-index.js?v=public-generic-symbols-v2';
import {allDocumentPages,pageTextInfo,classifyDocumentPages} from './document-sections.js?v=page-sections-v1';
import {drawingTitle} from './circuit-overview.js?v=public-generic-symbols-v2';
import * as pdfjs from './vendor/pdf.min.mjs';
import {getDocument} from './storage.js?v=workflow-v1';
import {openPdf} from './recognition.js?v=generic-release-v1';
let currentId=null,currentPDF=null;
async function originalPdf(project){const id=project.documentRecognition?.documentId;if(!id)return null;if(currentId!==id){if(currentPDF)await currentPDF.destroy();const doc=await getDocument(id);if(!doc)throw Error('原PDF不在当前浏览器图纸库，请在原浏览器打开或重新批量识别');currentPDF=await openPdf(doc.bytes);currentId=id;}return currentPDF;}
export async function originalPageBackground(project,page,{scale=1.2,maxPixels=6_500_000}={}){
 const pdf=await originalPdf(project);
 if(!pdf||!page?.source?.page)return null;
 const source=await pdf.getPage(page.source.page),base=source.getViewport({scale:1});
 const renderScale=Math.min(scale,Math.sqrt(maxPixels/(base.width*base.height)));
 const viewport=source.getViewport({scale:renderScale}),canvas=document.createElement('canvas');
 canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
 try{
  const [text]=await Promise.all([
   source.getTextContent().catch(()=>null),
   source.render({canvasContext:canvas.getContext('2d'),viewport}).promise,
  ]);
  const arrowLabels=text?sheetArrowText(text.items,base,page,pdfjs.Util.transform):[];
  return {data:canvas.toDataURL('image/png'),x:page.x,y:page.y,width:page.width,height:page.height,
   opacity:.4,visible:true,pageId:page.id,source:page.source,renderScale,arrowLabels};
 }finally{canvas.width=canvas.height=0;}
}

export async function originalFeedbackRecord(project,page){
 const pdf=await originalPdf(project);if(!pdf||!page?.source?.page)return null;
 const source=await pdf.getPage(page.source.page),text=(await source.getTextContent()).items.map(t=>t.str).join('');
 if(!/消防|感温.*缆/.test(text)||!/反.*馈/.test(text))return null;
 const {tracePage}=await import('./vector-trace.js?v=public-generic-symbols-v2'),{pageRecord}=await import('./document-network.js?v=public-generic-symbols-v2');
 return pageRecord(await tracePage(source,pdfjs.OPS,{whole:true}),page.source.page,'原PDF反馈补全');
}

export async function originalPageTitles(project,onProgress=()=>{}){const pdf=await originalPdf(project);if(!pdf)return [];const titles=[];for(const [i,p]of project.pages.entries()){const page=await pdf.getPage(p.source.page),v=page.getViewport({scale:1}),text=await page.getTextContent(),blocks=text.items.map(t=>{const m=pdfjs.Util.transform(v.transform,t.transform);return{text:t.str,x:m[4],y:m[5]};});titles.push({id:p.id,title:drawingTitle(blocks,v.width,v.height)});onProgress(i+1,project.pages.length);if(i%8===7)await new Promise(r=>setTimeout(r,0));}return titles;}

export async function originalDocumentSections(project,onProgress=()=>{}){const pdf=await originalPdf(project);if(!pdf)throw Error('未找到原PDF');const rows=[],pages=allDocumentPages(project);for(const [i,p]of pages.entries()){if(!p.source?.page)continue;const source=await pdf.getPage(p.source.page),v=source.getViewport({scale:1}),text=await source.getTextContent(),blocks=text.items.map(t=>{const m=pdfjs.Util.transform(v.transform,t.transform);return{text:t.str,x:m[4],y:m[5],w:t.width,h:Math.hypot(t.transform[2],t.transform[3])};});rows.push({id:p.id,page:p.source.page,info:pageTextInfo(blocks,v.width,v.height)});onProgress(i+1,pages.length);if(i%8===7)await new Promise(r=>setTimeout(r,0));}return {rows,decisions:classifyDocumentPages(rows)};}
