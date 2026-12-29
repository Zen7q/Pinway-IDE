// The welcome action creates this example only in an empty circuit.
export function ledStarter(uno,uid=()=>crypto.randomUUID()){
 const pose=(x,y)=>Object.fromEntries(['breadboard','schematic','pcb'].map(mode=>[mode,{x,y,angle:0}]));
 const board={uid:uid(),kind:'board-8a07a2fb8fc0',label:'U1',value:1000,tint:'#ee786c',poses:pose(20,140)};
 const resistor={uid:uid(),kind:'resistor',label:'R1',value:150,tint:'#ee786c',poses:pose(350,365)};
 const led={uid:uid(),kind:'led',label:'D1',value:1000,tint:'#ee786c',poses:pose(450,60)};
 const link=(a,pinA,b,pinB,tint)=>({uid:uid(),a:{part:a.uid,pin:pinA},b:{part:b.uid,pin:pinB},tint});
 const supply=link(board,'3V3',resistor,'1','#b45108');
 const anode=link(resistor,'2',led,'A','#b45108');
 const ground=link(led,'K',board,'GND (3)','#45484b');
 const pad=id=>{const p=uno.shapes.breadboard.terminals.find(p=>p.id===id);if(!p)throw Error('Starter board contact is missing: '+id);return {x:board.poses.breadboard.x+p.x,y:board.poses.breadboard.y+p.y};};
 const route=points=>({points:{breadboard:points,schematic:[],pcb:[]},copper:false});
 return {parts:[board,resistor,led],links:[supply,anode,ground],routing:{
  [supply.uid]:route([{x:pad('3V3').x,y:375}]),
  [anode.uid]:route([{x:460,y:375}]),
  [ground.uid]:route([{x:510,y:110},{x:510,y:35},{x:pad('GND (3)').x,y:35}]),
 }};
}
