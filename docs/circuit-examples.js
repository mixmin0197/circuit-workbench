// These are newly drawn generic teaching circuits, not extracted customer drawings.
import {defaultComponent,portPosition} from './symbols.js?v=public-generic-symbols-v2';
const project=name=>({schema:'circuit-builder/1',name,components:[],wires:[],notes:[]});
function add(p,id,type,x,y,options={}){const c={...defaultComponent(type,x,y,p.components),id,tag:options.tag||id,...options};p.components.push(c);return c;}
function wire(p,a,ap,b,bp,points=[]){p.wires.push({id:crypto.randomUUID(),from:{component:a,port:ap},to:{component:b,port:bp},points:points.map(([x,y])=>({x,y}))});}
const junction=(p,id,x,y)=>add(p,id,'junction',x-50,y-50,{description:'分支点'});
export function selfLatch(){const p=project('接触器自锁与三相电机');
 add(p,'G1','dc',40,330,{description:'24V控制电源'});junction(p,'J1',400,100);junction(p,'J2',400,820);junction(p,'J3',400,330);junction(p,'J4',400,530);junction(p,'J5',840,100);junction(p,'J6',840,820);
 add(p,'SB0','buttonNC',350,160,{description:'停止'});add(p,'SB1','buttonNO',250,370,{description:'启动'});add(p,'KAUX','contactNO',500,370,{tag:'KM1',ref:'KM1',description:'自锁辅助触点'});add(p,'KM1','contactorCoil',350,630,{description:'接触器线圈'});
 add(p,'KLAMP','contactNO',790,370,{tag:'KM1',ref:'KM1',description:'运行灯辅助触点'});add(p,'HL1','lamp',790,630,{description:'运行指示灯'});
 wire(p,'G1','P','J1','1',[[90,100]]);wire(p,'G1','N','J2','1',[[90,820]]);wire(p,'J1','1','SB0','21');wire(p,'SB0','22','J3','1');wire(p,'J3','1','SB1','13',[[300,330]]);wire(p,'J3','1','KAUX','13',[[550,330]]);wire(p,'SB1','14','J4','1',[[300,530]]);wire(p,'KAUX','14','J4','1',[[550,530]]);wire(p,'J4','1','KM1','A1');wire(p,'KM1','A2','J2','1');wire(p,'J1','1','J5','1');wire(p,'J5','1','KLAMP','13');wire(p,'KLAMP','14','HL1','1');wire(p,'HL1','2','J6','1');wire(p,'J6','1','J2','1');
 add(p,'G2','threephase',1130,110,{description:'三相动力电源'});add(p,'QF1','breaker3',1130,300,{description:'动力断路器'});add(p,'KMAIN','contactor3',1130,480,{tag:'KM1',ref:'KM1',description:'接触器主触点'});add(p,'M1','motor3',1130,690,{description:'三相电动机'});add(p,'PE1','pe',1370,740);
 ['L1','L2','L3'].forEach((t,i)=>wire(p,'G2',t,'QF1',['1','3','5'][i]));[['2','1'],['4','3'],['6','5']].forEach(([a,b])=>wire(p,'QF1',a,'KMAIN',b));[['2','U'],['4','V'],['6','W']].forEach(([a,b])=>wire(p,'KMAIN',a,'M1',b));wire(p,'M1','PE','PE1','PE',[[1180,840],[1420,840]]);
 p.notes=[{x:250,y:60,text:'控制回路 · 启动 / 自锁 / 停止'},{x:1040,y:60,text:'动力回路 · 三相接触器联动'}];return p;
}
export function timerExample(off=false){const p=project(off?'断电延时控制':'通电延时控制');add(p,'G1','dc',40,320);junction(p,'J1',350,100);junction(p,'J2',350,700);junction(p,'J3',800,100);junction(p,'J4',800,700);add(p,'SA1','switch',300,230,{description:'持续供电开关'});add(p,'KT1',off?'timerOFF':'timerON',300,460,{delay:2,description:off?'断电保持2秒':'延时2秒'});add(p,'KTA','contactNO',750,230,{tag:'KT1',ref:'KT1',description:'延时常开触点'});add(p,'HL1','lamp',750,460);
 wire(p,'G1','P','J1','1',[[90,100]]);wire(p,'G1','N','J2','1',[[90,700]]);wire(p,'J1','1','SA1','1');wire(p,'SA1','2','KT1','A1');wire(p,'KT1','A2','J2','1');wire(p,'J1','1','J3','1');wire(p,'J3','1','KTA','13');wire(p,'KTA','14','HL1','1');wire(p,'HL1','2','J4','1');wire(p,'J4','1','J2','1');p.notes=[{x:240,y:55,text:off?'断电延时 · 关断后触点保持2秒':'通电延时 · 持续2秒后触点闭合'}];return p;}
