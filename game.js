import * as THREE from './three.module.js';
import {FilesetResolver, HandLandmarker} from './vision_bundle.mjs';
import {MAPS, MODES, SKINS, save, persist, sfx} from './world.js';
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const TEAMS = {Red:0xe5484d, Blue:0x3b82f6, Green:0x46a758, Yellow:0xf5c518};
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fc7d8); scene.fog = new THREE.Fog(0x8fc7d8,12,40);
scene.add(new THREE.HemisphereLight(0xffffff,0x35503a,2.2));
const cam = new THREE.PerspectiveCamera(92,1,.03,60); scene.add(cam);
const eyes = [-.032,.032].map(x => { const c = cam.clone(false); c.position.x = x; cam.add(c); return c; });
let world, solids = [], balls = [], bots = [], monster, buttons = [], movers = [], bananas = [], got = 0, beat = 0, map, state = 'lobby', team = 'Red', time = 0;
const head = V(0,1,0), vel = V();

const mat = c => new THREE.MeshLambertMaterial({color:c});
const grain = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0,0,128,128);
  for (let i=0;i<900;i++) { x.fillStyle = `rgba(0,0,0,${Math.random()*.16})`; x.fillRect(Math.random()*128, Math.random()*128, 2+Math.random()*5, 2+Math.random()*5); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function mesh(geo, color, pos, parent=world) {
  const m = new THREE.Mesh(geo, mat(color)); m.position.copy(pos); parent.add(m);
  const p = geo.parameters;
  if (geo.type === 'BoxGeometry' && p.width+p.depth > 1) { m.material.map = grain.clone(); m.material.map.repeat.setScalar(Math.max(1, Math.max(p.width,p.depth)/2)); }
  return m;
}
const vmat = new THREE.MeshLambertMaterial({vertexColors:true});
function bake(group, material=vmat) { // merge a model's parts into one draw call
  const pos=[], nor=[], col=[];
  for (const m of group.children.filter(m => m.isMesh)) {
    m.updateMatrix(); const g = m.geometry.toNonIndexed().applyMatrix4(m.matrix), c = m.material.color;
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array);
    for (let i=0;i<g.attributes.position.count;i++) col.push(c.r,c.g,c.b);
    group.remove(m); g.dispose(); m.geometry.dispose(); m.material.dispose();
  }
  const geo = new THREE.BufferGeometry();
  [['position',pos],['normal',nor],['color',col]].forEach(([n,a]) => geo.setAttribute(n, new THREE.Float32BufferAttribute(a,3)));
  group.add(new THREE.Mesh(geo, material)); return group;
}
function box(x,y,z,w,h,d,color) {
  mesh(new THREE.BoxGeometry(w,h,d), color, V(x,y,z));
  solids.push(new THREE.Box3(V(x-w/2,y-h/2,z-d/2), V(x+w/2,y+h/2,z+d/2)));
}
const ball = (r,c,p,parent) => mesh(new THREE.SphereGeometry(r,14,10), c, p, parent);
const capsule = (r,l,c,p,parent) => mesh(new THREE.CapsuleGeometry(r,l,4,8), c, p, parent);
function hand(color, band=0x2b2b2b) { // rounded gorilla hand
  const g = new THREE.Group();
  ball(.07,color,V(),g).scale.set(1.15,.65,1);
  for (let i=0;i<4;i++) { capsule(.02,.065,color,V(-.052+i*.035,0,-.09),g).rotation.x = Math.PI/2; ball(.014,0x2b2b2b,V(-.052+i*.035,.012,-.135),g); }
  capsule(.025,.05,color,V(.09,0,-.015),g).rotation.z = -.9;
  capsule(.045,.08,color,V(0,0,.11),g).rotation.x = Math.PI/2;
  mesh(new THREE.TorusGeometry(.052,.014,6,14), band, V(0,0,.1), g);
  return bake(g);
}
function gorilla(color, p) {
  const g = new THREE.Group(); g.position.copy(p); world.add(g);
  capsule(.25,.14,color,V(0,.45,0),g).scale.set(1.2,1,.95);
  ball(.17,0x9c9c9c,V(0,.43,.16),g).scale.z = .6;
  ball(.19,color,V(0,.86,0),g);
  ball(.11,0x9c9c9c,V(0,.82,.13),g).scale.set(1.2,.9,.7);
  for (const s of [-1,1]) { ball(.035,0x111111,V(s*.07,.91,.16),g); ball(.06,color,V(s*.19,.91,0),g); capsule(.07,.35,color,V(s*.37,.36,.04),g).rotation.z = s*.45; }
  bake(g);
  g.arms = [-1,1].map(s => { const h = hand(color); h.position.set(s*.47,.1,.1); h.scale.setScalar(1.3); g.add(h); return h; });
  const sh = mesh(new THREE.CircleGeometry(.4,16), 0x000000, V(0,.012,0), g); sh.rotation.x = -Math.PI/2; sh.material.transparent = true; sh.material.opacity = .25;
  return g;
}
// sky, clouds and particles
const sky = new THREE.Mesh(new THREE.SphereGeometry(50,24,12), new THREE.ShaderMaterial({side:THREE.BackSide, depthWrite:false,
  uniforms:{c:{value:new THREE.Color()}},
  vertexShader:'varying float h; void main(){h=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 c; varying float h; void main(){gl_FragColor=vec4(mix(c,c*vec3(.3,.45,.8),clamp(h*1.6,0.,1.)),1.);\n#include <colorspace_fragment>\n}'}));
