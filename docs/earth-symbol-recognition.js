const horizontal=line=>!line.dashed&&Math.abs(line.a.y-line.b.y)<.25;
const min=(line,axis)=>Math.min(line.a[axis],line.b[axis]);
const max=(line,axis)=>Math.max(line.a[axis],line.b[axis]);

export function recognizeEarthSymbols(g,blocks,devices=[]){
 const lines=g.primitives||[];
 const bars=lines.filter(horizontal).map(line=>({left:min(line,'x'),right:max(line,'x'),y:(line.a.y+line.b.y)/2}))
  .filter(bar=>bar.right-bar.left>=1.15&&bar.right-bar.left<=26);
 const stems=lines.filter(line=>!line.dashed&&Math.abs(line.a.x-line.b.x)<.35&&max(line,'y')-min(line,'y')>=2);
 // A printed PE label, all three bars, and an incoming stem are required.
 const labels=blocks.filter(block=>block.text.trim().toUpperCase()==='PE');
 const matches=[];
 for(const label of labels){
  const candidates=[];
  for(const bar of bars){
   const x=(bar.left+bar.right)/2,width=bar.right-bar.left;
   if(width<4||Math.abs(label.y-bar.y)>Math.max(8,width)||
    Math.min(Math.abs(label.x-bar.right),Math.abs(label.x+label.w-bar.left))>width*.95)continue;
   if(x<=g.width*.055||x>=g.width*.95||bar.y<=g.height*.09||bar.y>=g.height*.87)continue;
   const centered=bars.filter(other=>Math.abs((other.left+other.right)/2-x)<width*.13+.15);
   for(const direction of [1,-1]){
    const stem=stems.find(line=>Math.abs(line.a.x-x)<.65&&Math.abs((direction===1?max:min)(line,'y')-bar.y)<.65);
    if(!stem)continue;
    const port={id:'PE',label:'PE',x:stem.a.x,y:(direction===1?max:min)(stem,'y')};
    if(devices.some(device=>device.ports?.some(p=>Math.hypot(p.x-port.x,p.y-port.y)<1)))continue;
    const middle=centered.find(other=>{const span=other.right-other.left,gap=(other.y-bar.y)*direction;
     return span>width*.41&&span<width*.81&&gap>=width*.075&&gap<=width*.38;});
    if(!middle)continue;
    const last=centered.find(other=>{const span=other.right-other.left,gap=(other.y-middle.y)*direction;
     return span<width*.45&&span<(middle.right-middle.left)*.79&&gap>=width*.075&&gap<=width*.38;});
    if(!last)continue;
    const top=Math.min(bar.y,last.y),bottom=Math.max(bar.y,last.y);
    const box={x:bar.left-.35,y:top-.35,w:width+.7,h:bottom-top+.7};
    candidates.push({port,box,label,score:Math.abs(label.y-bar.y)+Math.min(Math.abs(label.x-bar.right),Math.abs(label.x+label.w-bar.left))});
   }
  }
  candidates.sort((a,b)=>a.score-b.score);
  const best=candidates[0];
  if(!best||candidates[1]&&candidates[1].score-best.score<.6||matches.some(m=>Math.hypot(m.port.x-best.port.x,m.port.y-best.port.y)<1))continue;
  matches.push(best);
 }
 return matches.map(({port,box,label})=>({
  type:'pe',tag:'PE',tagAnchor:label,displayName:'保护接地端',box,maskBoxes:[box],ports:[port],
  description:'原图保护接地符号，沿实际引线保留本页接地端。仿真中作为独立端点。',
  evidence:[{feature:'printed_pe_and_three_descending_bars_with_lead',count:3}],
 }));
}