export function interlock(){const p=project('双接触器互锁');add(p,'G1','dc',30,330);junction(p,'J1',360,100);junction(p,'J2',360,870);junction(p,'J3',900,100);junction(p,'J4',900,870);
 for(const [x,n,other] of [[310,'1','2'],[850,'2','1']]){add(p,'SA'+n,'switch',x,210,{description:n==='1'?'方向一指令':'方向二指令'});add(p,'AUX'+n,'contactNC',x,410,{tag:'KM'+other,ref:'KM'+other,description:'对方接触器常闭互锁'});add(p,'KM'+n,'contactorCoil',x,630);}
 wire(p,'G1','P','J1','1',[[80,100]]);wire(p,'G1','N','J2','1',[[80,870]]);wire(p,'J1','1','SA1','1');wire(p,'SA1','2','AUX1','21');wire(p,'AUX1','22','KM1','A1');wire(p,'KM1','A2','J2','1');wire(p,'J1','1','J3','1');wire(p,'J3','1','SA2','1');wire(p,'SA2','2','AUX2','21');wire(p,'AUX2','22','KM2','A1');wire(p,'KM2','A2','J4','1');wire(p,'J4','1','J2','1');p.notes=[{x:210,y:55,text:'电气互锁 · 先动作一方切断另一方线圈'}];return p;
}
export function windSafetyChain(){const p=project('风机安全链（串联常闭）');
 add(p,'G1','dc',20,560,{description:'24V DC 安全链电源'});
 for(const [id,x,y] of [['J1',120,80],['JT1',300,80],['JT2',880,80],['JP1',120,245],['JP2',120,420],['JN1',170,405],['JN2',170,590],['J9',170,1110],['JC1',600,760],['JC2',600,940],['JB2',600,1110]])junction(p,id,x,y);
 add(p,'ES1','estop',250,120,{description:'机舱急停'});
 add(p,'KS1','overspeedRelay',200,270,{description:'发电机过速监测'});
 add(p,'KW1','watchdogRelay',200,440,{description:'PLC看门狗'});
 add(p,'SV1','vibrationSwitch',250,610,{description:'机舱振动开关'});
 add(p,'SQ1','twistCam',265,760,{description:'扭缆极限开关'});
 add(p,'SB1','buttonNO',550,800,{description:'安全链复位'});
 add(p,'KAL','contactNO',680,800,{tag:'KA1',ref:'KA1',description:'安全链自锁触点'});
 add(p,'KA1','coil',550,970,{description:'安全链继电器'});
 add(p,'KAH','contactNO',830,400,{tag:'KA1',ref:'KA1',description:'安全链正常指示触点'});
 add(p,'HL1','lamp',830,600,{description:'安全链正常'});
 wire(p,'G1','P','J1','1',[[70,80]]);wire(p,'G1','N','J9','1',[[70,1110]]);
 wire(p,'J1','1','JT1','1');wire(p,'JT1','1','JT2','1');wire(p,'J1','1','JP1','1');wire(p,'JP1','1','JP2','1');
 wire(p,'JN1','1','JN2','1');wire(p,'JN2','1','J9','1');wire(p,'J9','1','JB2','1');
 wire(p,'JP1','1','KS1','A1',[[220,245]]);wire(p,'KS1','A2','JN1','1',[[220,405]]);
 wire(p,'JP2','1','KW1','A1',[[220,420]]);wire(p,'KW1','A2','JN2','1',[[220,590]]);
 wire(p,'JT1','1','ES1','11');wire(p,'ES1','12','KS1','13');wire(p,'KS1','14','KW1','13');wire(p,'KW1','14','SV1','11');wire(p,'SV1','12','SQ1','11');
 wire(p,'SQ1','12','SQ1','22',[[300,890],[370,890]]);wire(p,'SQ1','21','JC1','1',[[370,730],[600,730]]);
 wire(p,'JC1','1','SB1','13');wire(p,'JC1','1','KAL','13',[[730,760]]);wire(p,'SB1','14','JC2','1');wire(p,'KAL','14','JC2','1',[[730,940]]);
 wire(p,'JC2','1','KA1','A1');wire(p,'KA1','A2','JB2','1');
 wire(p,'JT2','1','KAH','13');wire(p,'KAH','14','HL1','1');wire(p,'HL1','2','JB2','1',[[880,1110]]);
 p.notes=[{x:330,y:40,text:'安全链 · 任一环节断开，KA1失电并保持断开；故障排除后按 SB1 复位'}];return p;}