scene.add(sky);
const clouds = new THREE.Group(); scene.add(clouds);
for (let i=0;i<30;i++) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1+Math.random(),8,6), new THREE.MeshBasicMaterial({color:0xffffff, fog:false}));
  const a = (i/3|0)*.65; m.position.set(Math.sin(a)*30+i%3*1.5, 13+i%2*.5, Math.cos(a)*30); m.scale.y = .4; clouds.add(m);
}
bake(clouds, new THREE.MeshBasicMaterial({vertexColors:true, fog:false}));
const bits = [];
function burst(p, color, n=14) {
  for (let i=0;i<n;i++) { const m = mesh(new THREE.BoxGeometry(.03,.03,.03), color, p, scene); m.v = V(Math.random()-.5, Math.random(), Math.random()-.5).multiplyScalar(2.5); m.life = .6; bits.push(m); }
}
function effects(dt) {
  sky.position.copy(head); sky.material.uniforms.c.value.copy(scene.background); clouds.rotation.y += dt*.01;
  for (const b of [...bits]) { b.v.y -= 6*dt; b.position.addScaledVector(b.v,dt); if ((b.life -= dt) < 0) { scene.remove(b); bits.splice(bits.indexOf(b),1); } }
}
function shadowBeast(p) { // original monster: antlers and one eye
  const g = new THREE.Group(); g.position.copy(p); world.add(g);
  mesh(new THREE.ConeGeometry(.45,1.7,7), 0x17131f, V(0,.85,0), g);
  ball(.27,0x17131f,V(0,1.8,0),g); ball(.09,0x7dffef,V(0,1.82,.23),g).material.emissive.set(0x3fd9c8);
  for (const s of [-1,1]) {
    mesh(new THREE.CylinderGeometry(.02,.04,.7,5), 0xd9d2bd, V(s*.25,2.2,0), g).rotation.z = -s*.6;
    mesh(new THREE.CylinderGeometry(.015,.02,.35,5), 0xd9d2bd, V(s*.46,2.25,0), g).rotation.z = s*.5;
  }
  return g;
}
function label(text, pos) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d'), t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(.56,.14), new THREE.MeshBasicMaterial({map:t}));
  m.position.copy(pos); world.add(m);
  m.set = s => { x.fillStyle = '#14342b'; x.fillRect(0,0,256,64); x.fillStyle = '#fff'; x.font = 'bold 26px sans-serif'; x.textAlign = 'center'; x.fillText(s,128,41); t.needsUpdate = true; };
  m.set(text); return m;
}
function button(x,z,color,text,act) {
  box(x,.2,z,.36,.4,.3,0x555b66); box(x,.46,z,.26,.12,.22,color);
  const b = {box:solids[solids.length-1], act};
  b.label = label(text, V(x,.7,z-.1)); buttons.push(b); return b;
}
const spot = () => { const p = V(Math.random()*16-8, .4, Math.random()*16-8); collide(p,.25); return p; };
function banana() {
  const m = mesh(new THREE.TorusGeometry(.12,.04,6,10,2.2), 0xffd93d, spot()); bananas.push(m);
}
function paintHands() {
  const c = state === 'lobby' ? 0x8d8d8d : TEAMS[team], skin = SKINS[save.skin][1];
  hands.forEach(h => { scene.remove(h.mesh); h.mesh = hand(skin || c, c); h.mesh.visible = false; scene.add(h.mesh); });
}
function lobbyButtons() {
  button(0,-.8,0xff5a36,'Start',() => { startGame(); return true; });
  const m = button(-.7,-.65,0x3b82f6,MAPS[save.map].name,() => { save.map = (save.map+1)%3; m.label.set(MAPS[save.map].name); persist(); });
  const g = button(.7,-.65,0x46a758,MODES[save.mode],() => { save.mode = (save.mode+1)%3; g.label.set(MODES[save.mode]); persist(); });
  let pick = save.skin;
  const k = button(-1.3,-.15,0xf5c518,SKINS[pick][0],() => {
    pick = (pick+1)%SKINS.length; const [name,,cost] = SKINS[pick];
    if (!save.owned.includes(pick) && save.bananas >= cost) { save.bananas -= cost; save.owned.push(pick); }
    if (save.owned.includes(pick)) { save.skin = pick; k.label.set(name); paintHands(); persist(); }
    else k.label.set(`${name} - ${cost}`);
  });
}
function build(mode) {
  if (world) scene.remove(world);
  world = new THREE.Group(); scene.add(world); solids = []; balls = []; bots = []; buttons = []; movers = []; bananas = []; monster = null;
  state = mode; time = got = 0; head.set(0,1,0); vel.set(0,0,0); hands.forEach(h => h.anchor = h.held = null);
  map = MAPS[save.map];
  const R = mode === 'lobby' ? 4 : 10;
  scene.background.set(map.sky); scene.fog.color.set(map.sky);
  box(0,-.5,0,R*2+2,1,R*2+2,map.ground);
  for (const s of [-1,1]) { box(s*(R+.5),2,0,1,4,R*2,map.wall); box(0,2,s*(R+.5),R*2,4,1,map.wall); }
  const hills = new THREE.Group(); world.add(hills);
  for (let i=0;i<20;i++) mesh(new THREE.ConeGeometry(2,5+i%4*1.5,6), map.wall, V(Math.sin(i*.314)*(R+5),2,Math.cos(i*.314)*(R+5)), hills);
  bake(hills);
  if (mode === 'lobby') {
    lobbyButtons();
    Object.values(TEAMS).forEach((c,i) => gorilla(c, V(-2.2+i*1.45,0,-3)));
  } else {
    map.boxes.forEach(b => box(...b));
    for (const [x,y,z,w,h,d,axis,range] of map.movers) {
      box(x,y,z,w,h,d,0xffb23e);
      const m = world.children[world.children.length-1];
      movers.push({mesh:m, box:solids[solids.length-1], axis, range, base:m.position[axis]});
    }
    for (const [x,z] of map.pads) mesh(new THREE.CylinderGeometry(.6,.6,.06,16), 0x22d3c5, V(x,.03,z));
    for (const [x,z,w,d] of map.hazards) mesh(new THREE.BoxGeometry(w,.04,d), 0xff3d00, V(x,.02,z)).material.emissive.set(0x992200);
    for (let i=0;i<5;i++) balls.push(Object.assign(ball(.11,0xffffff,V(-2+i,.11,-1.2)),{v:V()}));
    for (let i=0;i<8;i++) banana();
    const names = Object.keys(TEAMS);
    for (let i=0;i<7;i++) { const n = names[i%4]; bots.push(gorilla(TEAMS[n], V(Math.sin(i)*5,0,Math.cos(i)*5))); }
    if (save.mode < 2) { monster = shadowBeast(V(0,0,-8.5)); monster.stun = 0; }
  }
  paintHands();
}
const hands = [0,1].map(() => ({rel:V(), local:V(), goal:V(), stamp:0, x:0, y:0, size:0, roll:0, speed:V(), prevRel:V(), pos:V(), n:V(), anchor:null, held:null, seen:false, wait:0, mesh:null}));

