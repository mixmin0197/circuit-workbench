const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// A repeated number alone is insufficient. Require a continuous solid vector
// stroke between the actual circular terminal contours, with no jump across gaps.
export function recognizeTerminalBridges(g,bank){
 const nodes=bank.nodes||[],bridges=[];
 for(let i=1;i<nodes.length;i++){
  const a=nodes[i-1],b=nodes[i];if(a.label!==b.label)continue;
  const radius=Math.max(a.r,b.r),lines=(g.primitives||[]).filter(l=>!l.dashed&&distance(l.a,l.b)>.5&&[l.a,l.b].every(p=>p.x>=a.x-radius&&p.x<=b.x+radius&&Math.abs(p.y-(a.y+b.y)/2)<Math.max(radius*3,Math.min(25,(b.x-a.x)*.9))));
  const todo=lines.filter(l=>[l.a,l.b].some(p=>distance(p,a)<=a.r+.85)).map(l=>({line:l,path:[l]})),seen=new Set();let path=null;
  for(let j=0;j<todo.length;j++){const q=todo[j];if(seen.has(q.line))continue;seen.add(q.line);if([q.line.a,q.line.b].some(p=>distance(p,b)<=b.r+.85)){path=q.path;break;}for(const next of lines)if(!seen.has(next)&&[q.line.a,q.line.b].some(p=>[next.a,next.b].some(v=>distance(p,v)<.45)))todo.push({line:next,path:[...q.path,next]});}
  if(path)bridges.push({a:String(a.slot),b:String(b.slot),number:a.label,evidence:'solid_vector_bridge_between_terminal_contours',segments:path.map(l=>({a:l.a,b:l.b}))});
 }
 return bridges;
}
export function terminalSlotsBridged(c,a,b){
 const nodes=c.sourceGeometry?.nodes||[],bridges=c.sourceGeometry?.terminalBridges||[],label=slot=>c.terminalNumbers?.[slot]??nodes[Number(slot)-1]?.label;
 if(label(a)!==label(b))return false;const seen=new Set([String(a)]),todo=[String(a)];
 for(let i=0;i<todo.length;i++)for(const bridge of bridges){if(bridge.evidence!=='solid_vector_bridge_between_terminal_contours'||bridge.number!==label(a)||!bridge.segments?.length)continue;const next=bridge.a===todo[i]?bridge.b:bridge.b===todo[i]?bridge.a:null;if(next&&!seen.has(next)){seen.add(next);todo.push(next);}}
 return seen.has(String(b));
}
export function terminalNumberConflict(c,descriptors){const seen=new Map();for(const t of descriptors.filter(t=>t.known)){const key=JSON.stringify([t.number,t.level]),first=seen.get(key);if(first&&!terminalSlotsBridged(c,first.slot,t.slot))return true;if(!first)seen.set(key,t);}return false;}
