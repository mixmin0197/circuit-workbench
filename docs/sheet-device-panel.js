import {plcOutputRequested,plcRuleState} from './plc-rules.js?v=plc-rules-v1';
import {canForceCoil} from './circuit-solver.js?v=public-generic-symbols-v2';
import {coilTypes,defs,loadTypes,manualTypes,momentaryTypes,referenceTypes} from './symbols.js?v=public-generic-symbols-v2';

const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const names=new Intl.Collator('zh-CN',{numeric:true});
const normalize=value=>String(value??'').normalize('NFKC').trim().toLowerCase();
const powerTypes=new Set(['dc','ac','threephase']);
const breakerTypes=new Set(['breaker','breaker2','breaker3','breaker4','motorBreaker']);
const fuseTypes=new Set(['fuse','fusedTerminal']);

function controls(component,suppressed){
 const {type,id}=component,model=defs[type].model;
 if(suppressed.has(id)||component.simulationBlocked||component.referenceOnly)return [];
 if(canForceCoil(component))return [['coil-force','强制吸合'],['coil-auto','恢复线路控制']];
 if(model?.fusePairs)return model.fusePairs.map((_,i)=>[`fuse-${i}`,`第 ${i+1} 极`]);
 if(!manualTypes.includes(type))return [];
 if(type==='plcDO')return plcControls(component);
 if(momentaryTypes.includes(type))return [['hold','按住操作']];
 if(model?.selectorLR)return [['left','左转'],['center','中位停止'],['right','右转']];
 if(model?.positionTable)return (component.positions||component.sourceGeometry?.positions||[]).map((t,i)=>['pos-'+i,t+'位']);
 if(model?.twistCam)return [['left','左极限'],['center','恢复正常'],['right','右极限']];
 if(model?.brakingThermal)return [['hot','模拟过温'],['cool','恢复正常']];
 if(breakerTypes.has(type)||model?.breakerOwner)return [['trip','模拟脱扣'],['reset','合闸 / 复位']];
 if(type==='thermal'||model?.thermalOwner)return [['trip','模拟脱扣'],['reset','复位']];
 if(fuseTypes.has(type))return [['toggle','模拟熔断'],['reset','更换']];
 return [['toggle','切换']];
}