// push a sphere out of every solid; returns contact normal or null
function collide(p, r) {
  let n = null;
  for (const b of solids) {
    const c = b.clampPoint(p, TMP), d = p.distanceTo(c);
    if (d >= r) continue;
    if (d > 1e-5) { n = p.clone().sub(c).divideScalar(d); p.copy(c).addScaledVector(n,r); }
    else {
      let best = 1e9, axis, side;
      for (const a of ['x','y','z']) for (const s of [-1,1]) {
        const depth = s<0 ? p[a]-b.min[a] : b.max[a]-p[a];
        if (depth < best) { best = depth; axis = a; side = s; }
      }
      p[axis] = (side<0 ? b.min[axis] : b.max[axis]) + side*r; n = V(); n[axis] = side;
    }
    n.box = b;
  }
  return n;
}
const TMP = V(); let grounded = false;
function move(dt) {
  const corr = V(); let count = 0, jumped = false;
  for (const h of hands) {
    h.wait -= dt;
    if (!h.seen) { h.anchor = null; h.mesh.visible = false; continue; }
    const target = head.clone().add(h.rel), speed = h.local.clone().sub(h.prevRel).divideScalar(dt).applyQuaternion(cam.quaternion);
    h.prevRel.copy(h.local); h.speed = speed;
    if (h.anchor && target.clone().sub(h.anchor).dot(h.n) > .03) h.anchor = null;
    if (!h.anchor) {
      const from = h.mesh.visible ? h.pos.clone() : target.clone(); let n = null, p;
      for (let i=1;i<=6;i++) { p = from.clone().lerp(target, i/6); if ((n = collide(p,.075))) break; }
      h.pos.copy(p);
      if (n && h.wait < 0) {
        if (n.y > .7 && speed.y < -2.6) { burst(p, 0xffffff, 8); vel.y = 4.2; h.wait = .5; jumped = true; sfx('jump'); }
        else if (n.y <= .7 || p.y > head.y-.5) { h.anchor = p.clone(); h.n.copy(n); h.box = n.box; } // walls and ledges grab
      }
    }
    const btn = buttons.find(b => h.pos.distanceTo(b.box.getCenter(TMP)) < .23);
    if (btn && h.wait < 0 && speed.y < -.25) { h.wait = .9; h.anchor = null; sfx('button'); burst(h.pos, 0xffffff, 10); if (btn.act()) return; }
    if (h.anchor) { h.pos.copy(h.anchor); corr.add(h.anchor).sub(target); count++; }
    // grab and throw
    if (!h.held && h.wait < 0) h.held = balls.find(b => b.position.distanceTo(h.pos) < .2) || null;
    if (h.held) {
      h.held.position.copy(h.pos).y += .1; h.held.v.copy(speed);
      if (speed.length() > 1.8) { h.held.v.multiplyScalar(2); h.held = null; h.wait = .6; }
    }
    h.mesh.position.copy(h.pos); h.mesh.quaternion.copy(cam.quaternion); h.mesh.rotateY(-h.roll*.8); h.mesh.rotateX(.4); h.mesh.visible = true;
  }
  if (!count) { // swing your arms down to run, both hard to hop
    for (const h of hands) if (h.seen && -h.speed.y > .45) {
      const f = V(0,0,-1).applyQuaternion(cam.quaternion).setY(0).normalize();
      vel.addScaledVector(f, Math.min(-h.speed.y, 2.5)*dt*14);
    }
    const flat = Math.hypot(vel.x, vel.z); if (flat > 3.4) { vel.x *= 3.4/flat; vel.z *= 3.4/flat; }
    if (grounded && hands.every(h => h.seen && h.speed.y < -1.4)) { vel.y = 4.2; sfx('jump'); }
  }
  if (count && !jumped) { corr.divideScalar(count).clampLength(0,.18); head.add(corr); vel.copy(corr).divideScalar(dt).clampLength(0,4.5); }
  else { vel.y -= 7*dt; head.addScaledVector(vel,dt); }
  collide(head,.2);
  const feet = head.clone(); feet.y -= .5; const before = feet.clone(), n = collide(feet,.18); grounded = !!n && n.y > .7;
  if (n) { head.add(feet.sub(before)); if (n.y > .7 && vel.y < 0) { vel.y = 0; const grip = state === 'game' && map.ice ? .995 : .93; vel.x *= grip; vel.z *= grip; } }
}
function startGame() {
  team = Object.keys(TEAMS)[Math.random()*4|0];
  build('game');
}
function play(dt) {
  time += dt;
  for (const m of movers) {
    const next = m.base + Math.sin(time*.8)*m.range, delta = V(); delta[m.axis] = next - m.mesh.position[m.axis];
    m.mesh.position.add(delta); m.box.translate(delta);
    hands.forEach(h => { if (h.anchor && h.box === m.box) h.anchor.add(delta); });
  }
  if (head.y < .9 && vel.y < 1 && map.pads.some(([x,z]) => Math.hypot(head.x-x, head.z-z) < .7)) { vel.y = 6; sfx('jump'); }
  if (head.y < .85 && map.hazards.some(([x,z,w,d]) => Math.abs(head.x-x) < w/2 && Math.abs(head.z-z) < d/2)) return end('You fell in the lava');
  for (const b of bananas) {
    b.rotation.y += dt*2;
    if (head.distanceTo(b.position) < .5 || hands.some(h => h.seen && h.pos.distanceTo(b.position) < .25)) {
      b.position.copy(spot()); burst(b.position, 0xffd93d); got++; save.bananas++; persist(); sfx('coin');
    }
  }
  for (const b of balls) {
    if (hands.some(h => h.held === b)) continue;
    b.v.y -= 7*dt; b.position.addScaledVector(b.v,dt);
    const n = collide(b.position,.11);
    if (n) b.v.addScaledVector(n, -1.4*Math.min(0,b.v.dot(n))).multiplyScalar(.96);
    if (monster && b.v.length() > 2 && b.position.distanceTo(monster.position.clone().setY(b.position.y)) < .5) { monster.stun = 2; b.v.multiplyScalar(-.3); }
  }
  const danger = monster ? monster.position : head;
  if (monster) {
    const flat = p => Math.hypot(p.x-danger.x, p.z-danger.z);
    const t = [head, ...bots.map(b => b.position)].reduce((a,b) => flat(a) < flat(b) ? a : b);
    monster.stun -= dt; beat -= dt;
    if (flat(head) < 4 && beat <= 0) { sfx('beat'); navigator.vibrate?.(40); beat = Math.max(.25, flat(head)/5); }
    if (time > 5 && monster.stun <= 0) { // 2x gorilla speed
      const d = t.clone().sub(danger).setY(0).normalize();
      const c = danger.clone().addScaledVector(d, 3.2*dt).setY(.5); collide(c,.35);
      monster.position.set(c.x,0,c.z); monster.rotation.y = Math.atan2(d.x,d.z);
      for (const b of [...bots]) if (flat(b.position) < .6) { world.remove(b); bots.splice(bots.indexOf(b),1); monster.stun = 1.5; }
      if (flat(head) < .6 && head.y < 2.3) return end('The monster caught you');
    }
  }
  bots.forEach((b,i) => {
    const away = b.position.clone().sub(danger).setY(0);
    if (away.length() > 6) away.set(Math.sin(time*.5+i*2),0,Math.cos(time*.4+i));
    away.normalize(); b.position.addScaledVector(away,1.6*dt);
    const c = b.position.clone().setY(.35); collide(c,.35); b.position.set(THREE.MathUtils.clamp(c.x,-9.5,9.5),0,THREE.MathUtils.clamp(c.z,-9.5,9.5));
    b.rotation.y = Math.atan2(away.x,away.z);
    b.arms.forEach((a,j) => a.position.z = .1 + Math.sin(time*9 + j*Math.PI)*.22);
  });
  if (save.mode === 2) for (const b of [...bots]) {
    const body = b.position.clone().setY(.45);
    if (hands.some(h => h.seen && h.pos.distanceTo(body) < .42)) { world.remove(b); bots.splice(bots.indexOf(b),1); burst(body, 0xffffff, 24); sfx('tag'); }
  }
  if (save.mode === 1 && got >= 12) return end('Banana rush won', true);
  if (save.mode === 2 && !bots.length) return end('You tagged everyone', true);
  if (time > 120) return save.mode === 0 ? end('You survived', true) : end('Time is up');
}
let note = '';
function end(text, win=false) {
  const xp = Math.round(time) + got*5 + (win ? 100 : 0);
  save.xp += xp; if (win) save.bananas += 10; persist(); sfx(win ? 'win' : 'lose');
  note = `${text}  +${xp} XP`; build('lobby'); setTimeout(() => note = '', 6000);
}