export function gridMonitor(){const p=project('电网相序与电压监测');
 add(p,'G3','threephase',40,60,{description:'400V 三相电网'});
 add(p,'QF1','breaker3',40,230,{description:'监测回路断路器'});
 add(p,'FU3','fuse',70,370,{description:'L3熔断器（可模拟缺相）'});
 for(const [id,x,y] of [['JN0',180,490],['JN1',630,490],['JL3',120,520],['JA3',380,520],['JB3',600,520],['JL2',90,550],['JA2',350,550],['JB2',570,550],['JL1',60,580],['JA1',320,580],['JB1',540,580]])junction(p,id,x,y);
 add(p,'KF1','phaseRelay',300,640,{description:'相序缺相继电器'});
 add(p,'KV1','voltageRelay',520,640,{description:'电压监测继电器'});
 add(p,'G2','dc',250,900,{description:'24V DC 信号电源'});
 add(p,'HL1','lamp',650,860,{description:'电网正常'});
 wire(p,'G3','L1','QF1','1');wire(p,'G3','L2','QF1','3',[[100,195],[90,195]]);wire(p,'G3','L3','QF1','5',[[140,205],[120,205]]);wire(p,'G3','N','JN0','1');
 wire(p,'QF1','2','JL1','1');wire(p,'QF1','4','JL2','1');wire(p,'QF1','6','FU3','1');wire(p,'FU3','2','JL3','1');
 wire(p,'JL1','1','JA1','1');wire(p,'JA1','1','JB1','1');wire(p,'JL2','1','JA2','1');wire(p,'JA2','1','JB2','1');wire(p,'JL3','1','JA3','1');wire(p,'JA3','1','JB3','1');wire(p,'JN0','1','JN1','1');
 wire(p,'JA1','1','KF1','L1');wire(p,'JA2','1','KF1','L2');wire(p,'JA3','1','KF1','L3');
 wire(p,'JB1','1','KV1','L1');wire(p,'JB2','1','KV1','L2');wire(p,'JB3','1','KV1','L3');wire(p,'JN1','1','KV1','N');
 wire(p,'G2','P','KF1','11',[[300,820],[415,820]]);wire(p,'KF1','14','KV1','11',[[435,800],[675,800]]);wire(p,'KV1','14','HL1','1',[[695,830],[700,830]]);wire(p,'HL1','2','G2','N',[[700,1040],[300,1040]]);
 p.notes=[{x:430,y:40,text:'电网监测 · 熔断FU3模拟缺相；对调KF1任意两根相线模拟相序错；在KV1属性里改电压模拟欠压/过压'}];return p;}
