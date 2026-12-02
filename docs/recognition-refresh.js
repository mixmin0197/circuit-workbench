import {getDocument,listDocuments} from './storage.js?v=workflow-v1';
import {openPdf} from './recognition.js?v=generic-release-v1';
import * as pdfjs from './vendor/pdf.min.mjs';
import {tracePage} from './vector-trace.js?v=public-generic-symbols-v2';
import {traceProject} from './trace-transfer.js?v=public-generic-symbols-v2';
export async function refreshRecognizedPage(project){const source=project.background?.source;if(!source?.page)throw Error('此工程没有原PDF页码，请从自动追线重新导入');let doc=source.documentId?await getDocument(source.documentId):null;if(!doc){const matches=(await listDocuments()).filter(d=>d.mime==='application/pdf'&&d.name===source.filename);if(matches.length!==1)throw Error('未找到唯一的原PDF，请在自动追线打开同一PDF后重新导入');doc=matches[0];}const pdf=await openPdf(doc.bytes);try{const page=await pdf.getPage(source.page),r=await tracePage(page,pdfjs.OPS),p=traceProject(r,project.background.data,source.filename||doc.name,source.page);p.background.source.documentId=doc.id;return p;}finally{await pdf.destroy();}}

export async function refreshRecognizedDocument(project,onProgress=()=>{}){
 const id=project.documentRecognition?.documentId;if(!id)throw Error('当前工程没有整份PDF来源');const doc=await getDocument(id);if(!doc)throw Error('原PDF不在本机图纸库，请先在图纸库选择原文件');
 const {pageRecord,documentProject}=await import('./document-network.js?v=public-generic-symbols-v2'),pdf=await openPdf(doc.bytes),records=[];
 try{if(pdf.numPages>256)throw Error('整份工程最多256页');for(let n=1;n<=pdf.numPages;n++){onProgress(n,pdf.numPages);const page=await pdf.getPage(n);try{const result=await tracePage(page,pdfjs.OPS,{whole:true});records.push(pageRecord(result,n,doc.name));}catch(error){records.push({page:n,error:error.message});}finally{page.cleanup();}await new Promise(resolve=>setTimeout(resolve,0));}return documentProject(records,{name:project.name,documentId:id,totalPages:pdf.numPages});}finally{await pdf.destroy();}
}

export async function repairRecognizedLinks(project,plan,onProgress){
 const doc=await getDocument(project.documentRecognition.documentId);
 if(!doc)throw Error('当前浏览器未保存这份原 PDF');
 const {repairDocumentLinkage}=await import('./document-linkage-repair.js?v=public-generic-symbols-v2');
 const pdf=await openPdf(doc.bytes);
 try{return await repairDocumentLinkage(project,pdf,plan,onProgress);}
 finally{await pdf.destroy();}
}

export async function repairRecognizedSheetWiring(project,jobs,onProgress){
 const doc=await getDocument(project.documentRecognition.documentId);
 if(!doc)throw Error('当前浏览器未保存这份原 PDF');
 const {repairSheetWiring}=await import('./document-linkage-repair.js?v=public-generic-symbols-v2');
 const pdf=await openPdf(doc.bytes);
 try{return await repairSheetWiring(project,pdf,jobs,onProgress);}
 finally{await pdf.destroy();}
}
