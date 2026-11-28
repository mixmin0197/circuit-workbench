export function configurableDio(c){
 if(c?.type!=='signalInterface1')return null;
 const original=c.sourceGeometry;
 const match=original?.tag?.match(/^(\d+A\d+)\.DIO([1-9]|1[0-6])$/);
 if(!match||original.ports?.length!==1||original.ports[0].id!=='1'||
  String(original.ports[0].label)!==match[2])return null;
 return {module:match[1],channel:'DIO'+match[2],number:Number(match[2])};
}

export function plcInputPort(c){
 if(!c||c.referenceOnly||c.simulationBlocked)return null;
 if(c.type==='plcDI')return 'I';
 return configurableDio(c)?'1':null;
}

export function plcOutputRequested(output,inputs){
 return output.plcRule?.enabled?inputs?.[output.id]===output.plcRule.when:!!output.state;
}

export function plcRuleState(output,result){
 if(!output.plcRule?.enabled)return '';
 const value=result?.plcRuleInputs?.[output.id];
 return value===0||value===1?'自动 · 输入 '+value:'自动 · 输入不可用';
}

// PDF re-recognition assigns fresh component IDs. Carry rules only through unique original channel matches.
export function carryPlcRules(previous,incoming){
 const configured=previous.components.filter(c=>c.type==='plcDO'&&c.plcRule);
 if(!configured.length)return incoming;
 const keyFor=project=>{
  const pages=new Map((project.pages||[]).map(page=>[page.id,page.source?.page]));
  return c=>JSON.stringify([pages.get(c.pageId)??project.pageRecognition?.page,c.type,c.sourceGeometry?.tag||c.tag]);
 };
 const before=keyFor(previous),after=keyFor(incoming),lookup=new Map();
 const beforeById=new Map(previous.components.map(c=>[c.id,c]));
 for(const c of incoming.components.filter(c=>c.type==='plcDO'||plcInputPort(c))){
  const key=after(c);
  lookup.set(key,lookup.has(key)?null:c);
 }
 for(const source of configured){
  const output=lookup.get(before(source));
  if(!output)continue;
  const oldInput=beforeById.get(source.plcRule.inputId);
  const newInput=oldInput&&lookup.get(before(oldInput));
  output.plcRule={...source.plcRule,inputId:newInput?.id||source.plcRule.inputId};
 }
 return incoming;
}
