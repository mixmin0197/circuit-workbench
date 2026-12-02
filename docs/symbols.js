import {drawingSymbols,drawingArt} from './drawing-symbols.js?v=public-generic-symbols-v2';
import {extraCatalog,extraArt} from './symbol-extensions.js?v=public-generic-symbols-v2';
// Simplified IEC-style control-circuit symbols. Ports are explicit electrical nodes.
export const catalog=[
 {type:'dc',name:'直流电源',group:'电源与接线',prefix:'G',behavior:'独立直流供电，正负端必须构成闭合回路',ports:[['P',50,0,'+'],['N',50,100,'−']]},
 {type:'ac',name:'单相交流电源',group:'电源与接线',prefix:'G',behavior:'单相理想电源，L / N 成对判断供电',ports:[['P',50,0,'L'],['N',50,100,'N']]},
 {type:'threephase',name:'三相电源',group:'电源与接线',prefix:'G',behavior:'提供三个不同相源及中性点；不计算波形',ports:[['L1',20,100,'L1'],['L2',60,100,'L2'],['L3',100,100,'L3'],['N',140,100,'N']]},
 {type:'terminal',name:'接线端子',group:'电源与接线',prefix:'X',behavior:'上下端子永久连通',ports:[['1',50,0,'1'],['2',50,100,'2']]},
 {type:'junction',name:'分支连接点',group:'电源与接线',prefix:'J',behavior:'四个方向电气相连；导线交叉本身不相连',ports:[['1',50,50,'']]},
 {type:'pe',name:'保护接地端',group:'电源与接线',prefix:'PE',behavior:'保护导体连接标记，不自动接到中性线',ports:[['PE',50,0,'PE']]},
 {type:'proximity4Boundary',name:'双信号接近开关',group:'传感与环境',prefix:'B',behavior:'1（+）和4（−）为供电端，2和3分别为信号1、信号2。保留原图接线，输出电平和脉冲逻辑待确认。',ports:[['1',28,0,'1 +'],['4',72,0,'4 −'],['2',28,100,'2 信号1'],['3',72,100,'3 信号2']]},
 {type:'transformer',name:'控制变压器',group:'电源与接线',prefix:'T',behavior:'一次侧闭合供电后，二次侧提供独立理想电源；不计算变比和磁通',ports:[['P1',0,20,'P1'],['P2',0,80,'P2'],['S1',100,20,'S1'],['S2',100,80,'S2']]},
 {type:'switch',name:'保持开关',group:'操作与保护',prefix:'S',behavior:'点击切换，断开 / 闭合后保持',ports:[['1',50,0,'1'],['2',50,100,'2']]},
 {type:'buttonNO',name:'启动按钮（常开）',group:'操作与保护',prefix:'SB',behavior:'按住闭合，松开释放；支持鼠标、触摸和空格',ports:[['13',50,0,'13'],['14',50,100,'14']]},
 {type:'buttonNC',name:'停止按钮（常闭）',group:'操作与保护',prefix:'SB',behavior:'按住断开，松开恢复',ports:[['21',50,0,'21'],['22',50,100,'22']]},
 {type:'estop',name:'急停按钮',group:'操作与保护',prefix:'SE',behavior:'按下锁定断开，再次操作复位；回路不会自动跳过启动条件',ports:[['11',50,0,'11'],['12',50,100,'12']]},
 {type:'selector',name:'转换开关',group:'操作与保护',prefix:'SA',behavior:'公共端在两个输出端之间切换',ports:[['C',50,0,'C'],['1',20,100,'1'],['2',80,100,'2']]},
 {type:'breaker',name:'单极断路器',group:'操作与保护',prefix:'QF',behavior:'合闸、分闸、模拟保护脱扣；不计算保护曲线',ports:[['1',50,0,'1'],['2',50,100,'2']]},
 {type:'breaker3',name:'三极断路器',group:'操作与保护',prefix:'QF',behavior:'三个主极同步分合；脱扣时同时断开',ports:[['1',20,0,'1'],['3',50,0,'3'],['5',80,0,'5'],['2',20,100,'2'],['4',50,100,'4'],['6',80,100,'6']]},
 {type:'fuse',name:'熔断器',group:'操作与保护',prefix:'FU',behavior:'正常导通，手动模拟熔断后开路；手动更换恢复',ports:[['1',50,0,'1'],['2',50,100,'2']]},
 {type:'thermal',name:'热继电器',group:'操作与保护',prefix:'FR',behavior:'模拟脱扣后95–96断开，97–98闭合；不根据电流自动脱扣',ports:[['95',20,0,'95'],['96',20,100,'96'],['97',80,0,'97'],['98',80,100,'98']]},
 {type:'coil',name:'继电器线圈',group:'线圈与触点',prefix:'KA',behavior:'A1/A2接到同一电源的供电与回流端才吸合；联动同位号触点',ports:[['A1',50,0,'A1'],['A2',50,100,'A2']]},
 {type:'contactorCoil',name:'接触器线圈',group:'线圈与触点',prefix:'KM',behavior:'得电吸合，关联主触点和辅助触点同步切换',ports:[['A1',50,0,'A1'],['A2',50,100,'A2']]},
 {type:'contactNO',name:'辅助常开触点',group:'线圈与触点',prefix:'KM',behavior:'关联线圈得电闭合，失电断开',ports:[['13',50,0,'13'],['14',50,100,'14']],reference:true},
 {type:'contactNC',name:'辅助常闭触点',group:'线圈与触点',prefix:'KM',behavior:'关联线圈得电断开，失电闭合',ports:[['21',50,0,'21'],['22',50,100,'22']],reference:true},
 {type:'contactor3',name:'三极主触点',group:'线圈与触点',prefix:'KM',behavior:'三个主触点由关联接触器线圈同步控制',ports:[['1',20,0,'1'],['3',50,0,'3'],['5',80,0,'5'],['2',20,100,'2'],['4',50,100,'4'],['6',80,100,'6']],reference:true},
 {type:'changeover',name:'继电器转换触点',group:'线圈与触点',prefix:'KA',behavior:'线圈失电时11–12连通，得电时11–14连通',ports:[['11',50,0,'11'],['12',20,100,'12'],['14',80,100,'14']],reference:true},
 {type:'timerON',name:'通电延时线圈',group:'定时与接口',prefix:'KT',behavior:'线圈持续得电达到设定时间，关联触点动作；失电立即复位',ports:[['A1',50,0,'A1'],['A2',50,100,'A2']]},
 {type:'timerOFF',name:'断电延时线圈',group:'定时与接口',prefix:'KT',behavior:'得电立即动作；失电后保持触点至设定时间再复位',ports:[['A1',50,0,'A1'],['A2',50,100,'A2']]},
 {type:'plcDO',name:'PLC输出边界',group:'定时与接口',prefix:'DO',behavior:'模块供电正常且手动指令为1时，正电源接到Q；不模拟内部程序',ports:[['P',0,20,'L+'],['M',0,80,'M'],['Q',100,50,'Q']]},
 {type:'plcDI',name:'PLC输入边界',group:'定时与接口',prefix:'DI',behavior:'输入I与模块M构成匹配供电时，原始输入为1',ports:[['I',50,0,'I'],['M',50,100,'M']]},
 {type:'lamp',name:'指示灯',group:'负载',prefix:'HL',behavior:'完整供电回路接通时亮起',ports:[['1',50,0,'1'],['2',50,100,'2']]},
 {type:'buzzer',name:'蜂鸣器',group:'负载',prefix:'HA',behavior:'得电显示动作，不自动播放声音',ports:[['1',50,0,'1'],['2',50,100,'2']]},
 {type:'heater',name:'加热器 / 电阻负载',group:'负载',prefix:'EH',behavior:'完整供电回路接通时加热；不计算温度和电流',ports:[['1',50,0,'1'],['2',50,100,'2']]},
 {type:'solenoid',name:'电磁阀线圈',group:'负载',prefix:'YV',behavior:'线圈得电显示阀动作，不模拟流体或阀体位置反馈',ports:[['A1',50,0,'A1'],['A2',50,100,'A2']]},
 {type:'motor',name:'单相 / 直流电机',group:'负载',prefix:'M',behavior:'供电回路接通时显示运行；不计算转速、起动电流',ports:[['1',50,0,'1'],['2',50,100,'2'],['PE',100,50,'PE']]},
 {type:'motor3',name:'三相电机',group:'负载',prefix:'M',behavior:'三个端子接到同组三相源的三个不同相后运行；可显示换相方向',ports:[['U',20,0,'U'],['V',50,0,'V'],['W',80,0,'W'],['PE',50,100,'PE']]},
 {type:'diode',name:'理想二极管',group:'负载',prefix:'VD',behavior:'只允许A至K方向的理想逻辑传导，不计算压降和电流',ports:[['A',50,0,'A'],['K',50,100,'K']]}
,...extraCatalog,...drawingSymbols];
export const defs=Object.fromEntries(catalog.map(d=>[d.type,d]));
export const coilTypes=['coil','contactorCoil','timerON','timerOFF',...catalog.filter(d=>d.model?.relay||d.model?.coil).map(d=>d.type)];
export const referenceTypes=['contactNO','contactNC','contactor3','changeover'];
export const manualTypes=['dc','ac','threephase','switch','buttonNO','buttonNC','estop','selector','breaker','breaker3','fuse','thermal','plcDO',...catalog.filter(d=>d.model?.switch).map(d=>d.type)];
export const momentaryTypes=['buttonNO','buttonNC'];
export const loadTypes=['lamp','buzzer','heater','solenoid','motor','plcDI',...catalog.filter(d=>d.model?.load).map(d=>d.type)];
export function node(c,port){return c.id+':'+port;}
export function portPosition(c,p){const d=defs[c.type],a=(c.sourceLayout?.ports||d.ports).find(x=>x[0]===p);if(!a)return null;const angle=(c.rotation||0)*Math.PI/180,dx=a[1]-50,dy=a[2]-50;return {x:c.x+50+dx*Math.cos(angle)-dy*Math.sin(angle),y:c.y+50+dx*Math.sin(angle)+dy*Math.cos(angle)};}
const line=(d,cls='')=>`<path d="${d}" class="${cls}"/>`;
function contact(x,closed){return line(`M${x} 0V38 M${x} 62V100 M${x} 62L${closed?x:x-14} 38`);}
export function symbolArt(c,state={}){
 if(defs[c.type]?.model?.drawingArt)return drawingArt(c,state,defs[c.type]);
 if(defs[c.type]?.model)return extraArt(c,state,defs[c.type]);
 const type=c.type,closed=state.closed??false,active=!!state.active;
 if(type==='dc'||type==='ac')return line('M50 0V24 M50 76V100')+'<circle cx="50" cy="50" r="26"/>'+ (type==='dc'?line('M44 39H56 M50 33V45 M44 61H56'):line('M34 50Q42 32 50 50T66 50'));
 if(type==='threephase')return '<rect x="4" y="14" width="152" height="48" rx="1"/><text class="inner" x="80" y="44">3~</text>'+[20,60,100,140].map(x=>line(`M${x} 62V100`)).join('');
 if(type==='terminal')return line('M50 0V100')+'<circle cx="50" cy="50" r="9"/>';
 if(type==='junction')return line('M38 50H62 M50 38V62')+'<circle class="solid" cx="50" cy="50" r="4"/>';
 if(type==='pe')return line('M50 0V45 M25 45H75 M33 54H67 M42 63H58');
 if(type==='proximity4Boundary')return line('M28 0V20 M72 0V20 M28 80V100 M72 80V100 M20 32H36 M28 26V38 M64 32H80 M40 63L58 48')+'<rect x="10" y="20" width="80" height="60"/>';
 if(type==='transformer')return line('M0 20H27 M0 80H27 M73 20H100 M73 80H100 M46 15V85 M54 15V85 M27 20C44 20 44 40 27 40C44 40 44 60 27 60C44 60 44 80 27 80 M73 20C56 20 56 40 73 40C56 40 56 60 73 60C56 60 56 80 73 80');
 if(['breaker3','contactor3'].includes(type))return [20,50,80].map(x=>contact(x,closed)).join('')+line('M10 50H90','mechanical')+(type==='breaker3'?'<rect x="8" y="69" width="84" height="14"/>':'');
 if(type==='thermal')return contact(20,!(state.tripped??c.state))+contact(80,!!(state.tripped??c.state))+line('M5 51H92','mechanical')+'<text class="mini" x="50" y="83">θ</text>';
 if(type==='selector'||type==='changeover'){const right=type==='selector'?!!c.state:active;return line(`M50 0V38 M20 65V100 M80 65V100 M50 38L${right?80:20} 65`)+line('M15 65H25 M75 65H85');}
 if(type==='fuse')return line(`M50 0V30 M50 70V100 ${c.state?'M44 35L48 45 M52 55L56 65':'M50 30V70'}`)+'<rect x="39" y="30" width="22" height="40"/>';
 if(['switch','buttonNO','buttonNC','estop','breaker','contactNO','contactNC'].includes(type)){
 let extra='';if(['buttonNO','buttonNC','estop'].includes(type))extra=line(`M20 50H35 M20 35V65 ${type==='estop'?'M10 35H30 M15 27H25':''}`,'mechanical');
 if(type==='breaker')extra+='<rect x="33" y="73" width="34" height="12"/>';
 if(type==='contactNC'||type==='buttonNC'||type==='estop')extra+=line('M43 38H57');
 return contact(50,closed)+extra;
 }
 if(coilTypes.includes(type)||type==='solenoid')return line('M50 0V33 M50 67V100')+'<rect x="28" y="33" width="44" height="34"/>'+(type==='timerON'?line('M33 59V41H40 M63 41V59H56'):type==='timerOFF'?line('M33 41V59H40 M63 59V41H56'):type==='solenoid'?line('M30 65L70 35'):'');
 if(type==='plcDO')return line('M0 20H18 M0 80H18 M82 50H100')+'<rect x="18" y="5" width="64" height="90"/><text class="inner" x="50" y="54">DO</text>';
 if(type==='plcDI')return line('M50 0V20 M50 80V100')+'<rect x="20" y="20" width="60" height="60"/><text class="inner" x="50" y="54">DI</text>';
 if(type==='diode')return line('M50 0V36 M50 62V100 M34 36L50 62L66 36Z M31 63H69');
 if(type==='heater')return line('M50 0V25 M50 75V100 M50 25V75')+'<rect x="37" y="25" width="26" height="50"/>';
 if(type==='lamp')return line('M50 0V26 M50 74V100 M33 33L67 67 M33 67L67 33')+'<circle cx="50" cy="50" r="25"/>';
 if(type==='buzzer')return line('M50 0V25 M50 75V100 M32 35H59V65H32Z M59 35L73 25V75L59 65 M82 35Q97 50 82 65');
 if(type==='motor'||type==='motor3')return (type==='motor3'?line('M20 0V31 M50 0V22 M80 0V31 M50 83V100'):line('M50 0V20 M50 80V100 M80 50H100'))+'<circle cx="50" cy="52" r="31"/><text class="inner" x="50" y="52">M</text>'+(type==='motor3'?'<text class="mini" x="50" y="70">3~</text>':'');
 return '';
}
export function defaultComponent(type,x=200,y=200,existing=[]){const d=defs[type];const used=new Set(existing.map(c=>c.tag));let n=1;while(used.has(d.prefix+n))n++;const ref=referenceTypes.includes(type)?existing.find(c=>coilTypes.includes(c.type))?.tag||'KM1':'';return {id:crypto.randomUUID(),type,tag:ref||d.prefix+n,ref,description:d.name,x,y,rotation:0,state:['dc','ac','threephase','breaker','breaker3'].includes(type),delay:2,...d.defaults};}
