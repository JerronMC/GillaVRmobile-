import * as THREE from './three.module.js';
import {FilesetResolver, HandLandmarker} from './vision_bundle.mjs';
import {MAPS, MODES, SKINS, save, persist, sfx} from './world.js';
const V = (x=0,y=0,z=0) => new THREE.Vector3(x,y,z);
const TEAMS = {Red:0xe5484d, Blue:0x3b82f6, Green:0x46a758, Yellow:0xf5c518};
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setSize(innerWidth, innerHeight); renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x8fc7d8); scene.fog = new THREE.Fog(0x8fc7d8,12,40);
scene.add(new THREE.HemisphereLight(0xffffff,0x35503a,2.2));
const cam = new THREE.PerspectiveCamera(80,1,.03,60); scene.add(cam);
const eyes = [-.032,.032].map(x => { const c = cam.clone(false); c.position.x = x; cam.add(c); return c; });
let world, solids = [], balls = [], bots = [], monster, buttons = [], movers = [], bananas = [], got = 0, beat = 0, map, state = 'lobby', team = 'Red', time = 0;
const head = V(0,1,0), vel = V();

const mat = c => new THREE.MeshLambertMaterial({color:c});
function mesh(geo, color, pos, parent=world) { const m = new THREE.Mesh(geo, mat(color)); m.position.copy(pos); parent.add(m); return m; }
function box(x,y,z,w,h,d,color) {
  mesh(new THREE.BoxGeometry(w,h,d), color, V(x,y,z));
  solids.push(new THREE.Box3(V(x-w/2,y-h/2,z-d/2), V(x+w/2,y+h/2,z+d/2)));
}
const ball = (r,c,p,parent) => mesh(new THREE.SphereGeometry(r,10,8), c, p, parent);
function hand(color, band=0x2b2b2b) { // chunky gorilla hand
  const g = new THREE.Group();
  mesh(new THREE.BoxGeometry(.13,.07,.11), color, V(), g);
  for (let i=0;i<4;i++) mesh(new THREE.CapsuleGeometry(.018,.07,3,6), color, V(-.048+i*.032,0,-.085), g).rotation.x = Math.PI/2;
  mesh(new THREE.CapsuleGeometry(.022,.05,3,6), color, V(.085,0,-.01), g).rotation.z = -.9;
  mesh(new THREE.BoxGeometry(.09,.02,.07), band, V(0,-.04,0), g);
  return g;
}
function gorilla(color, p) {
  const g = new THREE.Group(); g.position.copy(p); world.add(g);
  ball(.28,color,V(0,.45,0),g).scale.set(1.2,1,.9);
  ball(.17,color,V(0,.82,0),g);
  mesh(new THREE.BoxGeometry(.24,.07,.05), 0x1d1d1d, V(0,.86,.15), g); // visor
  g.arms = [-1,1].map(s => { const h = hand(color); h.position.set(s*.42,.1,.1); h.scale.setScalar(1.3); g.add(h); return h; });
  return g;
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
  box(x,.1,z,.36,.2,.3,0x555b66); box(x,.26,z,.24,.12,.2,color);
  const b = {box:solids[solids.length-1], act};
  b.label = label(text, V(x,.55,z-.1)); buttons.push(b); return b;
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
  for (let i=0;i<20;i++) mesh(new THREE.ConeGeometry(2,5+i%4*1.5,6), map.wall, V(Math.sin(i*.314)*(R+5),2,Math.cos(i*.314)*(R+5)));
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
const hands = [0,1].map(() => ({rel:V(), prevRel:V(), pos:V(), n:V(), anchor:null, held:null, seen:false, wait:0, mesh:null}));

// push a sphere out of every solid; returns contact normal or null
function collide(p, r) {
  let n = null;
  for (const b of solids) {
    const c = b.clampPoint(p, V()), d = p.distanceTo(c);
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
function move(dt) {
  const corr = V(); let count = 0, jumped = false;
  for (const h of hands) {
    h.wait -= dt;
    if (!h.seen) { h.anchor = null; h.mesh.visible = false; continue; }
    const target = head.clone().add(h.rel), speed = h.rel.clone().sub(h.prevRel).divideScalar(dt);
    h.prevRel.copy(h.rel);
    if (h.anchor && target.clone().sub(h.anchor).dot(h.n) > .05) h.anchor = null;
    if (!h.anchor) {
      const from = h.mesh.visible ? h.pos.clone() : target.clone(); let n = null, p;
      for (let i=1;i<=6;i++) { p = from.clone().lerp(target, i/6); if ((n = collide(p,.075))) break; }
      h.pos.copy(p);
      if (n && h.wait < 0) {
        const btn = buttons.find(b => b.box === n.box);
        if (btn && speed.y < -.8) { h.wait = .8; sfx('button'); if (btn.act()) return; }
        else if (n.y > .7 && speed.y < -2.2) { vel.y = 4.2; h.wait = .5; jumped = true; sfx('jump'); }
        else { h.anchor = p.clone(); h.n.copy(n); h.box = n.box; }
      }
    }
    if (h.anchor) { h.pos.copy(h.anchor); corr.add(h.anchor).sub(target); count++; }
    // grab and throw
    if (!h.held && h.wait < 0) h.held = balls.find(b => b.position.distanceTo(h.pos) < .2) || null;
    if (h.held) {
      h.held.position.copy(h.pos).y += .1; h.held.v.copy(speed);
      if (speed.length() > 1.8) { h.held.v.multiplyScalar(2); h.held = null; h.wait = .6; }
    }
    h.mesh.position.copy(h.pos); h.mesh.quaternion.copy(cam.quaternion); h.mesh.visible = true;
  }
  if (count && !jumped) { corr.divideScalar(count).clampLength(0,.18); head.add(corr); vel.copy(corr).divideScalar(dt).clampLength(0,4.5); }
  else { vel.y -= 7*dt; head.addScaledVector(vel,dt); }
  collide(head,.2);
  const feet = head.clone(); feet.y -= .5; const before = feet.clone(), n = collide(feet,.18);
  if (n) { head.add(feet.sub(before)); if (n.y > .7 && vel.y < 0) { vel.y = 0; const grip = state === 'game' && map.ice ? .99 : .85; vel.x *= grip; vel.z *= grip; } }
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
      b.position.copy(spot()); got++; save.bananas++; persist(); sfx('coin');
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
    if (hands.some(h => h.seen && h.pos.distanceTo(body) < .42)) { world.remove(b); bots.splice(bots.indexOf(b),1); sfx('tag'); }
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
  if (s === last) return; last = s;
  hx.clearRect(0,0,512,96); hx.fillStyle = '#14342bdd'; hx.fillRect(0,0,512,96);
  hx.fillStyle = '#' + new THREE.Color(state==='lobby' ? 0xffb23e : TEAMS[team]).getHexString(); hx.beginPath(); hx.arc(34,48,16,0,7); hx.fill();
  hx.fillStyle = '#fff'; hx.font = 'bold 26px sans-serif'; hx.fillText(s,62,58); tex.needsUpdate = true;
}
// head tracking
let yaw0 = null;
addEventListener('deviceorientation', e => {
  if (e.alpha === null) return;
  const r = THREE.MathUtils.degToRad;
  cam.quaternion.setFromEuler(new THREE.Euler(r(e.beta), r(e.alpha), -r(e.gamma), 'YXZ'))
    .multiply(new THREE.Quaternion(-Math.SQRT1_2,0,0,Math.SQRT1_2))
    .multiply(new THREE.Quaternion().setFromAxisAngle(V(0,0,1), -r(screen.orientation.angle)));
  if (yaw0 === null) yaw0 = new THREE.Euler().setFromQuaternion(cam.quaternion,'YXZ').y;
  cam.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V(0,1,0), -yaw0));
});
// hand tracking
const video = document.getElementById('cam'); let tracker, seenTime = -1;
function track() {
  if (video.currentTime === seenTime) return; seenTime = video.currentTime;
  const res = tracker.detectForVideo(video, performance.now()), aspect = video.videoWidth/video.videoHeight;
  const got = [false,false];
  res.landmarks.forEach((lm,k) => {
    const i = res.handednesses[k][0].categoryName === 'Left' ? 1 : 0, h = hands[i];
    const size = Math.hypot(lm[9].x-lm[0].x, (lm[9].y-lm[0].y)/aspect);
    const d = THREE.MathUtils.clamp(.075/size, .25, 1);
    const p = V((lm[9].x-.5)*d*2.2, (.5-lm[9].y)*d*2.2, -d*1.3).applyQuaternion(cam.quaternion); p.y -= .28;
    if (h.seen) h.rel.lerp(p,.6); else { h.rel.copy(p); h.prevRel.copy(p); }
    got[i] = true;
  });
  hands.forEach((h,i) => h.seen = got[i]);
}
const progress = (p,t) => { document.getElementById('fill').style.width = p+'%'; document.getElementById('msg').textContent = t; };
async function init() {
  progress(20,'Opening camera');
  video.srcObject = await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment', width:640, height:480}});
  await video.play();
  progress(55,'Loading hand tracking');
  tracker = await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('./wasm'),
    {baseOptions:{modelAssetPath:'./hand.task', delegate:'GPU'}, runningMode:'VIDEO', numHands:2});
  progress(100,'Put your phone in the headset');
  build('lobby');
  setTimeout(() => document.getElementById('load').remove(), 2500);
  let prev = performance.now();
  renderer.setAnimationLoop(now => {
    const dt = THREE.MathUtils.clamp((now-prev)/1000, .001, .04); prev = now;
    track(); move(dt); if (state === 'game') play(dt); drawHud();
    cam.position.copy(head);
    const w = innerWidth/2, h = innerHeight;
    renderer.setScissorTest(true);
    eyes.forEach((e,i) => { e.aspect = w/h; e.updateProjectionMatrix(); renderer.setViewport(i*w,0,w,h); renderer.setScissor(i*w,0,w,h); renderer.render(scene,e); });
  });
}
init().catch(e => progress(0, 'Could not start: ' + e.message + '. Allow the camera, then reopen.'));
