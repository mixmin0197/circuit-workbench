// Generic device classes derived from local drawing review. No original drawing assets.
const ports=(names)=>names.map((n,i)=>[n,i%2?100:0,15+Math.floor(i/2)*24,n]);
const make=(type,name,group,prefix,names,model,behavior,defaults={})=>({type,name,group,prefix,ports:ports(names),height:Math.max(100,Math.ceil(names.length/2)*24+10),model,behavior,defaults});
const E='接口边界：仅展示端子、接线和外部信号，不推断内部程序或协议。';
import {windCatalog,windArt} from './wind-safety-symbols.js?v=generic-release-v1';
const dcSurge={...make('spdDCFeed','两极直流贯通式浪涌保护器','防雷与连接','F',['P','PO','M','MO','PE','14','11','12'],{pairs:[['P','PO'],['M','MO']]},'正极与负极各自贯通，PE独立；11/12/14遥信端保持独立，不模拟未确认的故障切换和浪涌。'),width:180,height:120,ports:[['P',20,0,'+'],['PO',45,0,'(+)'],['M',75,0,'−'],['MO',100,0,'(−)'],['PE',60,120,'PE'],['14',125,0,'14'],['11',145,0,'11'],['12',165,0,'12']]};
export const extraCatalog=[
make('safetyRelayBoundary','安全继电器手动状态边界','定时与接口','U',['A1','A2','T1','IN1','T2','IN2','T3','IN3','T4','INFS','13','14','23','24','33','34','41','42'],{switch:true,poweredSwitch:true,inputPorts:['A1','A2'],pairs:[['13','14'],['23','24'],['33','34']],nc:[['41','42']]},'手动模拟模块许可状态；必须有A1/A2直流供电才接通13/14、23/24、33/34。41/42为相反状态。T/IN输入独立保留，不推断安全双通道诊断、复位与内部认证逻辑。'),
{...make('estop2NC','双常闭急停按钮','操作与保护','S',['1A','2A','1B','2B'],{emergencyOwner:true,switch:true,invert:true,pairs:[['1A','2A'],['1B','2B']]},'按下锁定时两组常闭同时断开，再次操作手动复位；两个触点通道保持电气隔离。'),ports:[['1A',35,0,'1·触点1'],['2A',35,100,'2·触点1'],['1B',75,0,'1·触点2'],['2B',75,100,'2·触点2']]},
make('estopAuxNO','急停3/4反馈触点','操作与保护','S',['3','4'],{linkedEmergency:true,switch:true,pairs:[['3','4']]},'关联同位号急停主按钮：按下时3–4闭合，复位时断开；主按钮尚未关联时可手动模拟反馈。'),
make('canChannel9','CAN九针通道','通信接口','A',Array.from({length:9},(_,i)=>String(i+1)),{},'保留九个独立针脚及原图排列；不推断内部连接、CAN协议或通信正常状态。'),
make('busTerminator','总线终端电阻','通信接口','R',['1','2'],{termination:true},'保留阻值与两端物理接线；不作为零欧姆短接，不计算总线阻抗或信号波形。'),
make('canSurge4','四路CAN信号防雷器','防雷与连接','F',['IN1','OUT1','IN2','OUT2','G1IN','G1OUT','G2IN','G2OUT','PE'],{pairs:[['IN1','OUT1'],['IN2','OUT2'],['G1IN','G1OUT'],['G2IN','G2OUT'],['G2IN','PE']]},'四路分别贯通，末路按原图实心点接导轨；其他保护支路常态隔离，不模拟浪涌、阻抗或CAN协议。'),
make('opticalEndpoint2','光纤设备双端口','通信接口','A',['1','2'],{medium:'optical'},'两条独立光纤端口，仅表示物理接线；不导电，不推断内部转发或协议。'),
make('opticalCoupler2','双芯光纤耦合器','通信接口','U',['T1','B1','T2','B2'],{medium:'optical',opticalPairs:[['T1','B1'],['T2','B2']]},'两芯各自上下侧光学贯通，芯间独立；光纤不参与电气供电通断。'),
{...make('psuACDC5','单相AC/DC开关电源（2+/3−）','电源转换','G',['L','N','PE','P','P2','M','M2','M3','11','12','14'],{supply:['L','N','P','M','dc'],supplyFeedback:true,pairs:[['P','P2'],['M','M2'],['M','M3']]},'L/N输入有完整供电回路时产生隔离理想直流输出；两路+同极贯通，三路−同极贯通，PE保持独立，仅按外部接线接地。反馈供电时11–14、失电时11–12。不计算实际输出电流、功率和稳压。'),width:160,height:170,ports:[['L',25,0,'L'],['N',65,0,'N'],['PE',105,0,'PE'],['P',160,30,'+'],['P2',160,55,'+'],['M',160,80,'−'],['M2',160,105,'−'],['M3',160,130,'−'],['11',40,170,'11'],['12',120,170,'12'],['14',80,170,'14']]},
{...make('lnHeaterFan','L/N风扇加热器（带PE）','负载','E',['L','N','PE'],{loadPorts:['L','N']},'风扇与电阻共用L/N供电，得电时加热及送风；PE只接外壳。保留图纸型号，不计算热量、电流。'),width:140,height:130,ports:[['L',80,0,'L'],['N',80,130,'N'],['PE',20,130,'PE']]},
{...make('hygrostat3','湿度转换控制器（L/2/3）','传感与环境','S',['L','2','3'],{threshold:'above',unit:'%RH',thresholdChangeover:['L','3','2']},'湿度达到设定值：L–2接通，用于加热除湿；低于设定值：L–3接通，两路互斥。不模拟回差。',{value:45,setpoint:60}),ports:[['L',65,0,'L'],['2',65,100,'2'],['3',105,100,'3']]},
{...make('spdACThree','三相＋N浪涌保护器（3＋1）','防雷与连接','F',['L1','L2','L3','N','PE1','PE2','11','12','14'],{statusOwner:true,statusChangeover:true,switch:true,alwaysPairs:[['PE1','PE2']]},'三相＋N保护支路不作稳态导线，N与PE保持隔离；两个PE点按原图地母线贯通。初始11–12，手动模拟失效切到11–14，不计算浪涌。'),width:210,height:160,ports:[['L1',35,0,'L1'],['L2',80,0,'L2'],['L3',125,0,'L3'],['N',175,0,'N'],['PE1',175,160,'PE'],['PE2',125,160,'PE·内引出'],['11',25,160,'11'],['12',10,160,'12'],['14',40,160,'14']]},
{...make('spdACSingle','单相交流浪涌保护器（L/N/PE）','防雷与连接','F',['L','N','PE1','PE2','11','12','14'],{statusOwner:true,statusChangeover:true,switch:true,alwaysPairs:[['PE1','PE2']]},'L、N与保护地不作普通导线接通；两个PE为同一保护地母线。按本图初始11–12，点击模拟失效切到11–14，不计算浪涌。'),width:160,height:160,ports:[['L',50,0,'L'],['N',120,0,'N'],['PE1',50,160,'PE'],['PE2',120,160,'PE'],['11',0,70,'11'],['12',0,40,'12'],['14',0,100,'14']]},
{...make('spdAuxChangeover','防雷器状态反馈触点（11/12/14）','防雷与连接','F',['11','12','14'],{linkedStatus:true,statusChangeover:true},'关联同位号防雷器：图示初始11–12，手动失效时11–14；供电端与反馈端保持隔离。'),ports:[['11',100,15,'11'],['12',0,65,'12'],['14',0,15,'14']]},
{...make('powerInterface5','三相五线设备接口','设备接口','U',['L1','L2','L3','N','PE'],{},'保留L1、L2、L3、N、PE五个独立端口；设备内部开关、负载和端口间连接以原图为准。'),width:180,ports:[['L1',20,0,'L1'],['L2',55,0,'L2'],['L3',90,0,'L3'],['N',125,0,'N'],['PE',160,0,'PE']]},
{...make('selectorLR','左—停—右选择开关','操作与保护','S',['3A','4A','4B','3B'],{selectorLR:true,switch:true},'左位只闭合触点1，中位两组断开，右位只闭合触点2；两组之间只按外部导线连接。',{position:0}),width:140,ports:[['3A',35,0,'3·触点1'],['4A',35,100,'4·触点1'],['4B',95,0,'4·触点2'],['3B',95,100,'3·触点2']]},
{...make('overloadMain3','三相热过载继电器主回路','操作与保护','F',['1','2','3','4','5','6'],{thermalOwner:true,switch:true,alwaysPairs:[['1','2'],['3','4'],['5','6']]},'三路热元件各自贯通；脱扣只切换同位号95/96、97/98辅助触点，由外部接触器切断负载。仅手动模拟，不计算过载曲线或自动复位延时。'),ports:Array.from({length:3},(_,i)=>[[String(2*i+1),20+i*30,0,`${2*i+1}L${i+1}`],[String(2*i+2),20+i*30,100,`${2*i+2}T${i+1}`]]).flat()},
{...make('deltaRCSnubber','三相三角形RC吸收器','防雷与连接','RC',['X1','X2','X3'],{snubber:true},'三个串联RC支路组成三角形，保留X1/X2/X3独立接线。通断模型中不形成导通边，不计算阻容和瞬态。'),width:140,height:130,ports:[['X1',20,0,'X1'],['X2',70,0,'X2'],['X3',120,0,'X3']]},
{...make('rcSnubber','RC抑制支路（两端）','防雷与连接','R',['1','2'],{snubber:true},'保留并在线圈旁的接线；不当作短接线，不计算R/C数值和浪涌瞬态。'),ports:[['1',50,0,'端1'],['2',50,100,'端2']]},
{...make('microswitch','微动开关（图示断开）','传感与环境','S',['1','2'],{pairs:[['1','2']],switch:true},'按原图图示断开，可手动闭合/断开；不从端子编号推断制动器机械状态、常闭属性或报警方向。'),ports:[['1',50,0,'1'],['2',50,100,'2']]},
{...make('fieldContactNO','现场反馈常开触点（两线）','传感与环境','S',['1','2'],{pairs:[['1','2']],switch:true},'按原图图示断开；点击模拟反馈闭合/断开，不推断外部系统程序或报警方向。'),ports:[['1',0,50,'接线端1'],['2',100,50,'接线端2']]},
{...make('brushContactNC','现场检测常闭触点（两线）','传感与环境','S',['1','2'],{pairs:[['1','2']],switch:true,invert:true},'按原图初始闭合；点击手动模拟断开/复位，不计算磨损、阈值或传感器内部行为。'),ports:[['1',50,0,'检测端1'],['2',50,100,'检测端2']]},
{...make('motor6','六端子三相电机','负载','M',['1U','1V','1W','2U','2V','2W','PE'],{sixTerminalMotor:true},'保留六个绕组端子和独立PE；只显示各组三相供电、短接或未齐相，不补内部绕组连接，不判定实际转速。'),width:160,height:150,ports:[['1U',30,0,'1U'],['1V',70,0,'1V'],['1W',110,0,'1W'],['2U',30,150,'2U'],['2V',70,150,'2V'],['2W',110,150,'2W'],['PE',160,75,'PE']]},
{...make('standstillHeater','电机停机加热器（两线）','负载','EH',['1','2'],{loadPorts:['1','2']},'两端形成完整供电回路时显示加热；侧边短条不当作PE端，不计算温升和实际电流。'),ports:[['1',50,0,'供电端1'],['2',50,100,'供电端2']]},
{...make('heater3','三相加热器（带PE）','负载','EH',['U','V','W','PE'],{threephaseLoad:true,phasePorts:['U','V','W']},'U/V/W接到三个不同供电相时显示加热；PE独立接外壳，不参与负载供电。不计算温升、电流或内部星形/三角形接法。'),width:140,height:110,ports:[['U',30,0,'U'],['V',70,0,'V'],['W',110,0,'W'],['PE',70,110,'PE']]},
{...make('immersionHeater','L/N浸入式加热器','负载','EH',['L','N'],{loadPorts:['L','N']},'L/N供电回路接通时加热；保留图纸参数，不计算温升与实际电流。'),ports:[['L',30,0,'L'],['N',70,0,'N']]},
{...make('lighting','L/N照明灯（PE独立）','负载','H',['L','N','PE'],{loadPorts:['L','N']},'L/N供电回路接通时亮起，PE独立，不作为供电回流。'),ports:[['L',0,50,'L'],['N',100,50,'N'],['PE',50,100,'PE']]},
{...make('socket2','两极插接件','防雷与连接','X',['L','LO','N','NO'],{pairs:[['L','LO'],['N','NO']],switch:true,invert:true},'L、N各自贯通；点击模拟拔出，两芯同时断开，芯间隔离。'),ports:[['L',25,0,'L·进'],['LO',25,100,'L·出'],['N',75,0,'N·进'],['NO',75,100,'N·出']]},
{...make('maintenancePanel','维护面板（电源与独立接口）','设备接口','X',['L','N','PE','DATA'],{},'保留L/N/PE及独立接口；电源、保护地与通信端不自动短接，不推断外接设备。'),width:160,ports:[['L',20,0,'L'],['N',55,0,'N'],['PE',90,0,'PE'],['DATA',135,0,'接口']]},
...[1,2,3,4].map(n=>({...make('thermalBreaker'+n,n+'极热磁断路器','操作与保护','F',Array.from({length:n*2},(_,i)=>String(i+1)),{breakerOwner:true,switch:true,pairs:Array.from({length:n},(_,i)=>[String(2*i+1),String(2*i+2)])},'主触头同步分合；同位号辅助触点随动，保护脱扣由你手动触发，不计算保护曲线。'),ports:Array.from({length:n},(_,i)=>[[String(2*i+1),n===1?50:20+i*60/(n-1),0,String(2*i+1)],[String(2*i+2),n===1?50:20+i*60/(n-1),100,String(2*i+2)]]).flat()})),

dcSurge,
{...dcSurge,type:'spdDCFeedStatus',name:'两极直流浪涌保护器（带遥信）',model:{alwaysPairs:dcSurge.model.pairs,switch:true,statusOwner:true,statusChangeover:true},behavior:'正负极各自贯通，PE独立。遥信初始11–12闭合，手动模拟失效切到11–14。'},
make('signalInterface1','单端口信号接口','PLC与通信','IN',['1'],{},'仅表示本页外部信号端，不推断内部程序或另一页接线。'),
make('fieldDevice10','十端口现场设备','传感与环境','B',Array.from({length:10},(_,i)=>String(i+1)),{},'十个独立端口，保留原图编号和功能标记；不推断内部供电、测量或触点逻辑。'),
make('switch34','3/4常开触点','操作与保护','S',['3','4'],{pairs:[['3','4']],switch:true},'点击模拟3/4触点通断，不推断外部控制逻辑。'),
{...make('lnMotor','L/N交流电机','负载','M',['L','N','PE'],{loadPorts:['L','N']},'L/N供电回路接通时显示运行，PE独立；不计算转速或实际电流。'),ports:[['L',50,0,'L'],['N',50,100,'N'],['PE',0,75,'PE']]},
make('signalChannel5','五端口复合信号通道','PLC与通信','CH',['1','2','3','4','5'],{},'保留5个独立端口和原图针脚号；未推断模拟量、复合I/O或屏蔽端内部连接。'),
make('fieldCable5','五芯外部接线边界','电源与接线','B',['1','2','3','4','5'],{pairs:[]},'五个独立外部端口；不推断内部触点、短接或安全链逻辑。'),
make('fieldSignal3','三线现场反馈接口','传感与环境','S',['1','2','3'],{},'保留三根独立接口与原图标记；不推断传感器内部控制或输出类型。'),
make('fieldSignal2','现场反馈接口','传感与环境','S',['1','2'],{},'原图反馈装置边界；未画出的内部测量方式或触点不自动导通。'),
make('pageBoundary','跨页接线接口','电源与接线','B',['1'],{pairs:[]},'仅保留本页跨页接口，不自动推断其他页的电气连接。'),
make('pressureOutput2','两线压差高反馈装置','传感与环境','PS',['P','Q'],{pairs:[['P','Q']],switch:true},'按原图24VDC/OUTPUT两端建模；点击模拟压差高输出，只模拟通断。'),
make('breakerAuxNO','断路器辅助常开触点','操作与保护','Q',['13','14'],{pairs:[['13','14']],linkedBreaker:'NO'},'关联同位号断路器，主开关合闸时闭合，不是独立断路器。'),
...[[1,['11','12','14']],[2,['21','22','24']]].map(([n,pins])=>({...make('breakerAuxChangeover'+(n===1?'':'2'),'断路器转换辅助触点（'+pins.join('/')+'）','操作与保护','Q',pins,{linkedBreaker:'CO',changeover:pins},'关联同位号断路器：分闸时公共端接常闭端，合闸时接常开端；三端属于同一组转换触点。'),ports:[[pins[0],100,15,pins[0]],[pins[1],0,65,pins[1]],[pins[2],0,15,pins[2]]]})),
make('breakerAuxNC','断路器辅助常闭触点','操作与保护','Q',['21','22'],{pairs:[['21','22']],linkedBreaker:'NC'},'关联同位号断路器，主开关分闸或脱扣时闭合。'),
...[2,3,4,5,6,7,8,9].map(n=>({...make('terminalStrip'+n,n+'位独立端子排','防雷与连接','X',[],{pairs:Array.from({length:n},(_,i)=>[`${i+1}A`,`${i+1}B`])},'各位端子上下贯通，位与位之间隔离；PE位也不自动连接中性线。'),width:n*40+20,height:100,ports:Array.from({length:n},(_,i)=>[[`${i+1}A`,20+i*40,0,`${i+1}·上`],[`${i+1}B`,20+i*40,100,`${i+1}·下`]]).flat()})),

...[[2,'两极断路器'],[4,'四极断路器 / 漏保']].map(([n,name])=>make('breaker'+n,name,'操作与保护','QF',Array.from({length:n},(_,i)=>[String(i*2+1),String(i*2+2)]).flat(),{pairs:Array.from({length:n},(_,i)=>[String(i*2+1),String(i*2+2)]),switch:true},'所有主极同步分合；手动模拟脱扣，不计算漏电及过流。',{state:true})),
{...make('motorBreaker','电动机保护断路器','操作与保护','QM',[],{pairs:[['1','2'],['3','4'],['5','6'],['13','14']],nc:[['21','22']],switch:true},'同一个物理器件：三极主触头、热/磁保护表示与1NO+1NC辅助触点。主极和13–14随分合动作，21–22反向；手动模拟脱扣，不计算保护曲线。',{state:true}),width:200,height:220,ports:[['1',90,0,'1L1'],['3',125,0,'3L2'],['5',160,0,'5L3'],['2',90,220,'2T1'],['4',125,220,'4T2'],['6',160,220,'6T3'],['13',0,150,'13'],['14',55,150,'14'],['21',0,195,'21'],['22',55,195,'22']]},
make('limitNO','行程 / 压力开关（常开）','传感与环境','SQ',['13','14'],{pairs:[['13','14']],switch:true},'点击模拟机械位置或压力到达，常开触点闭合。'),
make('limitNC','行程 / 压力开关（常闭）','传感与环境','SQ',['21','22'],{nc:[['21','22']],switch:true},'点击模拟到位，常闭触点断开。'),
...[[2,'两组转换继电器'],[4,'四组转换继电器']].map(([n,name])=>make('relay'+n,name,'线圈与触点','KA',['A1','A2',...Array.from({length:n},(_,i)=>[`${i+1}1`,`${i+1}2`,`${i+1}4`]).flat()],{relay:n},'线圈完整得电后，各组公共端由NC切到NO；各组互相隔离。')),
make('psu','交流转直流开关电源','电源转换','PS',['L','N','PE','P','M','P2','M2','11','12','14'],{supply:['L','N','P','M','dc'],pairs:[['P','P2'],['M','M2']]},'L/N供电后产生隔离理想直流；同极输出并联，11/12/14跟随供电状态。'),
make('rectifier','制动整流器','电源转换','VC',['L','N','P','M'],{supply:['L','N','P','M','dc']},'交流输入闭合供电后产生理想直流；不计算整流波形、制动时序。'),
make('ups','直流UPS / 电池接口','设备接口','UPS',['IN+','IN−','OUT+','OUT−','BAT+','BAT−','OK','COM'],{},E+' 电池容量、充放电及掉电切换未建模。'),
make('vfd','变频器','设备接口','U',['L1','U','L2','V','L3','W','PE','DC+','DC−','PB','RUN','COM','FAULT','ETH'],{},E+' 电机输出、直流母线和制动端保持独立；未加载驱动器控制模型。'),
...[["spdAC",'交流防雷器',['L1','L2','L3','N','PE','11','12','14']],["spdDC",'直流防雷器',['P','M','PE','11','12','14']]].map(([type,name,names])=>make(type,name,'防雷与连接','F',names,{status:true,switch:true},'正常不短接电源与PE；点击模拟失效，11由14切到12。不计算浪涌。')),
make('signalSPD','信号 / CAN防雷器','防雷与连接','F',['IN1','OUT1','IN2','OUT2','PE'],{pairs:[['IN1','OUT1'],['IN2','OUT2']]},'两路信号独立贯通，PE不与信号常态短接；不计算浪涌或CAN报文。'),
...[[2,'双层端子'],[3,'三层端子']].map(([n,name])=>make('terminal'+n,name,'防雷与连接','X',Array.from({length:n},(_,i)=>[`${i+1}A`,`${i+1}B`]).flat(),{pairs:Array.from({length:n},(_,i)=>[`${i+1}A`,`${i+1}B`])},'同层A/B连通，各层隔离；需要跨层连接时显式接线。')),
make('jumper','四位短接桥','防雷与连接','XB',['1','2','3','4'],{pairs:[['1','2'],['2','3'],['3','4']]},'四个接点属于同一电气节点。'),
make('fusedTerminal','保险端子','防雷与连接','XF',['1','2'],{nc:[['1','2']],switch:true},'正常贯通；点击模拟熔断，复位后恢复。'),
make('plug','四芯插头 / 插座','防雷与连接','XP',['1A','1B','2A','2B','3A','3B','4A','4B'],{pairs:[['1A','1B'],['2A','2B'],['3A','3B'],['4A','4B']],switch:true,invert:true},'同编号配对连接；点击模拟拔出，各芯断开，芯间隔离。'),
make('shield','电缆屏蔽端','防雷与连接','SH',['SH'],{},'只代表屏蔽层引出节点，不自动接PE或信号芯。'),
...[["thermostatNC",'低温加热温控器（NC）','°C',20,5,'below'],["thermostatNO",'高温散热温控器（NO）','°C',20,35,'above'],["hygrostat",'湿度控制器','%RH',45,65,'above']].map(([type,name,unit,value,setpoint,threshold])=>make(type,name,'传感与环境','ST',['1','2'],{pairs:[['1','2']],threshold,unit},'环境值'+(threshold==='below'?'低于':'达到')+'设定值时闭合；参数中设置环境值和阈值，不模拟热惯性。',{value,setpoint})),
make('proximity','三线PNP接近传感器','传感与环境','B',['P','M','Q'],{sensor:true,switch:true},'P/M供电且目标到位时，P接到Q；点击切换目标状态。'),
make('pt100','三线PT100','传感与环境','BT',['A','B','B2'],{pairs:[['B','B2']]},E+' B/B2为同端引线；A到B的电阻测温需模拟量模型。'),
make('transmitter','三线压力变送器','传感与环境','BP',['P','M','OUT'],{},E+' 模拟输出不作为开关电源。'),
make('encoder12','十二针编码器接口','传感与环境','BE',Array.from({length:12},(_,i)=>String(i+1)),{},'保留十二个独立针脚和原图功能标记；NC保持独立，不模拟编码器内部电路、脉冲或速度。'),
make('encoderInput9','九针增量编码器输入接口','PLC与通信','A',Array.from({length:9},(_,i)=>String(i+1)),{},'保留九个独立接口；不推断PLC内部供电、计数和超速程序。'),
make('cmsEncoder4','CMS编码器监测接口','设备接口','CMS',['B','G1','Z','G2'],{},'B+、GND、Z+、GND四个端口独立；两个GND不凭名称短接，不模拟监测协议。'),
make('encoder','编码器 / 速度传感器','传感与环境','BE',['P','M','A','B','Z','SH'],{},E+' 不生成脉冲或累计位置。'),
make('vibration','振动传感器','传感与环境','BV',['P','M','SIG','SH'],{},E+' 不生成模拟量采样。'),
{...make('brakingThermalNC','制动电阻温控触点（Th1/Th2）','传感与环境','U',['Th1','Th2'],{brakingThermal:true,switch:true,invert:true,pairs:[['Th1','Th2']]},'按原图初始常闭；手动模拟过温时Th1–Th2断开，恢复正常后闭合。与同位号R1/R2回路隔离，不计算温度、阈值或自动热复位。'),ports:[['Th1',50,0,'Th1'],['Th2',50,100,'Th2']]},
{...make('brakingResistor','制动电阻（R1/R2）','负载','U',['R1','R2'],{loadPorts:['R1','R2']},'R1/R2形成完整供电路径时显示负载得电；不将电阻作为导线短接，不计算阻值、功率、制动斩波和温升。'),width:140,ports:[['R1',25,0,'R1'],['R2',115,0,'R2']]},
{...make('brake3','三相电磁制动器','负载','YB',['1','2','3'],{threephaseLoad:true},'三相齐全时显示得电；机械动作仅示意，不计算制动力、电压或电流。'),width:120,ports:[['1',20,0,'1'],['2',50,0,'2'],['3',80,0,'3']]},
{...make('brakeHeater','制动器加热器（带PE）','负载','EH',['1','2','PE'],{load:true},'供电两端形成回路时加热；PE独立，不作为供电回流，不计算温升。'),ports:[['1',50,0,'1'],['2',50,100,'2'],['PE',100,50,'PE']]},
{...make('numberedMotor3','编号端子电机','负载','M',['1','2','3'],{numberedMotor:true},'保留原图编号端子；供电端经人工确认后参与理想通断仿真，不推断电压、相数或内部控制。',{powerPair:''}),ports:[['1',50,0,'1'],['2',0,75,'2'],['3',50,100,'3']]},
make('brake','电磁制动器线圈','负载','YB',['1','2','PE'],{load:true},'线圈得电显示释放动作；不模拟弹簧、摩擦和机械制动力。'),
make('fan','机柜风扇','负载','MF',['1','2','PE'],{load:true},'完整供电回路接通显示运行；不计算风量。'),
make('heaterFan','风扇加热器','负载','EH',['1','2','PE'],{load:true},'得电显示风扇和加热运行；不计算温升。'),
make('snubber','RC吸收器','负载','RC',['1','2'],{},'瞬态抑制器接口；稳态通断模型中不形成导通边，不计算RC瞬态。'),
make('safetyRelay','双通道安全继电器接口','设备接口','KS',['A1','A2','T1','IN1','T2','IN2','RESET','COM','13','14','23','24','33','34','41','42'],{},E+' 安全输入、复位、反馈与输出保持独立，不能替代安全功能验证。'),
...[["plcCPU",'PLC CPU',['P','M','ETH','BUS']],["plcPower",'PLC电源模块',['P','M','BUS+','BUS−']],["plcDigital",'PLC多路数字I/O',['P','M','I0','I1','Q0','Q1','BUS']],["plcAnalog",'PLC模拟量模块',['P','M','AI+','AI−','AO+','AO−','SH','BUS']],["plcCounter",'PLC高速计数模块',['P','M','A','B','Z','BUS']],["canModule",'CAN通信模块',['P','M','H','L','GND','SH','BUS']],["fiberModule",'光纤 / Fastbus模块',['P','M','TX','RX','BUS']],["backplane",'底座 / 背板接口',['BUS1','BUS2']]].map(([type,name,names])=>make(type,name,'PLC与通信','PLC',names,{},E+' 数字开关试验可选已有单路PLC输入/输出边界。')),
...windCatalog
];
export function extraArt(c,s,d){
 const m=d.model,w=100,h=d.height||100;
 if(m.wind)return windArt(c,s,d);
 if(c.type==='estop2NC')return '<path d="M35 0V35H40 M75 0V35H80 M35 65V100 M75 65V100 M35 65L'+(s.closed?'38 33':'27 33')+' M75 65L'+(s.closed?'78 33':'67 33')+'"/><path class="mechanical" d="M10 50H78 M10 35V65"/><path d="M0 35Q10 20 20 35"/>';
 if(c.type==='psuACDC5')return '<rect x="5" y="15" width="140" height="135"/><path d="M145 15L5 150 M25 0V15 M65 0V15 M105 0V15 M145 30H160 M145 55H160 M145 80H160 M145 105H160 M145 130H160 M40 170V120H65V130 M80 150V170 M120 150V170H110 M95 110H125 M95 116H101 M107 116H113 M119 116H125"/><text x="30" y="70">~</text>'+`<path d="M65 130L${s.closed?80:110} 150"/>`;
 if(c.type==='lnHeaterFan')return '<rect x="5" y="20" width="125" height="90"/><circle cx="80" cy="65" r="25"/><text x="80" y="66" text-anchor="middle">M</text><text class="mini" x="80" y="83">~</text><path d="M80 0V40 M80 90V130 M80 30H25V45 M25 85V100H80 M20 110V130"/><rect x="18" y="45" width="14" height="40"/>'+[50,57,64,71,78].map(y=>`<path d="M18 ${y}H32"/>`).join('');
 if(c.type==='hygrostat3')return `<rect x="10" y="20" width="110" height="60"/><text class="mini" x="22" y="48">RH</text><path d="M65 0V30 L${s.closed?65:90} 65 M65 100V65 M105 100V65H90"/>`;
 if(c.type==='spdAuxChangeover')return `<path d="M100 15H70 M0 15H30 M0 65H30V25 M70 15L30 ${s.closed?15:25}"/>`;
 if(c.type==='spdACThree')return '<rect x="5" y="20" width="200" height="120"/>'+[35,80,125].map(x=>`<path d="M${x} 0V50 M${x} 100V120H155"/><rect x="${x-8}" y="50" width="16" height="50"/><path d="M${x-12} 104L${x+12} 46"/>`).join('')+'<path d="M175 0V55 M175 85V160 M125 160V145H175 M155 120V35H175"/><circle cx="175" cy="70" r="15"/>'+`<path d="M25 160V150L${s.closed?40:10} 140 M10 160V140 M40 160V140"/>`;
 if(c.type==='spdACSingle')return '<rect x="25" y="20" width="120" height="120"/><path d="M50 0V35 M120 0V35 M50 130V160 M120 130V160 M50 145H120 M50 65V90 M120 65V90 M30 45H70 M45 35V65 M115 35V65 M100 45H140"/><rect x="42" y="90" width="16" height="28"/><path d="M38 120L62 88"/><circle cx="120" cy="104" r="11"/>'+`<path d="M0 70H15L28 ${s.closed?100:40} M0 40H28 M0 100H28"/>`;
 if(c.type==='powerInterface5')return [20,55,90,125,160].map(x=>`<path d="M${x} 0V35 M${x-10} 45Q${x} 25 ${x+10} 45"/>`).join('');
 if(c.type==='selectorLR')return `<path d="M35 0V30 M95 0V30 M35 100V70L${s.position===-1?'35 30':'20 32'} M95 100V70L${s.position===1?'95 30':'80 32'}"/>`;
 if(c.type==='overloadMain3')return [20,50,80].map(x=>`<path d="M${x} 0V35H${x-9}V65H${x}V100"/>`).join('')+'<rect x="5" y="25" width="90" height="50"/><text class="mini" x="50" y="118">'+(s.tripped?'已脱扣':'已复位')+'</text>';
 if(c.type==='deltaRCSnubber'){const points=[[40,110],[70,40],[100,110]],branch=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.hypot(dx,dy);return `<g transform="translate(${a.join(' ')}) rotate(${Math.atan2(dy,dx)*180/Math.PI})"><path d="M0 0H${n*.2} M${n*.45} 0H${n*.58} M${n*.58} -8V8 M${n*.65} -8V8 M${n*.65} 0H${n}"/><rect x="${n*.2}" y="-4" width="${n*.25}" height="8"/></g>`;};return '<path d="M20 0V110H40 M70 0V40 M120 0V110H100"/>'+points.map((p,i)=>branch(p,points[(i+1)%3])).join('');}
 if(c.type==='rcSnubber')return '<path d="M50 0V20 M50 20V30 M50 50V58 M35 58H65 M35 64H65 M50 64V100"/><rect x="25" y="20" width="50" height="65"/><rect x="43" y="30" width="14" height="20"/>';
 if(c.type==='microswitch')return `<path d="M50 0V30H54 M46 24L54 32 M54 24L46 32 M50 100V70L${s.closed?'50 30':'35 32'}"/>`;
 if(c.type==='fieldContactNO')return `<path d="M0 50H30L${s.closed?70:76} ${s.closed?50:32} M70 38V50H100"/>`;
 if(c.type==='brushContactNC')return `<path d="M50 0V30H65 M50 100V70L${s.closed===false?80:60} 26"/>`;
 if(c.type==='fusedTerminal')return `<rect x="35" y="7" width="30" height="16"/><path d="M0 15H${s.closed===false?47:100}${s.closed===false?' M53 15H100':''}"/>`;
 if(c.type==='motor6')return '<path d="M30 0V45 M70 0V30 M110 0V45 M30 105V150 M70 120V150 M110 105V150 M115 75H160"/><circle cx="70" cy="75" r="45"/><text x="70" y="72" class="inner">M</text><text x="70" y="95" class="mini">3~</text>';
 if(c.type==='standstillHeater')return '<path d="M50 0V20 M50 80V100 M72 28V72"/><rect x="40" y="20" width="20" height="60"/>'+[30,40,50,60,70].map(y=>`<path d="M40 ${y}H60"/>`).join('');
 if(c.type==='heater3')return '<rect x="5" y="25" width="130" height="60"/><path d="M30 0V25 M70 0V25 M110 0V25 M70 85V110 M30 53H45 M95 53H110 M55 73H85 M70 73V79"/><rect x="45" y="43" width="50" height="20"/>'+[53,61,69,77,85].map(x=>`<path d="M${x} 43V63"/>`).join('');
 if(c.type==='immersionHeater')return '<rect x="5" y="20" width="90" height="65"/><path d="M30 0V20 M70 0V20 M18 48H32 M68 48H82 M38 68H62 M50 68V76"/><rect x="32" y="38" width="36" height="20"/>'+[38,44,50,56,62].map(x=>`<path d="M${x} 38V58"/>`).join('');
 if(c.type==='lighting')return '<circle cx="50" cy="50" r="25"/><path d="M0 50H25 M75 50H100 M33 33L67 67 M33 67L67 33 M50 75V100"/>';
 if(c.type==='socket2')return [25,75].map(x=>`<path d="M${x} 0V35 M${x} 65V100 M${x-10} 45Q${x} 25 ${x+10} 45 M${x} ${s.closed?45:55}V65"/>`).join('');
 if(c.type==='maintenancePanel')return '<rect x="5" y="20" width="150" height="70"/><rect x="105" y="45" width="40" height="30"/><path d="M20 0V55 M55 0V55 M90 0V55 M135 0V45"/>';
 if(['safetyRelayBoundary','signalChannel5','fieldSignal2','fieldSignal3','fieldCable5'].includes(c.type))return '<rect x="8" y="3" width="84" height="90"/>';
 if(c.type==='pageBoundary')return '<path d="M0 50H100 M80 35L100 50L80 65"/>';
 if(c.type==='pressureOutput2')return '<rect x="12" y="5" width="76" height="80"/><text x="50" y="40" text-anchor="middle">ΔP</text><path d="M0 15H12 M88 15H100"/>';
 if(c.type.startsWith('breakerAuxChangeover'))return `<path d="M100 15H70 M0 15H30 M0 65H30V25 M70 15L30 ${s.closed?15:25}"/>`;
 if(c.type==='breakerAuxNO'||c.type==='breakerAuxNC')return `<path d="M0 15H35 M65 15H100 M35 15L65 ${s.closed?15:0}"/>`;
 if(/^thermalBreaker[1234]$/.test(c.type)){const n=Number(c.type.at(-1));return Array.from({length:n},(_,i)=>{const x=n===1?50:20+i*60/(n-1);return `<path d="M${x} 0V22 M${x} 48L${s.closed?x:x-8} 24 M${x} 48V62 M${x} 84V100"/><rect x="${x-9}" y="62" width="18" height="22"/>`;}).join('');}
 if(['spdDCFeed','spdDCFeedStatus'].includes(c.type))return '<rect x="8" y="18" width="164" height="88"/><path d="M20 0V36H45V0 M75 0V36H100V0 M20 36V62 M75 36V62 M20 84V96H75V84 M60 96V120 M125 0V28 M145 0V28 M165 0V28"/><rect x="14" y="62" width="12" height="22"/><rect x="69" y="62" width="12" height="22"/><path d="M10 86L30 60 M65 86L85 60"/>';
 if(c.type==='lnMotor')return '<circle cx="50" cy="50" r="25"/><text x="50" y="48" text-anchor="middle">M</text><text x="50" y="66" text-anchor="middle">~</text><path d="M50 0V25 M50 75V100 M0 75L28 62"/>';
 if(c.type==='numberedMotor3')return '<circle cx="50" cy="50" r="25"/><text x="50" y="55" text-anchor="middle">M</text><path d="M50 0V25 M0 75L28 62 M50 75V100"/>';
 if(c.type==='brakingThermalNC')return `<path d="M50 0V32H62 M50 100V70L${s.closed===false?75:58} 28"/><text class="mini" x="20" y="53">θ</text>`;
 if(c.type==='brakingResistor')return '<rect x="5" y="20" width="130" height="65"/><path d="M25 0V50H50 M90 50H115V0"/><rect x="50" y="42" width="40" height="16"/>';
 if(c.type==='brakeHeater')return '<path d="M50 0V25 M50 75V100 M75 35V65 M75 50H100"/><rect x="40" y="25" width="20" height="50"/>'+[32,40,48,56,64].map(y=>`<path d="M40 ${y}H60"/>`).join('');
 if(c.type==='brake3')return '<path d="M20 0V25 M50 0V25 M80 0V25 M85 50H108 M108 38V62"/><rect x="10" y="25" width="75" height="50"/>';
 if(c.type.startsWith('terminalStrip'))return `<rect x="2" y="20" width="${d.width-4}" height="60" class="mechanical"/>`+d.ports.filter(p=>p[0].endsWith('A')).map(([id,x])=>`<path d="M${x} 0V100"/><circle cx="${x}" cy="50" r="7"/>`).join('');
 if(c.type==='motorBreaker'){
 const on=!!c.state;let art=`<rect x="25" y="39" width="20" height="20"/><path class="mechanical" d="M14 49H168 M35 59V125H74"/><rect x="74" y="95" width="104" height="90"/><path d="M74 125H178 M74 155H178 M108 95V185 M143 95V185"/>`;
 for(const x of [90,125,160])art+=`<g data-contact="${x===90?'1':x===125?'3':'5'}" data-closed="${on}"><path d="M${x} 0V38 M${x} 75V101 M${x} 75L${on?x:x-16} 38 M${x} 119V132 M${x} 149V158 M${x} 182V220 M${x+5} 102H${x-5}V118H${x+5} M${x+5} 133C${x-12} 133 ${x-12} 149 ${x+5} 149"/><text class="mini" x="${x}" y="176">I&gt;</text></g>`;
 for(const [id,y,closed]of [['13',150,on],['21',195,!on]])art+=`<g data-contact="${id}" data-closed="${closed}"><path d="M0 ${y}H16 M43 ${y}H55 M16 ${y}L${closed?43:36} ${closed?y:y-12}"/>${id==='21'?`<path d="M11 ${y-6}H20"/>`:''}</g>`;
 return art+`<text class="mini" x="120" y="-18">${c.faulted?'脱扣':on?'合闸':'分闸'}</text>`;
 }
 if(c.type.startsWith('breaker')||c.type==='motorBreaker'){
 const on=!!c.state;
 return d.ports.filter((_,i)=>i%2===0).map(([id,x,y],i)=>{const closed=id==='21'?!on:on;return `<g data-contact="${id}" data-closed="${closed}"><path d="M0 ${y}H30 M68 ${y}H100 M30 ${y}L${closed?68:57} ${closed?y:y-13}"/><circle cx="68" cy="${y}" r="2"/>${i<3?`<rect x="77" y="${y-5}" width="10" height="10"/>`:''}</g>`;}).join('')+`<path class="mechanical" d="M44 0V${h-12}"/><text class="mini" x="50" y="-12">${c.faulted?'脱扣':on?'合闸':'分闸'}</text>`;
 }
 if(c.type.startsWith('terminal')||c.type==='jumper'||c.type==='plug'||c.type==='signalSPD')return d.ports.filter((_,i)=>i%2===0).map(([id,x,y],i)=>`<path d="M0 ${y}H42 M58 ${y}H100 V${y+24}"/><circle cx="50" cy="${y}" r="8"/>`).join('')+(c.type==='signalSPD'?`<rect x="20" y="5" width="60" height="${h-10}"/><path d="M45 15L55 28L45 40"/>`:'');
 if(m.relay){let art=`<path d="M0 15H25 M75 15H100 V39"/><rect x="25" y="5" width="50" height="20"/>`;for(let i=0;i<m.relay;i++){const base=2+i*3,pp=d.ports.slice(base,base+3);const [a,b,z]=pp;art+=`<path d="M${a[1]} ${a[2]}H50 L${s.active?z[1]:b[1]} ${s.active?z[2]:b[2]}"/>`;}return art;}
 if(m.threshold||c.type.startsWith('limit'))return `<path d="M0 15H35 M65 39H100 M35 15L${s.closed?65:45} ${s.closed?39:10} M45 52H65 M55 42V62"/><text class="mini" x="50" y="85">${m.threshold?'θ':'↧'}</text>`;
 if(m.status)return `<rect x="15" y="5" width="70" height="${h-10}"/><path d="M40 20L60 40L40 60 M50 60V80 M30 80H70 M37 87H63"/>`+d.ports.map(([id,x,y])=>`<path d="M${x} ${y}H${x?85:15}"/>`).join('');
 let art=`<rect x="15" y="4" width="70" height="${h-8}"/>`;
 for(const [id,x,y] of d.ports)art+=`<path d="M${x} ${y}H${x===0?15:85}"/>`;
 const label=m.supply?'~ / =':m.relay?'K '+m.relay+'CO':m.threshold?'θ / '+m.unit:m.sensor?'PNP':m.status?'SPD':m.load?(c.type==='brake'?'YB':c.type==='fan'?'M~':'EH~'):c.type.startsWith('terminal')?'X':c.type==='vfd'?'~ / ~':c.type==='pt100'?'Pt100':c.type==='snubber'?'R—C':d.prefix;
 art+=`<text class="mini" x="50" y="${h/2}">${label}</text>`;
 if(m.switch||m.threshold||m.relay)art+=`<path d="M36 ${h/2+16}H46L${s.closed||s.active?56:61} ${h/2+(s.closed||s.active?16:6)} M56 ${h/2+16}H65"/>`;
 return art;
}
