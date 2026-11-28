export const visionCategories={
 component:'器件',interface:'接口或供电边界',group:'组合外框',reference:'说明或端子表',uncertain:'图形待核对'
};

export function readVisionReview(data,pdfHash,total){
 if(!data||data.schema!=='circuit-ai-review/1'||data.pdfHash!==pdfHash||data.totalPages!==total)
  throw Error('该 AI 结果与当前原 PDF 不匹配');
 if(typeof data.model!=='string'||!data.model.trim()||data.model.length>80||
  !Array.isArray(data.findings)||data.findings.length>1000)
  throw Error('AI 复核结果格式无效');
 const findings=data.findings.map(row=>{
  if(!row||!Number.isInteger(row.page)||row.page<1||row.page>total||!Object.hasOwn(visionCategories,row.category)||
   typeof row.title!=='string'||!row.title.trim()||row.title.length>120||
   typeof row.evidence!=='string'||!row.evidence.trim()||row.evidence.length>360||
   !Array.isArray(row.box)||row.box.length!==4||row.box.some(k=>!Number.isFinite(k)||k<0||k>1)||
   row.box[2]<=0||row.box[3]<=0||row.box[0]+row.box[2]>1.00001||row.box[1]+row.box[3]>1.00001)
   throw Error('AI 复核结果包含无效的页码、区域或说明');
  const {page,category,title,evidence,box}=row;
  return {page,category,title,evidence,box:[...box]};
 });
 return {schema:'circuit-ai-review/1',pdfHash,totalPages:total,model:data.model,findings};
}