function plcControls(output){
 const edit=['plc-rule','PLC 联动'];
 return output.plcRule?.enabled?[edit]:[['plc-on','接通指令'],['plc-off','释放指令'],edit];
}
function status(c,state,result,suppressed){
 const {type}=c,model=defs[type].model;
 if(c.simulationBlocked)return ['待核对','warn'];
 if(type==='plcDO'){
  const output=result.closed?.[c.id],powered=result.modules?.[c.id];
  const requested=plcOutputRequested(c,result.plcRuleInputs),mode=plcRuleState(c,result)||'指令 '+Number(requested);
  return [`${mode} · ${powered?(output?'Q 接通':'Q 断开'):'模块未就绪'}`,output?'on':requested&&!powered?'warn':'idle'];
 }
 if(Object.hasOwn(result.plcInputValues||{},c.id)){
  const input=result.plcInputValues[c.id];
  return [input===null?'联动输入不可用':'联动输入 '+input,input===null?'warn':input?'on':'idle'];
 }
 if(type==='plcDI')return [`输入 ${state.active?1:0}`,state.active?'on':'idle'];
 if(suppressed.has(c.id))return ['由上游供电','idle'];
 if(powerTypes.has(type))return [c.state?'已接通':'已关闭',c.state?'on':'idle'];
 if(coilTypes.includes(type)){
  if(result.forcedCoilIds?.includes(c.id)){
   if(result.unstable)return ['强制请求 · 求解异常','warn'];
   return ['强制吸合 · '+(result.energized?.includes(c.id)?'线路得电':'线路未得电'),'warn'];
  }
  return [state.active?'已吸合':'未吸合',state.active?'on':'idle'];
 }
 if(model?.fusePairs)return [c.blownPoles?'有熔断':'正常',c.blownPoles?'warn':'idle'];
 if(fuseTypes.has(type))return [c.state?'已熔断':'正常',c.state?'warn':'idle'];
 if(model?.statusOwner||model?.status)return [c.state?'模拟失效':'正常',c.state?'warn':'idle'];
 if(model?.brakingThermal)return [state.tripped?'已过温':'正常',state.tripped?'warn':'idle'];
 if(type==='estop'||model?.emergencyOwner)return [c.state?'已按下':'已复位',c.state?'warn':'idle'];
 if(model?.positionTable){
  const names=c.positions||c.sourceGeometry?.positions||[],t=c.positionTable||c.sourceGeometry?.positionTable||[],p=c.position??0;
  return [(names[p]??'?')+'位',t.some(r=>r?.[p]===true)?'on':'idle'];
 }
 if(model?.selectorLR||model?.twistCam){
  const labels=model.selectorLR?['左转','中位停止','右转']:['左极限','正常','右极限'];
  return [labels[(c.position||0)+1],c.position?model.twistCam?'warn':'on':'idle'];
 }
 if(breakerTypes.has(type)||model?.breakerOwner)return [c.faulted?'已脱扣':state.closed?'已合闸':'已分闸',c.faulted?'warn':state.closed?'on':'idle'];
 if(type==='thermal'||model?.thermalOwner)return [state.tripped?'已脱扣':'正常',state.tripped?'warn':'idle'];
 if(momentaryTypes.includes(type))return [c.state?'已按下':'已松开',c.state?'on':'idle'];
 if(type==='changeover'||model?.changeover)return [state.closed?'接常开端':'接常闭端',state.closed?'on':'idle'];
 if(referenceTypes.includes(type)||manualTypes.includes(type)||model?.poweredSwitch||model?.linkedBreaker)return [state.closed?'闭合':'断开',state.closed?'on':'idle'];
 if(state.active||loadTypes.includes(type)||['motor3','motor6'].includes(type))return [state.active?'得电':'未得电',state.active?'on':'idle'];
 return ['', 'idle'];
}

function controlLabel(c,action,label,state){
 if(action.startsWith('fuse-'))return `${label}${((c.blownPoles||0)&(1<<Number(action.slice(5))))?'更换':'熔断'}`;
 if(action!=='toggle')return label;
 if(c.type==='estop'||defs[c.type].model?.emergencyOwner)return c.state?'复位急停':'按下急停';
 if(powerTypes.has(c.type))return c.state?'关闭电源':'开启电源';
 if(defs[c.type].model?.statusOwner||defs[c.type].model?.status)return c.state?'恢复正常':'模拟失效';
 if(c.type==='switch')return state.closed?'断开':'闭合';
 return label;
}

