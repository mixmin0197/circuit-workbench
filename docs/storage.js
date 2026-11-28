const DB='circuit-workbench-v1';
export async function database(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('documents',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
export async function putDocument(doc){const db=await database();await new Promise((resolve,reject)=>{const t=db.transaction('documents','readwrite');t.objectStore('documents').put(doc);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error||Error('保存中断'));});db.close();}
export async function listDocuments(){const db=await database();const docs=await new Promise((resolve,reject)=>{const r=db.transaction('documents').objectStore('documents').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});db.close();return docs.sort((a,b)=>b.updated-a.updated);}
export function download(name,content,type='application/json'){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}

export async function getDocument(id){const db=await database();try{return await new Promise((resolve,reject)=>{const r=db.transaction('documents').objectStore('documents').get(id);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}finally{db.close();}}

export function sameDocumentBytes(a,b){
 if(!a||!b||a.byteLength!==b.byteLength)return false;
 const left=new Uint8Array(a),right=new Uint8Array(b);
 return left.every((value,index)=>value===right[index]);
}
export async function importedDocumentIdentity(bytes,mime){
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
 const id=(mime==='application/pdf'?'pdf-':'image-')+hash;
 const saved=await listDocuments();
 const existing=saved.find(d=>d.id===id&&d.mime===mime&&sameDocumentBytes(d.bytes,bytes))||
  saved.find(d=>d.mime===mime&&sameDocumentBytes(d.bytes,bytes));
 return {id:existing?.id||id,existing};
}
export async function restoredDocumentIdentity(document){
 const id=document.id;
 if(typeof id!=='string'||!id||id.length>200)return (await importedDocumentIdentity(document.bytes,document.mime)).id;
 const existing=await getDocument(id);
 if(existing&&(existing.mime!==document.mime||!sameDocumentBytes(existing.bytes,document.bytes)))
  throw Error('图纸编号已被另一份原图使用，请先核对备份文件');
 return id;
}