export function precharge(){const p=project('变流器直流母线预充电');
 add(p,'G1','ac',40,80,{description:'网侧电源（逻辑抽象）'});
 for(const [id,x,y] of [['JX',300,40],['JY',450,360],['J1',720,60],['J2',720,240],['JA',800,240],['JB',950,240],['JC',1050,240],['JD',950,400],['JE',800,600],['JF',950,600]])junction(p,id,x,y);
 add(p,'KM2C','contactNO',250,80,{tag:'KM2',ref:'KM2',description:'预充电接触器主触点'});
 add(p,'R1','resistor',250,210,{description:'预充电电阻'});
 add(p,'KM1C','contactNO',400,80,{tag:'KM1',ref:'KM1',description:'主接触器主触点'});
 add(p,'C1','dcLinkCap',430,400,{description:'直流母线电容',delay:3});
 add(p,'G2','dc',600,480,{description:'24V DC 控制电源'});
 add(p,'SA1','switch',670,100,{description:'变流器启动指令'});
 add(p,'KM1N','contactNC',750,280,{tag:'KM1',ref:'KM1',description:'主接触器常闭（切除预充电）'});
 add(p,'KM2','contactorCoil',750,420,{description:'预充电接触器'});
 add(p,'C1S','contactNO',900,280,{tag:'C1',ref:'C1',description:'母线电压到'});
 add(p,'SA2','switch',1000,280,{description:'跳过预充电（错误操作演示）'});
 add(p,'KM1','contactorCoil',900,420,{description:'主接触器'});
 wire(p,'G1','P','JX','1',[[90,40]]);wire(p,'JX','1','KM2C','13');wire(p,'KM2C','14','R1','1');wire(p,'JX','1','KM1C','13',[[450,40]]);
 wire(p,'R1','2','JY','1',[[300,360]]);wire(p,'KM1C','14','JY','1');wire(p,'JY','1','C1','A1');wire(p,'C1','A2','G1','N',[[450,540],[90,540]]);
 wire(p,'G2','P','J1','1',[[650,60]]);wire(p,'J1','1','SA1','1');wire(p,'SA1','2','J2','1');wire(p,'J2','1','JA','1');wire(p,'JA','1','JB','1');wire(p,'JB','1','JC','1');
 wire(p,'JA','1','KM1N','21');wire(p,'KM1N','22','KM2','A1');
 wire(p,'JB','1','C1S','13');wire(p,'JC','1','SA2','1');wire(p,'C1S','14','JD','1');wire(p,'SA2','2','JD','1',[[1050,400]]);wire(p,'JD','1','KM1','A1');
 wire(p,'KM2','A2','JE','1');wire(p,'KM1','A2','JF','1');wire(p,'JE','1','JF','1');wire(p,'G2','N','JE','1',[[650,600]]);
 p.notes=[{x:560,y:16,text:'预充电 · 合上SA1：KM2经R1充电 → 3秒后母线电压到 → KM1合闸并切除KM2；先合SA2再合SA1可演示冲击合闸'}];return p;}
export function pitchBackup(){const p=project('变桨后备电源与失电顺桨');
 add(p,'G1','dc',40,60,{description:'电网整流电源（可模拟电网掉电）'});
 add(p,'G2','supercap',40,260,{description:'超级电容组'});
 add(p,'VD1','diode',200,10,{rotation:270,description:'电网支路隔离二极管'});
 add(p,'VD2','diode',200,190,{rotation:270,description:'后备支路隔离二极管'});
 for(const [id,x,y] of [['JB1',400,60],['JB2',400,240],['JB3',500,60],['JN',60,440],['JN2',500,440],['JN3',730,440]])junction(p,id,x,y);
 add(p,'U1','pitchDrive',480,200,{description:'1号桨变桨驱动器'});
 add(p,'HL1','lamp',680,240,{description:'可执行顺桨'});
 wire(p,'G1','P','VD1','A');wire(p,'G2','P','VD2','A',[[60,240]]);wire(p,'VD1','K','JB1','1');wire(p,'VD2','K','JB2','1');wire(p,'JB2','1','JB1','1');
 wire(p,'JB1','1','JB3','1');wire(p,'JB3','1','U1','P');wire(p,'JB3','1','U1','13',[[600,60]]);wire(p,'U1','14','HL1','1',[[630,170],[730,170]]);
 wire(p,'G1','N','JN','1',[[90,190],[20,190],[20,440]]);wire(p,'G2','N','JN','1');wire(p,'JN','1','JN2','1');wire(p,'JN2','1','U1','M');wire(p,'JN2','1','JN3','1');wire(p,'HL1','2','JN3','1');
 p.notes=[{x:420,y:16,text:'失电顺桨 · 关掉G1模拟电网掉电，超级电容经VD2继续供电；再把G2切到电量耗尽，驱动器失去就绪'}];return p;}
export const examples=[{id:'self',name:'自锁与电机',make:selfLatch},{id:'interlock',name:'双接触器互锁',make:interlock},{id:'ton',name:'通电延时',make:()=>timerExample(false)},{id:'tof',name:'断电延时',make:()=>timerExample(true)},{id:'windSafety',name:'风机安全链',make:windSafetyChain},{id:'gridMonitor',name:'电网相序与电压监测',make:gridMonitor},{id:'precharge',name:'变流器预充电',make:precharge},{id:'pitchBackup',name:'变桨后备电源',make:pitchBackup}];
