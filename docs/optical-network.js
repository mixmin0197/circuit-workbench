import {defs} from './symbols.js?v=public-generic-symbols-v2';
// Physical optical continuity only. Endpoint modules never imply protocol forwarding.
export function opticalNetwork(project){const byId=new Map(project.components.map(c=>[c.id,c])),adj=new Map(),join=(a,b)=>{if(!adj.has(a))adj.set(a,new Set());if(!adj.has(b))adj.set(b,new Set());adj.get(a).add(b);adj.get(b).add(a);};
 for(const w of project.wires)if(w.medium==='optical'&&w.confirmed!==false&&[w.from,w.to].every(e=>defs[byId.get(e.component)?.type]?.model?.medium==='optical'))join(w.from.component+':'+w.from.port,w.to.component+':'+w.to.port);
 for(const c of project.components)for(const [a,b]of defs[c.type]?.model?.opticalPairs||[])join(c.id+':'+a,c.id+':'+b);
 const reachable=(id,port)=>{const seen=new Set(),todo=[id+':'+port];while(todo.length){const n=todo.pop();if(seen.has(n))continue;seen.add(n);todo.push(...adj.get(n)||[]);}return [...seen];};return {reachable};}
