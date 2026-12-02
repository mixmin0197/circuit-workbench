// Reusable electrical and terminal symbols.
// These are electrical topology templates, not manufacturer device simulations.
const connection='电源与接线', protection='操作与保护', relay='线圈与触点', plc='PLC与通信';
const terminal=(id,x,y,label=id)=>[id,x,y,label];
const seq=(n,fn)=>Array.from({length:n},(_,i)=>fn(i+1));
const portRows=(left,right,width=220)=>[...left.map((label,i)=>terminal(label,0,26+i*22)),...right.map((label,i)=>terminal(label,width,26+i*22))];
const box=(type,name,group,prefix,ports,behavior,{width=220,height=112,label,model={},defaults}={})=>({type,name,group,prefix,ports,width,height,label,behavior,model,defaults});
const passive='保留原图端子与外部接线，内部不自动导通或产生信号。';
const inline=(n)=>seq(n,i=>[String(i)+'A',String(i)+'B']);
const main=[['1','2'],['3','4'],['5','6']];
const powerPorts=(pairs,w=160)=>pairs.flatMap(([a,b],i)=>{const x=(i+1)*w/(pairs.length+1);return [terminal(a,x,0),terminal(b,x,122)];});
const mainPorts=(pairs,w=160)=>powerPorts(pairs,w).map(([id,x,y])=>[id,x,y,id+(y?'T':'L')+Math.ceil(Number(id)/2)]);
const auxCO=(row,y,left=0,right=205)=>[terminal(row+'1',left,y),terminal(row+'2',right,y-8),terminal(row+'4',right,y+8)];
const auxiliary=[[1,'11','12','14'],[2,'21','22','24']];
const molded=(type,name,n,caption)=>box(type,name,protection,'Q',[
 ...mainPorts(main.slice(0,n)),...(n===1?auxCO(1,60,165,245):auxiliary.flatMap(([i])=>auxCO(i,i===1?44:92,165,245)))
 ],caption,{width:260,height:122,label:'Q',model:{drawingArt:'breaker',breakerOwner:true,switch:true,pairs:main.slice(0,n),stateChangeovers:auxiliary.slice(0,n===1?1:2).map(a=>a.slice(1))},defaults:{state:false}});
const kbe3=molded('mcb3OF','三极微型断路器（带转换反馈）',3,'三个主极同步分合，11–12/14随主开关动作；可手动模拟脱扣。');
kbe3.ports=kbe3.ports.filter(p=>!['21','22','24'].includes(p[0]));kbe3.model.stateChangeovers=kbe3.model.stateChangeovers.slice(0,1);
const contactor=(type,name,aux,nc)=>box(type,name,relay,'K',[
 ...mainPorts(main),...portRows(['A1','A2'],aux,215)
 ],'A1/A2得电后三个主极同步闭合，辅助触点随线圈动作；各主极和线圈相互隔离。',{width:230,height:122,label:'KM',model:{drawingArt:'contactor',coil:true,coilPairs:[...main,...(nc||!aux.length?[]:[aux])],coilNC:nc&&aux.length?[aux]:[]}});