export function mountSheetDevicePanel(root,canvas,{getContext,getState,getSuppressed,operate,locate,related}){
 const screen=matchMedia('(max-width: 820px)');
 const body=document.createElement('div');
 body.className='sheet-device-body';
 canvas.before(body);
 body.append(canvas);
 body.insertAdjacentHTML('beforeend',`<aside id="cb-sheet-device-panel" class="sheet-device-panel" aria-labelledby="cb-sheet-device-title" hidden>
  <div class="sheet-device-head">
   <div><h2 id="cb-sheet-device-title">本页元件</h2><p data-sheet-device-count role="status"></p></div>
   <button type="button" data-sheet-device-close aria-label="收起本页元件">收起</button>
  </div>
  <div class="sheet-device-filters">
   <input type="search" aria-label="搜索本页元件" placeholder="位号、名称或端子" autocomplete="off">
   <div class="sheet-device-filter" aria-label="筛选本页元件">
    <button type="button" data-sheet-device-filter="all" aria-pressed="true">全部</button>
    <button type="button" data-sheet-device-filter="manual" aria-pressed="false">可操作</button>
   </div>
  </div>
  <ul class="sheet-device-list"></ul>
 </aside>`);
 const panel=root.querySelector('#cb-sheet-device-panel'),input=panel.querySelector('input');
 const list=panel.querySelector('ul'),count=panel.querySelector('[data-sheet-device-count]');
 const toggles=[...root.querySelectorAll('[data-sheet-device-toggle]')];
 const filters=[...panel.querySelectorAll('[data-sheet-device-filter]')];
 let preference=null,scope=null,filter='all',structure='',held=null,renderedRows=[];
 const updateText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
 function release(){
  const active=held;
  held=null;
  if(active&&getContext()?.project===active.project)operate(active.id,'hold',false);
 }
 function listable(c){return c.type!=='junction'||c.sourceGeometry?.localTerminalPoint;}
 function refresh(revealId){
  const context=getContext(),available=!!context;
  const reveal=!!revealId&&context?.devices.some(c=>c.id===revealId&&listable(c));
  if(reveal)preference=true;
  const open=available&&(preference??(context.running&&!screen.matches));
  for(const toggle of toggles){
   toggle.hidden=!available||Boolean(context.sheet)===toggle.hasAttribute('data-single-page');
   toggle.setAttribute('aria-expanded',String(open));
  }
  if(!open||!context.running||scope!==context.scope)release();
  panel.hidden=!open;
  if(!open)return;
  if(scope!==context.scope){
   scope=context.scope;
   input.value='';
   list.scrollTop=0;
  }
  let query=normalize(input.value);
  const suppressed=getSuppressed(context);
  const all=context.devices.filter(listable).map(c=>({
   c,name:c.sourceName&&c.sourceName!==c.type?c.sourceName:defs[c.type].name,actions:controls(c,suppressed),
  })).sort((a,b)=>names.compare(a.c.tag,b.c.tag)||a.c.y-b.c.y||a.c.x-b.c.x);
  const matches=({c,name})=>!query||normalize([c.tag,name,...(c.sourceLayout?.ports||defs[c.type].ports).filter(([id])=>!c.hiddenPorts?.includes(id)).map(([id,,,label])=>label||id)].join(' ')).includes(query);
  if(reveal){
   const target=all.find(({c})=>c.id===revealId);
   if(!target.actions.length)filter='all';
   if(!matches(target)){input.value='';query='';}
  }
  const rows=all.filter(row=>(filter==='all'||row.actions.length)&&matches(row));
  for(const tab of filters){
   const manual=tab.dataset.sheetDeviceFilter==='manual';
   tab.setAttribute('aria-pressed',String(filter===tab.dataset.sheetDeviceFilter));
   updateText(tab,(manual?'可操作 ':'全部 ')+(manual?all.filter(row=>row.actions.length).length:all.length));
  }
  updateText(count,`${context.label} · ${rows.length} / ${all.length} 个`);
  const next=JSON.stringify(rows.map(({c,name,actions})=>[c.id,c.tag,c.type,name,actions,!!context.sheet]));
  if(structure!==next){
   release();
   structure=next;
   list.innerHTML=rows.map(({c,name,actions})=>`<li class="sheet-device-row" data-sheet-device-row="${escape(c.id)}">
    <div class="sheet-device-label"><button type="button" data-sheet-row-action="locate" title="定位到图纸">${escape(c.tag||name)}</button><span data-sheet-row-state></span></div>
    <div class="sheet-device-meta"><span>${escape(name)}</span>${context.sheet&&(coilTypes.includes(c.type)||referenceTypes.includes(c.type)||defs[c.type].model?.linkedBreaker)?'<button type="button" data-sheet-row-action="related">控制来源</button>':''}</div>
    ${actions.length?`<div class="sheet-device-actions">${actions.map(([action,label])=>`<button type="button" data-sheet-row-action="${escape(action)}"${action==='hold'?' data-sheet-hold':''}>${escape(label)}</button>`).join('')}</div>`:''}
   </li>`).join('')||`<li class="sheet-device-empty">${query?'没有匹配元件。':filter==='manual'?'本页没有可直接操作的元件。':'本页没有识别到元件。'}</li>`;
   renderedRows=[...list.querySelectorAll('[data-sheet-device-row]')].map(element=>({
    element,state:element.querySelector('[data-sheet-row-state]'),buttons:[...element.querySelectorAll('.sheet-device-actions button')],
   }));
  }
  rows.forEach(({c,actions},i)=>{
   const row=renderedRows[i],state=getState(c),[label,tone]=context.running?status(c,state,context.result,suppressed):['仿真已停止','idle'];
   const selected=context.selected===c.id;
   row.element.classList.toggle('selected',selected);
   if(selected)row.element.setAttribute('aria-current','true');
   else row.element.removeAttribute('aria-current');
   row.state.dataset.tone=tone;
   row.state.hidden=!label;
   updateText(row.state,label);
   row.buttons.forEach((button,j)=>{
    const [action,label]=actions[j];
    const forced=context.result.forcedCoilIds?.includes(c.id)===true;
    const disabled=action!=='plc-rule'&&!context.running||action==='coil-force'&&forced||action==='coil-auto'&&!forced||action==='plc-on'&&!!c.state||action==='plc-off'&&!c.state||
     fuseTypes.has(c.type)&&(action==='toggle'&&!!c.state||action==='reset'&&!c.state);
    if(button.disabled!==disabled)button.disabled=disabled;
    updateText(button,controlLabel(c,action,label,state));
   });
  });
  if(reveal)requestAnimationFrame(()=>{
   if(panel.hidden||scope!==context.scope)return;
   const row=list.querySelector(`[aria-current="true"][data-sheet-device-row="${CSS.escape(revealId)}"]`);
   if(!row)return;
   const bounds=list.getBoundingClientRect(),item=row.getBoundingClientRect();
   if(item.top<bounds.top||item.bottom>bounds.bottom){
    list.scrollTop+=item.top-bounds.top-(list.clientHeight-item.height)/2;
   }
  });
 }
 const buttonAt=target=>target.closest('[data-sheet-row-action]');
 const idAt=button=>button?.closest('[data-sheet-device-row]')?.dataset.sheetDeviceRow;
 function toggle(open){
  preference=open;
  refresh();
 }
 for(const button of toggles)button.addEventListener('click',()=>toggle(panel.hidden));
 panel.querySelector('[data-sheet-device-close]').onclick=()=>{
  toggle(false);
  toggles.find(button=>!button.hidden)?.focus({preventScroll:true});
 };
 input.addEventListener('input',()=>{list.scrollTop=0;refresh();});
 for(const button of filters)button.onclick=()=>{
  filter=button.dataset.sheetDeviceFilter;
  list.scrollTop=0;
  refresh();
 };
 list.addEventListener('click',event=>{
  const button=buttonAt(event.target),id=idAt(button);
  if(!id)return;
  const action=button.dataset.sheetRowAction;
  if(action==='locate'){
   if(screen.matches)toggle(false);
   locate(id,{reveal:!screen.matches});
  }else if(action==='related')related(id);
  else if(action!=='hold'&&!button.disabled)operate(id,action);
 });
 function startHold(event,pointer){
  const button=buttonAt(event.target),id=idAt(button),context=getContext();
  if(!id||!button.hasAttribute('data-sheet-hold')||button.disabled||!context?.running)return;
  if(!pointer)event.preventDefault();
  if(held)return;
  if(pointer)button.setPointerCapture(event.pointerId);
  held={id,project:context.project,pointerId:pointer?event.pointerId:null};
  operate(id,'hold',true);
 }
 list.addEventListener('pointerdown',event=>{if(event.button===0)startHold(event,true);});
 for(const name of ['pointerup','pointercancel','lostpointercapture'])list.addEventListener(name,event=>{
  if(held?.pointerId===event.pointerId)release();
 });
 list.addEventListener('focusout',event=>{if(held?.pointerId===null&&idAt(buttonAt(event.target))===held.id)release();});
 list.addEventListener('keydown',event=>{if([' ','Enter'].includes(event.key))startHold(event,false);});
 window.addEventListener('keyup',event=>{if(held?.pointerId===null&&[' ','Enter'].includes(event.key))release();});
 window.addEventListener('blur',release);
 screen.addEventListener('change',()=>refresh());
 return {refresh,release,reveal:refresh};
}
