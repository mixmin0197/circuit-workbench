import {identifierTokens,codeKind} from './label-recognition.js?v=generic-release-v1';
import * as pdfjs from './vendor/pdf.min.mjs';
pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;
export const pdfOptions={cMapUrl:new URL('./vendor/cmaps/',import.meta.url).href,cMapPacked:true,standardFontDataUrl:new URL('./vendor/standard_fonts/',import.meta.url).href};
export const kinds={K:'继电器 / 接触器',Q:'断路器',S:'按钮 / 开关',F:'保护器件',M:'电机',E:'加热 / 负载',H:'指示器',A:'模块',X:'端子',T:'变压器',U:'驱动器',B:'传感器',R:'电阻',C:'电容',other:'其他'};
export const classify=codeKind;
export function codesIn(text){return identifierTokens(text).filter(t=>t.role==='device'||t.role==='channel').map(t=>({...t,at:t.at}));}
function candidates(blocks){return blocks.filter(b=>b.y>.06&&b.y<.86).flatMap((b,i)=>codesIn(b.text).map((m,j)=>({id:crypto.randomUUID(),code:m.code,kind:classify(m.code),source:b.source||'pdf',original:b.text,confidence:b.confidence??null,rect:{x:b.x+b.w*m.at/Math.max(1,b.text.length),y:b.y,w:Math.max(.004,b.w*m.code.length/Math.max(1,b.text.length)),h:b.h},block:i})));}
export async function openPdf(bytes){return pdfjs.getDocument({...pdfOptions,data:bytes.slice(0)}).promise;}
export async function recognizePdf(bytes,progress,isCancelled){
 const pdf=await openPdf(bytes);const pages=[];
 try{if(pdf.numPages>1000)throw Error('单个工程最多支持 1000 页');
 for(let n=1;n<=pdf.numPages;n++){if(isCancelled())throw Error('已取消导入，原工程保持不变');const p=await pdf.getPage(n),v=p.getViewport({scale:1}),text=await p.getTextContent();
 const blocks=text.items.filter(t=>t.str?.trim()).map(t=>{const m=pdfjs.Util.transform(v.transform,t.transform),h=Math.max(1,Math.hypot(m[2],m[3]));return {text:t.str,x:m[4]/v.width,y:(m[5]-h)/v.height,w:Math.max(.001,t.width/v.width),h:h/v.height,source:'pdf'};});
 const cs=candidates(blocks);pages.push({number:n,width:v.width,height:v.height,blocks,candidates:cs,title:guessTitle(blocks,n),status:blocks.length?'文字已提取':'待图像识别'});progress(n,pdf.numPages);p.cleanup();}
 return pages;}finally{await pdf.destroy();}
}
function guessTitle(blocks,n){const b=blocks.filter(b=>b.y>.84&&b.x>.60&&b.x<.92&&/[\u4e00-\u9fff]/.test(b.text)&&b.text.trim().length>2&&b.text.length<30);return b.at(-1)?.text||`第 ${n} 页`;}
export function imagePage(width,height){return {number:1,width,height,title:'图像图纸',blocks:[],candidates:[],status:'待图像识别'};}
export async function createOCRWorker(progress){
 if(!window.Tesseract)throw Error('图片识别引擎未加载，请刷新后重试');
 const base=new URL('./vendor/',import.meta.url).href;
 return window.Tesseract.createWorker('eng',1,{workerPath:base+'worker.min.js',corePath:base+'tesseract-core-lstm.wasm.js',langPath:base,gzip:false,logger:m=>{if(m.status==='recognizing text')progress(m.progress);}});
 }
export async function recognizeImage(image,progress,existingWorker=null){
 const worker=existingWorker||await createOCRWorker(progress);
 try{await worker.setParameters({tessedit_pageseg_mode:'11',user_defined_dpi:'300'});const {data}=await worker.recognize(image,{}, {blocks:true});
 const width=typeof image==='string'?data.imageSize?.width:image.width,height=typeof image==='string'?data.imageSize?.height:image.height;
 const blocks=[];for(const block of data.blocks||[])for(const para of block.paragraphs||[])for(const line of para.lines||[])for(const word of line.words||[]){const box=word.bbox;blocks.push({text:word.text,x:box.x0/width,y:box.y0/height,w:(box.x1-box.x0)/width,h:(box.y1-box.y0)/height,source:'ocr',confidence:word.confidence});}
 return {blocks,candidates:candidates(blocks)};
 }finally{if(!existingWorker)await worker.terminate();}
}