const links=(type,name,n,labels,common)=>box(type,name,connection,'X',inline(n).flatMap(([a,b],i)=>[terminal(a,25+i*35,0,labels?.[i]?labels[i]+' 上':a),terminal(b,25+i*35,108,labels?.[i]?labels[i]+' 下':b)]),common?'型号带内部跨接，同一器件各层永久贯通；其他端子和导轨仍需显式接线。':'每层上下贯通，层与层之间保持隔离；PE不会自动接到N。',{width:n*35+15,height:108,model:{drawingArt:'layers',pairs:inline(n),alwaysPairs:common?seq(n-1,i=>[i+'A',(i+1)+'A']):[]}});
const splitter=n=>box('distribution'+n,'大电流分线块（1进'+n+'出）',connection,'X',[terminal('IN',(n*30+10)/2,0,'进线'),...seq(n,i=>terminal(String(i),20+(i-1)*30,108,'出'+i))],'同一个分线块的进线与各出线永久贯通；L1、L2、L3要用三个独立分线块。',{width:n*30+10,height:108,model:{drawingArt:'distribution',pairs:seq(n,i=>['IN',String(i)])}});
const jumper=n=>box('bridge'+n,n+'位端子跨接桥',connection,'X',seq(n,i=>terminal(String(i),i*33-10,80)),'跨接桥的所有针位贯通；只连接手动接入本桥的端子。',{width:n*33+16,height:80,model:{drawingArt:'bridge',pairs:seq(n-1,i=>[String(i),String(i+1)])}});
const comb=n=>box('combBus'+n,'三相馈电汇流排（'+n+'组）',connection,'X',seq(3,i=>terminal('L'+i,0,24+24*(i-1))).concat(seq(n,j=>seq(3,i=>terminal('L'+i+'_'+j,24+((j-1)*3+i-1)*36,136,'L'+i+'·'+j))).flat()),'同相各组贯通，三相之间绝缘；不会把相线、N或PE合并。',{width:n*108+14,height:136,model:{drawingArt:'comb',pairs:seq(n,j=>seq(3,i=>['L'+i,'L'+i+'_'+j])).flat()}});
const header=n=>box('pcbPlug'+n,n+'针可插拔板端接线件',connection,'X',inline(n).flatMap(([a,b],i)=>[terminal(a,24+i*32,0,(i+1)+'·现场侧'),terminal(b,24+i*32,108,(i+1)+'·板侧')]),'同号针脚成对连接，各针之间隔离；运行时点击可以拔出或插合。',{width:n*32+20,height:108,model:{drawingArt:'plug',switch:true,invert:true,pairs:inline(n)}});
const bank=n=>box('moduleBank'+n,n+'针模块端子组',plc,'A',seq(n,i=>terminal(String(i),24+(i-1)*42,108)),passive,{width:n*42+15,height:108,label:'I/O',model:{drawingArt:'boundary',boundary:true}});
const external=(type,name,prefix,left,right,label,behavior=passive)=>box(type,name,plc,prefix,portRows(left,right),behavior,{height:Math.max(100,22*Math.max(left.length,right.length)+22),label,model:{drawingArt:'boundary',boundary:true}});
export const drawingSymbols=[
 molded('mccb3DualCO','三极塑壳断路器（两组转换反馈）',3,'三极同步分合；11–12/14和21–22/24独立切换。若图纸另画分励或电操，按外部接口另接。'),
 molded('mcb1OF','单极微型断路器（带转换反馈）',1,'主极手动分合或脱扣；11–12/14随主开关状态切换。'),
 kbe3,
 box('motorBreakerMain3','三极电动机保护开关（主回路）',protection,'Q',mainPorts(main),'三极同步分合，支持手动模拟保护脱扣。此版只保留图中画出的主极。',{width:160,height:122,model:{drawingArt:'breaker',breakerOwner:true,switch:true,pairs:main},defaults:{state:false}}),
 contactor('contactor3NC','三极接触器总成（1NC）',['21','22'],true),
 contactor('contactor3NO','三极接触器总成（1NO）',['13','14'],false),
 contactor('contactor3Main','三极接触器总成（主极）',[],true),
 box('relay1','单组转换继电器',relay,'K',[...portRows(['A1','A2'],[],205),...auxCO(1,65)],'线圈失电时11–12闭合；A1/A2得电时切换到11–14。线圈与触点绝缘。',{width:220,model:{drawingArt:'relay1',relay:1}}),
 box('overload3Complete','三相热过载继电器（带95/96、97/98）',protection,'F',[...mainPorts(main),...portRows([],['95','96','97','98'],205)],'三个主回路始终各自贯通；脱扣使95–96断开、97–98闭合。主电源由外部接触器切断。',{width:220,height:122,model:{drawingArt:'overload',thermalOwner:true,switch:true,alwaysPairs:main,pairs:[['97','98']],nc:[['95','96']]}}),
 box('threeFuseHolder','三极熔断器座（每极独立）',protection,'F',powerPorts(main),'三个熔芯分别导通；运行时在属性面板单独熔断或更换任意一极。',{width:160,height:122,model:{drawingArt:'fuses',fusePairs:main},defaults:{blownPoles:0}}),
 box('fourPoleRCD','四极漏电保护断路器（3P＋N）',protection,'Q',powerPorts([['7','8'],['1','2'],['3','4'],['5','6']],190).map(([id,x,y])=>[id,x,y,['7','8'].includes(id)?id+'·N':id]),'三个相极和N极一起开合。漏电或过流须手动触发；不计算脱扣电流。',{width:190,height:122,model:{drawingArt:'breaker',breakerOwner:true,switch:true,pairs:[...main,['7','8']]},defaults:{state:false}}),
 ...[6,15].map(splitter),...[2,3,5].map(jumper),...[3,4].map(comb),
 links('terminal2PV','双层四线内部跨接端子',2,null,true),links('terminal3PV','三层六线内部跨接端子',3,null,true),
 links('terminal2PE','双层四线跨接PE端子',2,['PE1','PE2'],true),links('terminal3PE','三层六线跨接PE端子',3,['PE1','PE2','PE3'],true),
 links('terminal3LLPE','三层端子（L/L/PE，各层独立）',3,['L1','L2','PE'],false),
 links('terminalPE','单层两线PE端子',1,['PE'],false),
 box('terminalDiode2','双位带续流二极管端子',connection,'X',[terminal('1A',34,0,'1·柜侧'),terminal('2A',116,0,'2·柜侧'),terminal('1B',34,108,'1·现场侧'),terminal('2B',116,108,'2·现场侧')],'两位端子分别上下贯通；二极管按图示从2位到1位单向传导，用于并联在直流阀线圈两端。',{width:150,height:108,model:{drawingArt:'diodeTerminal',pairs:inline(2),directedPairs:[['2A','1A']]}}),
 ...[2,3,12,15,16,20].map(header),...[12,15,16,20].map(bank),
 box('dataSPD4','四路数据防雷器（LINE/EQUIP）','防雷与连接','F',seq(4,i=>[terminal('E'+i,32+i*38,0,i+'·EQUIP'),terminal('L'+i,32+i*38,142,i+'·LINE')]).flat().concat([terminal('PE',0,72,'DIN导轨')]),'1–4按相同编号各自贯通，DIN导轨独立。TVS和放电管不当作普通连线，不模拟浪涌。',{width:225,height:142,label:'SPD',model:{drawingArt:'dataSPD',pairs:seq(4,i=>['E'+i,'L'+i])}}),
 box('heaterLNPE','单相电阻加热器（L/N/PE）','负载','E',[terminal('L',32,0),terminal('N',68,0),terminal('PE',104,0)],'只用L/N判断加热得电，PE独立接外壳。',{width:136,height:100,model:{drawingArt:'heaterPE',loadPorts:['L','N']}}),
 box('lampLN','L/N两端照明负载','负载','H',[terminal('L',36,0),terminal('N',36,100)],'L/N回路接通时亮起。',{width:82,height:100,model:{drawingArt:'lamp',loadPorts:['L','N']}}),
 box('accelerometer10','振动加速度计（十端子）','传感与环境','B',seq(10,i=>terminal(String(i),24+(i-1)*42,0,[null,'1·24V','2·GND','3·SD','4·Y','5·X','6·ST','7·NO','8·COM','9·NC','10'][i])), '保留图纸所列24V、GND、SD、Y、X、ST、NO、COM、NC及未标功能的10号端子；不推断触点、模拟量或告警逻辑。',{width:430,height:100,label:'加速度计',model:{drawingArt:'boundary',boundary:true}}),
 external('s600Power','S600变频器动力端','A',['PE_IN','L1','L2','L3'],['PE_OUT','U','V','W','DC-','DC+','PB'],'S600','保留动力进出线、直流母线和制动电阻端。内部逆变与电压频率不模拟。'),
 external('s600Control','S600变频器控制端','A',['0V','OP','DI1','DI2','DI3','DI4','DI5','DI6','DI7','+24V','STO1','STO2'],[],'S600 控制'),
 external('controllerCP1L','CP1L控制器端子边界','A',['+','-','PE','COM1',...seq(8,i=>'IN0'+(i-1))],['COM2','OUT00','COM3','OUT01','COM4','OUT02','OUT03','COM5','OUT04','OUT05'],'CP1L'),
 external('nt255Supply','PLC供电模块（+/−/GND）','A',['1','2','3'],[],'NT255','端子定义为1=＋、2=−、3=GND；本模块接受外部24V，不作为新的电源。'),
 external('mc212Network','PLC CPU通信接口','A',['COM1','COM2'],['ETH1','ETH2'],'MC212'),
 box('shuntRelease','断路器分励脱扣线圈（C1/C2）',protection,'YO',[terminal('C1',36,0),terminal('C2',36,100)],'显示C1/C2是否得电。模拟主断路器脱扣时使用主器件的脱扣操作。',{width:82,height:100,model:{drawingArt:'release',loadPorts:['C1','C2']}}),
 box('undervoltageRelease','断路器欠压脱扣线圈（D1/D2）',protection,'YU',[terminal('D1',36,0),terminal('D2',36,100)],'显示D1/D2是否得电。欠压脱扣器失电时主断路器脱扣、得电后才能合闸；模拟主断路器脱扣时使用主器件的脱扣操作。',{width:82,height:100,model:{drawingArt:'release',loadPorts:['D1','D2']}}),
 box('psuACDC4','单相AC/DC开关电源（2+/2−）','电源转换','G',[terminal('L',30,0),terminal('N',65,0),terminal('PE',100,0),...['P','P2','M','M2'].map((id,i)=>terminal(id,160,35+i*23,i<2?'+':'−')),...['11','14','12'].map((id,i)=>terminal(id,40+i*34,142))],'L/N供电后产生独立理想直流输出，两组正极、两组负极各自贯通；PE独立，11/12/14反映供电状态。',{width:175,height:142,model:{drawingArt:'psu4',supply:['L','N','P','M','dc'],supplyFeedback:true,pairs:[['P','P2'],['M','M2']]}}),
 box('estop2NC1NO','急停按钮总成（2NC＋1NO）',protection,'S',[...powerPorts([['1A','2A'],['1B','2B'],['3','4']]),].map(([id,x,y])=>[id,x,y,id.endsWith('A')||id.endsWith('B')?id[0]+'·'+id[1]:id]),'按下锁定时，两组常闭断开、3–4反馈闭合。复位后反向切换；三组电气隔离。',{width:160,height:122,model:{drawingArt:'emergency',emergencyOwner:true,switch:true,pairs:[['3','4']],nc:[['1A','2A'],['1B','2B']]}}),
 external('mccbMotorOperator','断路器电动操作端','Q',['1','ON','OFF'],[],'电动操作','保留电动操作装置的1、ON、OFF接口；主断路器仍可独立手动操作，未推断驱动内部逻辑。'),
 external('ethernetJack','以太网接口边界','X',['ETH'],[],'ETH','一个完整以太网接口；只显示通信连线，不拆分针脚或产生电气通断。')
];

