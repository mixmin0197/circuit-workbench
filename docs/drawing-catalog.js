export const drawingCatalog = [];
export const drawingCatalogById=Object.assign(Object.create(null),Object.fromEntries(drawingCatalog.map(q=>[q.id,q])));
const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/×/g,'x').replace(/[−–]/g,'-');
export function catalogPriority(q,query){
 const v=normalize(query).trim();if(!v)return 0;
 if([q.model,q.part,q.name,...(q.tags||'').split(/\s+/),...q.aliases||[]].some(x=>normalize(x)===v))return 1;
 return 0;
}
export function catalogMatches(q,query){
 const hay=normalize([q.name,q.type,q.model,q.part,q.tags,q.spec,q.behavior,q.group,...q.aliases||[],...Object.values(q.portLabels||{}),...(q.pages||[]).flatMap(n=>['PDF'+n,'第'+n+'页'])].join(' '));
 return normalize(query).trim().split(/\s+/).every(term=>hay.includes(term));
}
export function applyDrawingPreset(component,q){
 return {...component,catalogId:q.id,description:q.name+(q.model?' · '+q.model:''),ratings:{...q.ratings,...(q.model?{model:q.model}:{}),sourceText:[q.spec].filter(Boolean)},...(q.portLabels?{portLabels:{...q.portLabels}}:{}),...q.defaults};
}
