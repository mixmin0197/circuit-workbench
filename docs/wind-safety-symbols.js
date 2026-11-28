// Wind-turbine safety-chain devices: generic teaching models, no manufacturer data.
// Logic level only: contacts open/close from a manual state, a threshold or module supply.
const G='风机安全链';
const P=(id,x,y,label=id)=>[id,x,y,label];
export const windCatalog=[
 {type:'overspeedRelay',name:'过速继电器（转速监测）',group:G,prefix:'KS',width:160,height:120,
  ports:[P('A1',20,0,'A1 +24V'),P('A2',20,120,'A2 0V'),P('S1',60,0,'S1 转速'),P('S2',60,120,'S2'),P('13',100,0),P('14',100,120),P('21',140,0),P('22',140,120)],
  model:{wind:true,threshold:'below',unit:'rpm',valueLabel:'当前转速',setpointLabel:'过速定值',poweredSwitch:true,inputPorts:['A1','A2'],pairs:[['13','14']],nc:[['21','22']]},
  defaults:{value:1500,setpoint:2000,state:true},
  behavior:'A1/A2有24V且转速低于定值：13–14闭合（串入安全链），21–22断开。转速达到定值或模块失电：13–14断开，21–22闭合报警。故障安全设计。S1/S2只保留接线，转速在属性里手动设置；默认数值只是示例，按本机组定值修改。'},
 {type:'watchdogRelay',name:'看门狗继电器（PLC心跳）',group:G,prefix:'KW',width:160,height:120,
  ports:[P('A1',20,0,'A1 +24V'),P('A2',20,120,'A2 0V'),P('HB',60,0,'HB 心跳'),P('13',100,0),P('14',100,120),P('21',140,0),P('22',140,120)],
  model:{wind:true,switch:true,poweredSwitch:true,inputPorts:['A1','A2'],pairs:[['13','14']],nc:[['21','22']]},
  defaults:{state:true},
  behavior:'有电且心跳正常：13–14闭合（串入安全链），21–22断开。「切换状态」模拟心跳中断，或模块失电：13–14断开，21–22闭合。HB只保留接线，不模拟脉冲周期和超时时间。'},
 {type:'twistCam',name:'扭缆开关（左/右极限）',group:G,prefix:'SQ',width:140,height:100,
  ports:[P('11',35,0,'11 左'),P('12',35,100,'12'),P('21',105,0,'21 右'),P('22',105,100,'22')],
  model:{wind:true,twistCam:true,switch:true},
  defaults:{position:0},
  behavior:'凸轮计数式扭缆开关的两组常闭：正常时都闭合；左扭到极限11–12断开，右扭到极限21–22断开，两侧不会同时动作。不模拟圈数计数和告警级（只模拟极限级）。'},
 {type:'vibrationSwitch',name:'振动开关（摆锤式，常闭）',group:G,prefix:'SV',width:100,height:100,
  ports:[P('11',50,0),P('12',50,100)],
  model:{wind:true,switch:true,invert:true,pairs:[['11','12']]},
  behavior:'正常时11–12闭合串入安全链；「切换状态」模拟机舱振动超限，触点断开并保持，需再次操作（相当于现场手动复位摆锤）。不计算振动幅值。'},
 {type:'anemometerSwitch',name:'风速仪（超限开关量）',group:G,prefix:'BW',width:140,height:100,
  ports:[P('P',20,0,'+24V'),P('M',20,100,'0V'),P('Q',110,100,'超限输出')],
  model:{wind:true,threshold:'above',unit:'m/s',valueLabel:'当前风速',setpointLabel:'切出风速',poweredSwitch:true,inputPorts:['P','M'],pairs:[['P','Q']]},
  defaults:{value:8,setpoint:25,state:true},
  behavior:'有电且风速达到设定值时，+24V输出到Q，可接PLC输入。实际风速仪多为4–20mA或脉冲信号，这里只抽象成「超限=1」。不模拟风向和平均时间。'},
 {type:'smokeDetector',name:'烟雾探测器（转换触点）',group:G,prefix:'BS',width:140,height:100,
  ports:[P('P',20,0,'+'),P('M',20,100,'−'),P('C',80,0,'C'),P('NC',65,100,'NC'),P('NO',115,100,'NO')],
  model:{wind:true,switch:true,invert:true,poweredSwitch:true,inputPorts:['P','M'],pairs:[['C','NC']],nc:[['C','NO']]},
  behavior:'有电且无烟：C–NC接通。「切换状态」模拟烟雾报警，或探测器失电：C–NO接通。不模拟报警复位延时。'},
 {type:'arcProtection',name:'电弧保护单元（弧光检测）',group:G,prefix:'KA',width:160,height:120,
  ports:[P('P',20,0,'+24V'),P('M',20,120,'0V'),P('SEN',60,0,'弧光探头'),P('13',110,0,'13 跳闸'),P('14',110,120,'14')],
  model:{wind:true,switch:true,poweredSwitch:true,inputPorts:['P','M'],pairs:[['13','14']]},
  behavior:'「切换状态」模拟检测到弧光，有电时13–14闭合输出跳闸命令，常接断路器分励脱扣线圈。单元失电时不输出跳闸。不模拟电流判据和动作时间。'},
 {type:'phaseRelay',name:'相序缺相继电器',group:'风机监测继电器',prefix:'KF',width:140,height:120,
  ports:[P('L1',20,0),P('L2',50,0),P('L3',80,0),P('12',95,120),P('11',115,120),P('14',135,120)],
  model:{wind:true,phaseMonitor:['L1','L2','L3'],checkOrder:true,poweredSwitch:true,inputPorts:['L1','L2'],pairs:[['11','14']],nc:[['11','12']]},
  behavior:'L1/L2/L3接到同一三相电源的三个不同相、且为正相序：11–14接通。缺相、两端接同一相或相序反：11–12接通。由导线自动判断，不需要手动设定。'},
 {type:'voltageRelay',name:'电压监测继电器（欠压/过压）',group:'风机监测继电器',prefix:'KV',width:180,height:120,
  ports:[P('L1',20,0),P('L2',50,0),P('L3',80,0),P('N',110,0),P('12',135,120),P('11',155,120),P('14',175,120)],
  model:{wind:true,phaseMonitor:['L1','L2','L3'],window:true,unit:'%Un',poweredSwitch:true,inputPorts:['L1','L2'],pairs:[['11','14']],nc:[['11','12']]},
  defaults:{value:100,low:85,high:110},
  behavior:'三相齐全且「电网电压」在欠压定值与过压定值之间：11–14接通；缺相、欠压或过压：11–12接通。电压是手动输入的百分数，模型不计算真实电压；不判断相序。默认定值只是示例。'},
 {type:'gridMeter',name:'电网测量模块（接线边界）',group:'风机监测继电器',prefix:'PM',width:220,height:120,
  ports:[P('L1',20,0),P('L2',50,0),P('L3',80,0),P('N',110,0),P('I1',140,0,'I1 TA'),P('I2',165,0,'I2'),P('I3',190,0,'I3'),P('P',20,120,'+24V'),P('M',50,120,'0V'),P('A',150,120,'485A'),P('B',180,120,'485B')],
  model:{wind:true,boundary:true},
  behavior:'接线边界：只保留电压采样、电流互感器输入、24V供电和RS485端子。不计算电压、电流、功率和通信。'},
 {type:'resistor',name:'电阻（预充电 / 通用）',group:'无源件与变流器',prefix:'R',width:100,height:100,
  ports:[P('1',50,0),P('2',50,100)],
  model:{wind:true,resistorPairs:[['1','2']]},
  behavior:'逻辑上两端导通。预充电检查会识别「是否经过电阻」：直流母线电容在未充满前得电，若存在不经任何电阻的通路，判为冲击合闸。不计算阻值和电流。'},
 {type:'capacitor',name:'电容（逻辑上视为开路）',group:'无源件与变流器',prefix:'C',width:100,height:100,
  ports:[P('1',50,0),P('2',50,100)],
  model:{wind:true,boundary:true},
  behavior:'通用电容符号，逻辑模型中两端不导通（相当于直流稳态）。需要预充电逻辑时请用「直流母线电容」。'},
 {type:'reactor',name:'电抗器（单相）',group:'无源件与变流器',prefix:'L',width:100,height:100,
  ports:[P('1',50,0),P('2',50,100)],
  model:{wind:true,alwaysPairs:[['1','2']]},
  behavior:'逻辑上两端导通。不计算感抗、压降和谐波。'},
 {type:'reactor3',name:'三相电抗器（网侧滤波）',group:'无源件与变流器',prefix:'L',width:100,height:100,
  ports:[P('1',20,0,'1U1'),P('3',50,0,'1V1'),P('5',80,0,'1W1'),P('2',20,100,'1U2'),P('4',50,100,'1V2'),P('6',80,100,'1W2')],
  model:{wind:true,alwaysPairs:[['1','2'],['3','4'],['5','6']]},
  behavior:'三相各自贯通，相序原样传递。不计算感抗、压降和谐波。'},
 {type:'dcLinkCap',name:'直流母线电容（预充电监测）',group:'无源件与变流器',prefix:'C',width:140,height:100,
  ports:[P('A1',20,0,'+DC'),P('A2',20,100,'−DC'),P('13',100,0,'13'),P('14',100,100,'14 电压到')],
  model:{wind:true,coil:true,chargeDelay:true,inrushCheck:true,coilPairs:[['13','14']]},
  defaults:{delay:3},
  behavior:'两端持续得电达到「充电时间」后视为母线电压建立，13–14闭合（可接主接触器回路或PLC输入）；失电立即复位，不模拟放电。未充满时若存在不经电阻的供电通路，报「冲击合闸」并保持到失电。'},
 {type:'dfig',name:'双馈发电机（定子 / 转子滑环）',group:'主回路与变桨',prefix:'G',width:180,height:140,
  ports:[P('U',30,0,'U 定子'),P('V',60,0,'V'),P('W',90,0,'W'),P('K',30,140,'K 转子'),P('L',60,140,'L'),P('M',90,140,'M'),P('PE',150,140,'PE')],
  model:{wind:true,threephaseLoad:true,phasePorts:['U','V','W']},
  behavior:'定子U/V/W接到同一三相电源的三个不同相时显示「定子已并网」。转子K/L/M经滑环接变流器机侧，只保留接线，不模拟转差、励磁和功率。'},
 {type:'acb',name:'框架断路器（ACB，主回路）',group:'主回路与变桨',prefix:'QF',width:160,height:120,
  ports:[P('1',20,0),P('3',50,0),P('5',80,0),P('2',20,120),P('4',50,120),P('6',80,120),P('C1',130,0,'合闸线圈'),P('C2',130,120),P('D1',150,0,'分励'),P('D2',150,120)],
  model:{wind:true,switch:true,pairs:[['1','2'],['3','4'],['5','6']]},
  defaults:{state:true},
  behavior:'三极主触头同步分合，「切换状态」手动合闸/分闸。合闸线圈C1/C2和分励脱扣D1/D2只保留接线，不自动动作；需要联动跳闸时用「断路器分励脱扣线圈」器件。不计算保护曲线。'},
 {type:'currentTA',name:'电流互感器（TA）',group:'主回路与变桨',prefix:'TA',width:120,height:100,
  ports:[P('P1',30,0,'P1'),P('P2',30,100,'P2'),P('S1',100,30,'S1'),P('S2',100,70,'S2')],
  model:{wind:true,alwaysPairs:[['P1','P2']]},
  behavior:'一次侧P1–P2是穿心导体，永久导通；二次侧S1/S2只保留接线，不计算电流比。现场注意：运行中二次侧严禁开路。'},
 {type:'voltageTV',name:'电压互感器（TV）',group:'主回路与变桨',prefix:'TV',width:120,height:100,
  ports:[P('A',30,0,'A'),P('X',30,100,'X'),P('a',100,30,'a'),P('x',100,70,'x')],
  model:{wind:true,supply:['A','X','a','x','ac']},
  behavior:'一次侧A–X得电后，二次侧a–x作为独立理想交流电源输出，可带电压继电器或测量回路。不计算变比。现场注意：运行中二次侧严禁短路。'},
 {type:'powerModule',name:'IGBT功率模块（接线边界）',group:'主回路与变桨',prefix:'V',width:140,height:110,
  ports:[P('DCP',20,0,'DC+'),P('DCN',20,110,'DC−'),P('AC',120,55,'AC'),P('G',70,0,'驱动'),P('NTC',70,110,'温度')],
  model:{wind:true,boundary:true},
  behavior:'只保留直流母线、交流输出、门极驱动和温度检测端子。不模拟开关、PWM和损耗。'},
 {type:'chopper',name:'直流斩波单元（低穿卸荷）',group:'主回路与变桨',prefix:'V',width:140,height:110,
  ports:[P('DCP',20,0,'DC+'),P('DCN',20,110,'DC−'),P('R1',120,0,'R1'),P('R2',120,110,'R2'),P('G',70,0,'驱动')],
  model:{wind:true,boundary:true},
  behavior:'接线边界：直流母线与卸荷电阻端子。真实机组在低电压穿越时导通，把多余能量泄放到电阻上；逻辑模型不模拟导通条件。'},
 {type:'boxTransformer',name:'箱变（升压变压器）',group:'主回路与变桨',prefix:'T',width:160,height:130,
  ports:[P('A',30,0,'A 高压'),P('B',70,0,'B'),P('C',110,0,'C'),P('a',30,130,'a 低压'),P('b',70,130,'b'),P('c',110,130,'c'),P('n',145,130,'n')],
  model:{wind:true,alwaysPairs:[['A','a'],['B','b'],['C','c']]},
  behavior:'逻辑上高低压侧相线一一对应、相序原样传递，用来把集电线路电源接到机组侧。不计算变比、联结组别相移和损耗。'},
 {type:'supercap',name:'超级电容组（变桨后备电源）',group:'主回路与变桨',prefix:'G',width:140,height:100,
  ports:[P('P',20,0,'+'),P('N',20,100,'−'),P('CH1',100,0,'充电+'),P('CH2',100,100,'充电−')],
  model:{wind:true,storage:true,switch:true},
  defaults:{state:true},
  behavior:'「电量充足」时在+/−端提供独立直流电源，不依赖电网，用于失电紧急顺桨。「切换状态」模拟电量耗尽。充电端只保留接线，不模拟充放电过程；与电网电源并联时请经二极管隔离。'},
 {type:'pitchDrive',name:'变桨驱动器（就绪反馈）',group:'主回路与变桨',prefix:'U',width:160,height:120,
  ports:[P('P',20,0,'DC+'),P('M',20,120,'DC−'),P('EN',60,0,'使能'),P('U',100,120,'U'),P('V',120,120,'V'),P('W',140,120,'W'),P('13',120,0,'13'),P('14',150,0,'14 就绪')],
  model:{wind:true,poweredSwitch:true,inputPorts:['P','M'],pairs:[['13','14']]},
  behavior:'DC+/DC−有直流供电时13–14闭合（驱动就绪，可执行顺桨）。使能和电机输出只保留接线，不模拟转速、位置和顺桨过程。'}
];
const line=(d,cls='')=>`<path d="${d}"${cls?` class="${cls}"`:''}/>`;
// Vertical contact between y0 and y1 at x: NO drawn open to the left, NC with a bar.
function contact(x,y0,y1,closed,nc=false){const a=y0+(y1-y0)*.38,b=y0+(y1-y0)*.62;return line(`M${x} ${y0}V${a} M${x} ${b}V${y1} M${x} ${b}L${closed?x:x-12} ${a}`)+(nc?line(`M${x-6} ${a}H${x+6}`):'');}
const lowerThan=c=>Number(c.value)<Number(c.setpoint),atLeast=c=>Number(c.value)>=Number(c.setpoint);
export function windArt(c,s,d){
 const h=d.height,w=d.width,on=!!s.powered;
 if(c.type==='overspeedRelay'||c.type==='watchdogRelay'){
  const ok=on&&(c.type==='overspeedRelay'?lowerThan(c):!!c.state);
  return `<rect x="6" y="24" width="68" height="72"/>`+line('M20 0V24 M20 96V120')+(c.type==='overspeedRelay'?line('M60 0V24 M60 96V120'):line('M60 0V24'))
   +`<text class="inner" x="40" y="62">${c.type==='overspeedRelay'?'n&gt;':'WD'}</text>`
   +contact(100,0,h,ok)+contact(140,0,h,!ok,true)+line(`M74 60H${ok?100:94}`,'mechanical')
   +`<text class="mini" x="40" y="88">${ok?'正常':'动作'}</text>`;
 }
 if(c.type==='twistCam'){const p=c.position??0;return contact(35,0,h,p!==-1,true)+contact(105,0,h,p!==1,true)+line('M10 50H118','mechanical')+'<circle cx="70" cy="50" r="9"/>';}
 if(c.type==='vibrationSwitch')return contact(50,0,h,!c.state,true)+line('M20 50H44','mechanical')+line('M20 30V58')+'<circle cx="20" cy="64" r="6"/>';
 if(c.type==='anemometerSwitch'){const hot=on&&atLeast(c);return line('M20 0V25 M20 75V100 M110 75V100 M110 25V40')+`<rect x="6" y="25" width="128" height="50"/>`
   +'<path d="M40 50V34 M30 34H50"/><circle cx="30" cy="38" r="4"/><circle cx="50" cy="38" r="4"/>'+`<text class="mini" x="80" y="56">v≥</text>`+line(`M110 40L${hot?110:100} ${hot?75:60}`);}
 if(c.type==='smokeDetector'){const ok=on&&!c.state;return line('M20 0V25 M20 75V100 M80 0V30 M65 75V100 M115 75V100')+`<rect x="6" y="25" width="40" height="50"/><text class="mini" x="26" y="55">S</text>`
   +line(`M80 30L${ok?65:115} 75`)+line('M58 75H72 M108 75H122');}
 if(c.type==='arcProtection'){const trip=on&&!!c.state;return line('M20 0V24 M20 96V120 M60 0V24')+`<rect x="6" y="24" width="68" height="72"/><text class="inner" x="40" y="62">弧光</text>`
   +contact(110,0,h,trip)+line(`M74 60H${trip?110:104}`,'mechanical');}
 if(c.type==='phaseRelay'||c.type==='voltageRelay'){const ok=on,legs=c.type==='phaseRelay'?[20,50,80]:[20,50,80,110],cx=c.type==='phaseRelay'?115:155,bw=c.type==='phaseRelay'?92:122;
   return legs.map(x=>line(`M${x} 0V24`)).join('')+`<rect x="6" y="24" width="${bw}" height="56"/><text class="inner" x="${bw/2+6}" y="50">${c.type==='phaseRelay'?'L1→L3':'U&lt; U&gt;'}</text><text class="mini" x="${bw/2+6}" y="70">${ok?'正常':'故障'}</text>`
    +line(`M${cx-20} 120V72 M${cx+20} 120V72 M${cx} 120V96 M${cx} 96L${ok?cx+20:cx-20} 74`)+line(`M${bw+6} 52H${cx}V${ok?84:86}`,'mechanical');}
 if(c.type==='gridMeter')return [20,50,80,110,140,165,190].map(x=>line(`M${x} 0V24`)).join('')+[20,50,150,180].map(x=>line(`M${x} 96V120`)).join('')+`<rect x="6" y="24" width="208" height="72"/><text class="inner" x="110" y="58">V · A · P</text><text class="mini" x="110" y="80">测量边界</text>`;
 if(c.type==='resistor')return line('M50 0V25 M50 75V100')+'<rect x="40" y="25" width="20" height="50"/>';
 if(c.type==='capacitor')return line('M50 0V45 M50 55V100 M30 45H70 M30 55H70');
 if(c.type==='reactor')return line('M50 0V20 M50 80V100 M50 20C68 20 68 35 50 35C68 35 68 50 50 50C68 50 68 65 50 65C68 65 68 80 50 80');
 if(c.type==='reactor3')return [20,50,80].map(x=>line(`M${x} 0V20 M${x} 80V100 M${x} 20C${x+12} 20 ${x+12} 35 ${x} 35C${x+12} 35 ${x+12} 50 ${x} 50C${x+12} 50 ${x+12} 65 ${x} 65C${x+12} 65 ${x+12} 80 ${x} 80`)).join('');
 if(c.type==='dcLinkCap'){const charged=!!s.closed,st=s.inrush?'冲击合闸!':charged?'已充满':s.active?'充电中':'未充电';
   return line('M20 0V44 M20 56V100 M4 44H36 M4 56H36')+'<text class="mini" x="44" y="40">+</text>'+contact(100,0,h,charged)+line(`M36 50H${charged?100:94}`,'mechanical')+`<text class="mini" x="60" y="${h+14}"${s.inrush?' style="fill:#c00"':''}>${st}</text>`;}
 if(c.type==='dfig'){return line('M30 0V30 M60 0V22 M90 0V30 M30 140V110 M60 140V118 M90 140V110 M150 140V100H118')+'<circle cx="60" cy="70" r="46"/><circle cx="60" cy="70" r="30"/><text class="inner" x="60" y="68">G</text><text class="mini" x="60" y="84">3~ DFIG</text>'+`<text class="mini" x="140" y="40"${s.active?' style="fill:#080"':''}>${s.active?'定子已并网':'定子未并网'}</text>`;}
 if(c.type==='acb'){const on=!!c.state;return [20,50,80].map(x=>contact(x,0,h,on)).join('')+line('M8 60H96','mechanical')+'<rect x="8" y="80" width="90" height="14"/><text class="mini" x="53" y="91">ACB</text>'+line('M130 0V40 M130 80V120 M150 0V40 M150 80V120')+'<rect x="122" y="40" width="16" height="40"/><rect x="142" y="40" width="16" height="40"/>'+`<text class="mini" x="53" y="${h+14}">${on?'合闸':'分闸'}</text>`;}
 if(c.type==='currentTA')return line('M30 0V100 M60 30H100 M60 70H100')+'<circle cx="30" cy="50" r="18"/><circle cx="60" cy="50" r="12"/>';
 if(c.type==='voltageTV')return line('M30 0V30 M30 70V100 M60 30H100 M60 70H100 M100 30V70')+'<circle cx="38" cy="50" r="16"/><circle cx="58" cy="50" r="16"/>'+`<text class="mini" x="48" y="95">${s.active?'有电':''}</text>`;
 if(c.type==='powerModule'||c.type==='chopper'){const ch=c.type==='chopper';return line('M20 0V20 M20 90V110 M70 0V20 M70 90V110')+(ch?line('M120 0V20 M120 90V110'):line('M110 55H140'))+`<rect x="6" y="20" width="${ch?128:104}" height="70"/><path d="M40 70L40 40 M40 48L58 36 M40 62L58 74 M52 72L58 74L56 68"/><text class="mini" x="${ch?95:80}" y="58">${ch?'斩波':'IGBT'}</text>`;}
 if(c.type==='boxTransformer')return [30,70,110].map(x=>line(`M${x} 0V24 M${x} 106V130`)).join('')+line('M145 130V106')+'<rect x="6" y="24" width="148" height="82"/><circle cx="66" cy="65" r="22"/><circle cx="94" cy="65" r="22"/><text class="mini" x="80" y="102">升压</text>';
 if(c.type==='supercap'){const ok=!!c.state;return line('M20 0V40 M20 60V100 M4 40H36 M4 52H36 M4 60H36 M100 0V30 M100 70V100')+'<rect x="60" y="30" width="70" height="40"/><text class="mini" x="95" y="55">充电</text>'+`<text class="mini" x="20" y="${h+14}"${ok?'':' style="fill:#c00"'}>${ok?'电量充足':'电量耗尽'}</text>`;}
 if(c.type==='pitchDrive'){const ok=on;return line('M20 0V24 M20 96V120 M60 0V24 M100 96V120 M120 96V120 M140 96V120')+'<rect x="6" y="24" width="100" height="72"/><text class="inner" x="56" y="58">变桨</text>'+`<text class="mini" x="56" y="78">${ok?'就绪':'无电'}</text>`+line(`M120 0V30 M150 0V30 M120 30L${ok?150:140} ${ok?30:16}`)+line(`M106 50H${ok?135:130}V28`,'mechanical');}
 return `<rect x="6" y="6" width="${w-12}" height="${h-12}"/>`;
}
export function windStatus(c,result){
 if(c.type==='twistCam'){const p=c.position??0;return p===-1?'左扭缆极限 · 11–12断开':p===1?'右扭缆极限 · 21–22断开':'正常 · 两组常闭闭合';}
 if(c.type==='phaseRelay'||c.type==='voltageRelay'){const r=result?.phaseStates?.[c.id]||'未接入三相';return r+(r==='正常'?' · 11–14接通':' · 11–12接通')+(c.type==='voltageRelay'?` · 电压 ${c.value} %Un（${c.low}–${c.high}）`:'');}
 if(c.type==='dcLinkCap'){const on=result?.energized?.includes(c.id),ch=!!result?.closed?.[c.id];return result?.inrush?.[c.id]?'冲击合闸：未经预充电电阻直接得电':ch?'母线电压已建立 · 13–14闭合':on?'预充电中'+(result?.remaining?.[c.id]>0?' · 剩余 '+result.remaining[c.id].toFixed(1)+' 秒':''):'未得电';}
 return '';
}