const path=d=>'<path d="'+d+'"/>';
const rect=(x,y,w,h)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"/>';
const label=(x,y,s)=>'<text class="mini" x="'+x+'" y="'+y+'" text-anchor="middle">'+s+'</text>';
export function drawingArt(c,s,d){
 const m=d.model,p=new Map(d.ports.map(([id,x,y])=>[id,[x,y]])),h=d.height,w=d.width,mode=m.drawingArt;
 const pair=(a,b)=>[p.get(a),p.get(b)];
 const contacts=(pairs,closed)=>pairs.map(([a,b],i)=>{const [[x,y],[u,v]]=pair(a,b),on=closed(i);return y===0?path('M'+x+' 0V37 M'+u+' 77V'+v+' M'+u+' 77L'+(on?x:x-9)+' '+(on?37:44)):path('M'+x+' '+y+' H'+(x-19)+' M'+u+' '+v+' H'+(u-19)+' M'+(x-19)+' '+y+' L'+(on?u-19:u-28)+' '+(on?v:v-10));}).join('');
 const conversion=(a,b,z,on)=>{const [[x,y],[u,v],[q,r]]=[p.get(a),p.get(b),p.get(z)],start=x+22,end=u-22;return path('M'+x+' '+y+'H'+start+' M'+u+' '+v+'H'+end+' M'+q+' '+r+'H'+end+' M'+start+' '+y+' L'+end+' '+(on?r:v));};
 if(mode==='breaker')return contacts(m.pairs,()=>!!c.state)+m.pairs.map(([a])=>rect(p.get(a)[0]-10,82,20,19)).join('')+'<path class="mechanical" d="M22 64H'+Math.min(w-24,148)+'"/>'+ (m.stateChangeovers||[]).map(a=>conversion(...a,!!c.state)).join('');
 if(mode==='contactor'||mode==='relay1'){
  const [ax,ay]=p.get('A1'),[bx,by]=p.get('A2'),co=rect(10,ay-5,16,by-ay+10)+path('M'+ax+' '+ay+' H10 M'+bx+' '+by+' H10');
  return co+(mode==='relay1'?conversion('11','12','14',s.active):contacts(m.coilPairs.filter(([a])=>p.get(a)[1]===0),()=>s.active)+[...m.coilPairs.filter(([a])=>p.get(a)[1]!==0),...m.coilNC].map(([a,b])=>{const [[x,y],[u,v]]=pair(a,b);const on=m.coilNC.length?!s.active:s.active;return path('M'+x+' '+y+'H'+(x-20)+' V'+(y+8)+' L'+(on?u-20:u-28)+' '+(on?v-8:v-11)+' M'+u+' '+v+' H'+(u-20)+' V'+(v-8));}).join(''));
 }
 if(mode==='overload')return rect(24,44,110,35)+m.alwaysPairs.map(([a])=>{const [x]=p.get(a);return path('M'+x+' 0V48H'+(x-8)+'V73H'+x+'V122');}).join('')+contacts(m.pairs,()=>s.tripped)+contacts(m.nc,()=>!s.tripped);
 if(mode==='fuses')return m.fusePairs.map(([a],i)=>{const [x]=p.get(a),open=(c.blownPoles||0)&(1<<i);return rect(x-10,38,20,46)+path('M'+x+' 0V'+(open?53:122)+(open?' M'+x+' 69V122':''));}).join('')+'<path class="mechanical" d="M15 24H145"/>';
 if(mode==='distribution'||mode==='bridge'){
  const ends=d.ports.filter(([id])=>id!=='IN'),xs=ends.map(q=>q[1]),mid=mode==='distribution'?45:35;
  return rect(7,mid-14,w-14,28)+path('M'+xs[0]+' '+mid+'H'+xs.at(-1))+ends.map(([,x,y])=>path('M'+x+' '+mid+'V'+y)).join('')+(p.has('IN')?path('M'+p.get('IN')[0]+' 0V'+mid):'');
 }
 if(mode==='comb')return rect(12,12,w-24,98)+seq(3,i=>path('M0 '+p.get('L'+i)[1]+' H'+(w-28))).join('')+d.ports.filter(q=>q[0].includes('_')).map(([id,x,y])=>{const yy=p.get(id.slice(0,2))[1];return path('M'+x+' '+y+'V'+yy)+'<circle class="solid" cx="'+x+'" cy="'+yy+'" r="3"/>';}).join('');
 if(mode==='layers'||mode==='plug'||mode==='diodeTerminal'){
  const xs=d.ports.filter(q=>q[2]===0).map(q=>q[1]),off=mode==='plug'&&c.state;
  let art=rect(5,30,w-10,48)+xs.map(x=>path('M'+x+' 0V'+(off?44:h)+(off?' M'+x+' 64V'+h:''))+'<circle cx="'+x+'" cy="54" r="6"/>').join('');
  if(mode==='layers'&&m.alwaysPairs.length)art+=path('M'+xs[0]+' 54H'+xs.at(-1))+xs.map(x=>'<circle class="solid" cx="'+x+'" cy="54" r="3"/>').join('');
  if(mode==='diodeTerminal')art+=path('M34 54H60 M64 45V63 M65 54L86 45V63Z M86 54H116');
  return art;
 }
 if(mode==='dataSPD')return rect(18,24,w-28,93)+path('M0 72H18')+seq(4,i=>{const [x]=p.get('E'+i);return path('M'+x+' 0V49 C'+(x+15)+' 49 '+(x+15)+' 67 '+x+' 67 C'+(x+15)+' 67 '+(x+15)+' 85 '+x+' 85 V142');}).join('');
 if(mode==='release')return rect(17,38,38,24)+path('M36 0V38 M36 62V100')+label(36,53,c.type==='undervoltageRelease'?'U<':'YO');
 if(mode==='emergency')return contacts(m.nc,()=>!c.state)+contacts(m.pairs,()=>!!c.state)+'<path class="mechanical" d="M12 65H144 M12 65V43"/>'+path('M3 43Q12 26 21 43');
 if(mode==='psu4')return rect(14,15,124,106)+path('M14 121L138 15 M30 0V15 M65 0V15 M100 0V15 M138 35H160 M138 58H160 M138 81H160 M138 104H160 M40 142V113L'+(s.closed?74:108)+' 120 M74 142V120 M108 142V120 M87 85H112 M87 91H93 M97 91H102 M106 91H112')+label(48,62,'~');
 if(mode==='heaterPE')return rect(8,26,120,61)+rect(44,48,40,18)+path('M32 0V57H44 M68 0V39H96V57H84 M104 0V78H95 M93 82H101 M96 86H99')+seq(4,i=>path('M'+(44+i*8)+' 48V66')).join('');
 if(mode==='lamp')return '<circle cx="36" cy="50" r="24"/>'+path('M36 0V26 M36 74V100 M19 33L53 67 M19 67L53 33');
 if(mode==='boundary')return rect(14,12,w-28,h-31)+d.ports.map(([,x,y])=>path(x===0?'M0 '+y+'H14':x===w?'M'+w+' '+y+'H'+(w-14):'M'+x+' '+y+'V'+(y===0?12:h-19))).join('')+label(w/2,h/2,d.label);
 return '';
}
