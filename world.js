// maps, skins, save data and sound
export const MAPS = [
 {name:'Forest', sky:0x8fc7d8, ground:0x4f7d43, wall:0x8a6a48, ice:false,
  boxes:[...[[-4,-3],[4,-4],[-5,4],[5,3],[0,-6]].flatMap(([x,z],i)=>[[x,1.5,z,.7,3,.7,0x6e4a2f],[x,3.1,z,2.2,.25,2.2,0x2f6b3a]]),
   [-2.2,.4,-3,1.4,.8,1,0x9aa0a6],[0,3.1,-4.5,6.4,.2,.8,0x8a6a48],[2,.3,3,2,.6,1,0x6e4a2f]],
  pads:[[6,-6]], hazards:[], movers:[[-6,1.4,0,1.6,.3,1.6,'z',3]]},
 {name:'Canyon', sky:0xf2b880, ground:0xc2703d, wall:0x9a4f2e, ice:false,
  boxes:[[-5,1.5,-5,2,3,2,0xa85a32],[5,2,-5,2,4,2,0xb4653a],[-5,1,5,2,2,2,0xa85a32],[5,1.5,5,2,3,2,0xb4653a],
   [0,3,-5,8,.2,.8,0x7a5234],[-2.5,.5,0,1,1,3,0xd08a55],[2.5,.9,0,1,1.8,3,0xd08a55]],
  pads:[[-8,0],[8,0]], hazards:[[0,-2.8,4,2.4]], movers:[[0,1.3,2.5,1.8,.3,1.4,'x',3.5]]},
 {name:'Frost', sky:0xbfd8f5, ground:0xdcecf7, wall:0x6f9fc4, ice:true,
  boxes:[...[0,1,2,3,4].map(i=>[-6+i*1.3,(i+1)*.25,-5,1.2,(i+1)*.5,1.6,0x9fd0ee]),
   [2,2.6,-5,3,.2,2,0x7fb6dc],[4,.8,2,1,1.6,4,0xa9daf2],[-4,.8,3,4,1.6,1,0xa9daf2],[0,1.5,0,.8,3,.8,0x6fb0dd]],
  pads:[[7,-7],[-7,7]], hazards:[], movers:[[5,2,-2,1.6,.3,1.6,'z',3]]}
];
export const MODES = ['Survival','Banana rush','Team tag'];
export const SKINS = [['Team color',0,0],['Cocoa',0x7a4a2b,10],['Neon pink',0xff4fa3,25],['Gold',0xffc83d,60]];
export const save = {bananas:0, xp:0, skin:0, owned:[0], map:0, mode:0};
try { Object.assign(save, JSON.parse(localStorage.getItem('gilla')||'{}')); } catch {}
export const persist = () => { try { localStorage.setItem('gilla', JSON.stringify(save)); } catch {} };
let ac;
const TONES = {button:[440,.08,'square'], jump:[220,.25,'triangle',660], coin:[900,.15,'square',1400], beat:[70,.15,'sine',40],
  win:[520,.6,'triangle',1040], lose:[200,.8,'sawtooth',50], tag:[600,.12,'square',300]};
export function sfx(name) {
  ac ||= new AudioContext(); ac.resume();
  const [f,len,type,to=f] = TONES[name], t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f,t); o.frequency.exponentialRampToValueAtTime(to,t+len);
  g.gain.setValueAtTime(name==='beat'?.5:.12,t); g.gain.exponentialRampToValueAtTime(.001,t+len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t+len);
}