// HUD inside the headset
const hc = document.createElement('canvas'); hc.width = 512; hc.height = 96;
const hx = hc.getContext('2d'), tex = new THREE.CanvasTexture(hc);
const hud = new THREE.Mesh(new THREE.PlaneGeometry(.6,.112), new THREE.MeshBasicMaterial({map:tex, transparent:true, depthTest:false}));
hud.position.set(0,.3,-.8); hud.renderOrder = 9; cam.add(hud);
let last = '';
function drawHud() {
  const goal = [`${bots.length+1} alive`, `${got}/12 bananas`, `${bots.length} to tag`][save.mode];
  const s = state === 'lobby' ? note || `Level ${1+(save.xp/300|0)}   ${save.bananas} bananas` : `${team} team   ${Math.ceil(120-time)}s   ${goal}`;
  const info = window.Native && !Native.hasSensor() ? 'No motion sensor on this phone' : status;
  if (s+info === last) return; last = s+info;
  hx.clearRect(0,0,512,96); hx.fillStyle = '#14342bdd'; hx.fillRect(0,0,512,96);
  hx.fillStyle = '#' + new THREE.Color(state==='lobby' ? 0xffb23e : TEAMS[team]).getHexString(); hx.beginPath(); hx.arc(34,48,16,0,7); hx.fill();
  hx.fillStyle = '#fff'; hx.font = 'bold 26px sans-serif'; hx.fillText(s,62,44); hx.font = '20px sans-serif'; hx.fillText(info,62,78); tex.needsUpdate = true;
}
// head tracking from the phone's own motion sensor
const ENU = new THREE.Quaternion().setFromAxisAngle(V(1,0,0), -Math.PI/2);
const raw = new THREE.Quaternion(), yawFix = new THREE.Quaternion();
function look() {
  if (!window.Native) return;
  const [w,x,y,z,rot] = Native.pose().split(',').map(Number);
  raw.copy(ENU).multiply(new THREE.Quaternion(x,y,z,w)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0,0,1), -rot*Math.PI/2));
  cam.quaternion.copy(yawFix).multiply(raw);
}
window.recenter = () => { look(); const f = V(0,0,-1).applyQuaternion(raw); yawFix.setFromAxisAngle(V(0,1,0), -Math.atan2(-f.x,-f.z)); };
addEventListener('pointerdown', () => recenter());
// hand tracking with smart matching: each detection goes to the hand it was nearest to
const video = document.getElementById('cam'); let worker, tracker, busy = false, lastRun = 0, status = '';
let sink = (list, now) => apply(list, now), remote = 0, seenAt = 0;
function apply(list, now, aspect = video.videoWidth/video.videoHeight, facing = false) {
  if (list.length) seenAt = now;
  const span = (a,b) => Math.hypot(a.x-b.x, (a.y-b.y)/aspect);
  const found = list.slice(0,2).map(lm => ({x:(lm[0].x+lm[9].x)/2, y:(lm[0].y+lm[9].y)/2,
    size: Math.max(span(lm[0],lm[9]), 1.4*span(lm[5],lm[17])),
    roll: Math.atan2(lm[9].x-lm[0].x, (lm[0].y-lm[9].y)/aspect)}));
  const cost = (f,i) => now - hands[i].stamp < 1000 ? Math.hypot(f.x-hands[i].x, f.y-hands[i].y) : Math.abs(f.x - (i ? .75 : .25));
  let slots = [];
  if (found.length === 2) slots = cost(found[0],0)+cost(found[1],1) <= cost(found[0],1)+cost(found[1],0) ? [0,1] : [1,0];
  else if (found.length) slots = [cost(found[0],0) <= cost(found[0],1) ? 0 : 1];
  found.forEach((f,k) => {
    const h = hands[slots[k]], fresh = !h.seen;
    h.x = f.x; h.y = f.y; h.roll = f.roll; h.stamp = now;
    h.size = fresh ? f.size : h.size*.7 + f.size*.3;
    let d = THREE.MathUtils.clamp(.1/h.size, .35, .9); if (facing) d = 1.25 - d;
    h.goal.set((f.x-.5)*d*2.4, (.5-f.y)*d*3, -d*1.4);
    if (fresh) { h.local.copy(h.goal); h.prevRel.copy(h.goal); h.seen = true; }
  });
  status = `Hands found: ${found.length}${worker ? '' : ' (slow mode)'}`.replace(worker || tracker ? '' : ' (slow mode)', ' from hand phone');
}
function readLink(now) { // hand points arriving from the second phone
  const raw = window.Native?.read(); if (!raw) return;
  const m = JSON.parse(raw); remote = now;
  apply(m.h.map(p => { const lm = []; [0,5,9,17].forEach((j,i) => lm[j] = {x: m.f ? 1-p[i*2] : p[i*2], y: p[i*2+1]}); return lm; }), now, m.a, m.f);
}
function track(now, dt) {
  readLink(now);
  const linked = remote && now - remote < 2000;
  if (remote && !linked) status = 'Hand phone disconnected';
  if (!linked && video.readyState >= 2 && !busy && now - lastRun >= 40) {
    lastRun = now;
    if (worker) { busy = true; createImageBitmap(video).then(bitmap => worker.postMessage({bitmap, time:now}, [bitmap])).catch(() => busy = false); }
    else try { sink(tracker.detectForVideo(video, now).landmarks, now); } catch (e) { status = 'Tracking error: ' + e.message.slice(0,40); }
  }
  for (const h of hands) {
    if (now - h.stamp > 700) h.seen = false; // ride out short dropouts
    const gap = h.local.distanceTo(h.goal); // steady when still, quick when moving
    h.local.lerp(h.goal, 1-Math.exp(-dt*(8 + Math.min(30, gap*150))));
    h.rel.copy(h.local).applyQuaternion(cam.quaternion).y -= .2;
  }
}
function startTracker() {
  return new Promise((done, fail) => {
    const w = new Worker('./worker.js'); let settled = false;
    const fallback = async () => {
      if (settled) return; settled = true; clearTimeout(timer); w.terminate();
      try {
        tracker = await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('./wasm'),
          {baseOptions:{modelAssetPath:'./hand.task', delegate:'CPU'}, runningMode:'VIDEO', numHands:2});
        done();
      } catch (e) { fail(e); }
    };
    const timer = setTimeout(fallback, 20000);
    w.onerror = fallback;
    w.onmessage = e => {
      if (e.data.ready) { settled = true; clearTimeout(timer); worker = w; done(); }
      else if (!settled) fallback();
      else { busy = false; if (e.data.hands) sink(e.data.hands, performance.now()); else status = 'Tracking error: ' + e.data.error.slice(0,40); }
    };
  });
}
// lens view: draw both eyes off screen, then bend them to cancel the headset lens distortion
const rt = new THREE.WebGLRenderTarget(1,1); rt.texture.colorSpace = THREE.SRGBColorSpace;
const lens = new THREE.ShaderMaterial({uniforms:{t:{value:rt.texture}, s:{value:save.lens || 0}},
  vertexShader:'varying vec2 u; void main(){u=uv; gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform sampler2D t; uniform float s; varying vec2 u;
  void main(){ float e=step(.5,u.x); vec2 p=vec2(u.x*2.-e,u.y)-vec2(.5+(e<.5?s:-s),.5);
    float r=dot(p,p)*4.; vec2 q=.5+p*(1.+.18*r+.08*r*r)*.88;
    if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))) gl_FragColor=vec4(0.,0.,0.,1.);
    else gl_FragColor=texture2D(t,vec2((q.x+e)*.5,q.y));
    #include <colorspace_fragment>
  }`});
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2), lens); quad.frustumCulled = false;
const flatCam = new THREE.Camera();
window.lensNext = () => { const steps = [0,.03,.06,-.06,-.03]; save.lens = steps[(steps.indexOf(save.lens || 0)+1)%5]; lens.uniforms.s.value = save.lens; persist(); };
const peek = new THREE.Mesh(new THREE.PlaneGeometry(.32,.24), new THREE.MeshBasicMaterial({map:new THREE.VideoTexture(video), depthTest:false}));
peek.material.map.colorSpace = THREE.SRGBColorSpace; peek.position.set(0,-.24,-.8); peek.renderOrder = 8; peek.visible = false; cam.add(peek);
function draw() {
  const now = performance.now();
  peek.visible = !remote && video.readyState >= 2 && now - seenAt > 4000;
  const W = Math.floor(innerWidth*renderer.getPixelRatio()), H = Math.floor(innerHeight*renderer.getPixelRatio());
  if (rt.width !== W || rt.height !== H) { rt.setSize(W,H); renderer.setSize(innerWidth, innerHeight); }
  eyes.forEach((e,i) => {
    e.fov = cam.fov; e.aspect = W/2/H; e.updateProjectionMatrix();
    rt.viewport.set(i*W/2,0,W/2,H); rt.scissor.set(i*W/2,0,W/2,H); rt.scissorTest = true;
    renderer.setRenderTarget(rt); renderer.render(scene,e);
  });
  renderer.setRenderTarget(null); renderer.render(quad, flatCam);
}
const progress = (p,t) => { document.getElementById('fill').style.width = p+'%'; document.getElementById('msg').textContent = t; };
const $ = id => document.getElementById(id);
async function openCamera(facing) {
  video.srcObject = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:facing}, width:{ideal:640}, height:{ideal:480}}});
  await video.play();
}
const fail = e => { $('msg').textContent = 'Could not start: ' + e.message + '. Allow the camera, then reopen.'; };
async function playVR() {
  $('menu').style.display = $('hostp').style.display = 'none'; $('msg').textContent = 'Starting VR';
  if (!remote) { await openCamera('environment'); await startTracker(); }
  seenAt = performance.now(); build('lobby'); $('load').remove(); recenter();
  let prev = performance.now();
  renderer.setAnimationLoop(() => {
    const now = performance.now(), dt = THREE.MathUtils.clamp((now-prev)/1000, .001, .04); prev = now;
    look(); track(now,dt); move(dt); if (state === 'game') play(dt); effects(dt); drawHud();
    cam.position.copy(head);
    draw();
  });
}
function hostLink() {
  const code = window.Native?.host();
  $('menu').style.display = 'none'; $('hostp').style.display = 'flex'; $('hostp').append($('play')); $('play').style.display = 'flex';
  if (!code) { $('code').textContent = ''; $('link').textContent = 'Connect both phones to the same Wi-Fi or hotspot, then reopen the app'; return; }
  $('code').textContent = code;
  const wait = setInterval(() => {
    if (!$('load')) return clearInterval(wait);
    readLink(performance.now());
    if (remote) $('link').textContent = 'Hand phone connected. Tap Play in VR';
  }, 100);
}
async function sendHands(facing) {
  const code = $('entry').value.trim(); if (!code) return;
  $('joinp').style.display = 'none'; $('msg').textContent = 'Starting camera';
  await openCamera(facing ? 'user' : 'environment'); video.classList.add('show'); await startTracker();
  sink = list => {
    Native.send(code, JSON.stringify({a: video.videoWidth/video.videoHeight, f: facing, h: list.slice(0,2).map(lm => [0,5,9,17].flatMap(j => [+lm[j].x.toFixed(3), +lm[j].y.toFixed(3)]))}));
    $('msg').textContent = Native.acked() ? `Connected. Hands seen: ${list.length}` : 'Waiting for the VR phone. Check the code and Wi-Fi';
  };
  setInterval(() => track(performance.now(), .04), 40);
}
$('play').onclick = () => playVR().catch(fail);
$('host').onclick = hostLink;
$('join').onclick = () => { $('menu').style.display = 'none'; $('joinp').style.display = 'flex'; };
$('table').onclick = () => sendHands(true).catch(fail);
$('chest').onclick = () => sendHands(false).catch(fail);
$('bar').style.display = 'none'; $('msg').textContent = 'Made for two phones or one'; $('menu').style.display = 'flex';
