import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// Free Solo — procedural first-person cliff environment.
// Touch: drag to look, tap a hold to highlight it. No climbing physics yet.

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xc5d5df);
scene.fog = new THREE.FogExp2(0xc5d5df, 0.008);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 260);
camera.position.set(0, 2.2, 10.5);
scene.add(camera);
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

// Gradient sky dome: warmer near the horizon, cooler overhead.
const skyGeometry = new THREE.SphereGeometry(220, 48, 32);
const skyMaterial = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  vertexShader: `varying vec3 vWorld;
    void main() {
      vec4 world = modelMatrix * vec4(position, 1.0);
      vWorld = normalize(world.xyz - cameraPosition);
      gl_Position = projectionMatrix * viewMatrix * world;
    }`,
  fragmentShader: `varying vec3 vWorld;
    void main() {
      float h = clamp(vWorld.y * 0.5 + 0.5, 0.0, 1.0);
      vec3 horizon = vec3(0.82, 0.78, 0.68);
      vec3 zenith = vec3(0.20, 0.39, 0.57);
      vec3 col = mix(horizon, zenith, smoothstep(0.05, 0.92, h));
      col += vec3(0.10, 0.045, 0.015) * pow(1.0 - h, 5.0);
      gl_FragColor = vec4(col, 1.0);
    }`
});
scene.add(new THREE.Mesh(skyGeometry, skyMaterial));

// Warm sun and soft sky fill.
scene.add(new THREE.HemisphereLight(0xdcecff, 0x59483a, 1.55));
const sun = new THREE.DirectionalLight(0xffc98d, 3.6);
sun.position.set(-22, 32, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -18; sun.shadow.camera.right = 18;
sun.shadow.camera.top = 28; sun.shadow.camera.bottom = -8;
sun.shadow.bias = -0.00025;
scene.add(sun);

// Stable multi-scale noise for rock relief and coloration.
function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return (n - Math.floor(n)) * 2 - 1;
}
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, u), THREE.MathUtils.lerp(c, d, u), v);
}
function rockRelief(x, y) {
  const strata = Math.sin(y * 1.55 + noise(x * 0.3, y * 0.25) * 3.0) * 0.11;
  return noise(x * 0.32, y * 0.29) * 0.72
    + noise(x * 1.05, y * 0.92) * 0.22
    + noise(x * 3.2, y * 2.8) * 0.065 + strata;
}
function faceZ(x, y) { return -2.35 + rockRelief(x, y); }

// Wide, tall, solid cliff. Correct front-face winding makes it visible from the camera.
const cliffWidth = 28, cliffHeight = 38, cols = 132, rows = 176;
const positions = [], colors = [], uvs = [], indices = [];
const rockBase = new THREE.Color(0x756e63);
const rockLight = new THREE.Color(0xa79a83);
const rockDark = new THREE.Color(0x403e39);
for (let iy = 0; iy <= rows; iy++) {
  const y = iy / rows * cliffHeight - 3;
  for (let ix = 0; ix <= cols; ix++) {
    const x = (ix / cols - 0.5) * cliffWidth;
    const relief = rockRelief(x, y);
    positions.push(x, y, -2.35 + relief);
    uvs.push(ix / cols * 7, iy / rows * 10);
    const grain = noise(x * 2.3, y * 2.0) * 0.5 + 0.5;
    const band = Math.sin(y * 1.7 + noise(x * 0.4, y * 0.3) * 2.5) * 0.5 + 0.5;
    const shade = THREE.MathUtils.clamp(0.43 + grain * 0.25 + band * 0.18 + relief * 0.12, 0.18, 0.95);
    const c = rockDark.clone().lerp(rockBase, shade).lerp(rockLight, Math.max(0, relief) * 0.16);
    colors.push(c.r, c.g, c.b);
  }
}
for (let iy = 0; iy < rows; iy++) {
  for (let ix = 0; ix < cols; ix++) {
    const a = iy * (cols + 1) + ix, b = a + 1;
    const c = a + cols + 1, d = c + 1;
    indices.push(a, b, c, b, d, c);
  }
}
const cliffGeometry = new THREE.BufferGeometry();
cliffGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
cliffGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
cliffGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
cliffGeometry.setIndex(indices);
cliffGeometry.computeVertexNormals();
const cliff = new THREE.Mesh(cliffGeometry, new THREE.MeshStandardMaterial({
  vertexColors: true, roughness: 1, metalness: 0, flatShading: true, side: THREE.DoubleSide
}));
cliff.receiveShadow = true;
cliff.castShadow = true;
scene.add(cliff);

// Broken rock seams and shelves follow the cliff surface instead of floating in front of it.
const seamMaterial = new THREE.MeshStandardMaterial({ color: 0x514b43, roughness: 1 });
for (let i = 0; i < 34; i++) {
  const x = -12 + (i * 7.31 % 24);
  const y = -1 + (i * 1.13 % 34);
  const length = 1.2 + (i % 5) * 0.55;
  const seam = new THREE.Mesh(new THREE.BoxGeometry(length, 0.055, 0.12), seamMaterial);
  seam.position.set(x, y, faceZ(x, y) + 0.035);
  seam.rotation.z = Math.sin(i * 1.9) * 0.13;
  seam.castShadow = true;
  scene.add(seam);
}

// Climbing holds are embedded into the wall and aligned to its local relief.
const holdMaterials = [
  new THREE.MeshStandardMaterial({ color: 0x9c7652, roughness: 0.9, emissive: 0x120a04 }),
  new THREE.MeshStandardMaterial({ color: 0x68776b, roughness: 0.95, emissive: 0x080d09 }),
  new THREE.MeshStandardMaterial({ color: 0xb09a78, roughness: 0.92, emissive: 0x100b05 })
];
const holds = [];
for (let i = 0; i < 42; i++) {
  const x = Math.sin(i * 12.9898) * 9.5;
  const y = 0.2 + (i / 42) * 30 + Math.cos(i * 4.2) * 0.65;
  const z = faceZ(x, y);
  const radius = 0.14 + (i % 4) * 0.045;
  const hold = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 1), holdMaterials[i % 3].clone());
  hold.position.set(x, y, z + 0.045);
  hold.scale.set(1.3, 0.78, 0.72);
  hold.rotation.set(i * 0.31, i * 0.7, i * 0.19);
  hold.castShadow = true;
  hold.userData.isHold = true;
  hold.userData.baseColor = hold.material.color.clone();
  holds.push(hold);
  scene.add(hold);
}

// A rocky ledge and distant valley give the lower edge depth.
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(260, 260),
  new THREE.MeshStandardMaterial({ color: 0x6a6859, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -3.1, -32);
ground.receiveShadow = true;
scene.add(ground);

// Natural conifers: tapered trunks, layered irregular foliage, and branch silhouettes.
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x594333, roughness: 1 });
const foliageMats = [
  new THREE.MeshStandardMaterial({ color: 0x344c3e, roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: 0x49634d, roughness: 1 }),
  new THREE.MeshStandardMaterial({ color: 0x60745a, roughness: 1 })
];
function makeTree(x, z, scale, seed) {
  const group = new THREE.Group();
  group.position.set(x, -3.0, z);
  group.scale.setScalar(scale);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 5.2, 7), trunkMat);
  trunk.position.y = 2.3; trunk.castShadow = true; group.add(trunk);
  for (let j = 0; j < 5; j++) {
    const y = 1.25 + j * 0.78;
    const r = 1.65 * (1 - j * 0.14);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(r, 2.7 - j * 0.18, 7, 2), foliageMats[(j + seed) % 3]);
    crown.position.set(Math.sin(seed + j * 2) * 0.16, y, Math.cos(seed * 2 + j) * 0.13);
    crown.rotation.z = Math.sin(seed + j) * 0.055;
    crown.castShadow = true; crown.receiveShadow = true; group.add(crown);
  }
  scene.add(group);
}
for (let i = 0; i < 13; i++) makeTree((i - 6) * 5.5, -24 - (i % 3) * 4, 0.85 + (i % 4) * 0.18, i);

// Distant layered mountain silhouettes softened by atmospheric fog.
const ridgeMats = [0x718078, 0x87938b, 0xa2aaa0].map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }));
for (let i = 0; i < 11; i++) {
  const ridge = new THREE.Mesh(new THREE.ConeGeometry(8 + (i % 3) * 3, 13 + (i % 4) * 2, 7), ridgeMats[i % 3]);
  ridge.position.set((i - 5) * 17, 1, -65 - (i % 4) * 12);
  ridge.rotation.y = i * 0.63;
  scene.add(ridge);
}

// Camera look and touch selection.
let yaw = 0, pitch = -0.04;
let dragging = false, moved = false, lastX = 0, lastY = 0, downX = 0, downY = 0;
const keys = new Set();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let selectedHold = null;
const canvas = renderer.domElement;
canvas.style.touchAction = 'none';

function selectHold(clientX, clientY) {
  pointer.x = (clientX / innerWidth) * 2 - 1;
  pointer.y = -(clientY / innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObjects(holds, false)[0];
  if (selectedHold) {
    selectedHold.material.emissive.setHex(0x000000);
    selectedHold.material.color.copy(selectedHold.userData.baseColor);
    selectedHold.scale.set(1.3, 0.78, 0.72);
  }
  selectedHold = hit ? hit.object : null;
  if (selectedHold) {
    selectedHold.material.emissive.setHex(0x5a3210);
    selectedHold.material.color.lerp(new THREE.Color(0xffd18a), 0.55);
    selectedHold.scale.set(1.55, 0.95, 0.9);
  }
}

canvas.addEventListener('pointerdown', event => {
  if (event.pointerType === 'touch') {
    dragging = true; moved = false;
    lastX = downX = event.clientX; lastY = downY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener('pointermove', event => {
  if (!dragging || event.pointerType !== 'touch') return;
  const dx = event.clientX - lastX, dy = event.clientY - lastY;
  if (Math.hypot(event.clientX - downX, event.clientY - downY) > 8) moved = true;
  yaw -= dx * 0.004;
  pitch -= dy * 0.004;
  lastX = event.clientX; lastY = event.clientY;
});
canvas.addEventListener('pointerup', event => {
  if (dragging && !moved) selectHold(event.clientX, event.clientY);
  dragging = false;
});
canvas.addEventListener('pointercancel', () => dragging = false);

canvas.addEventListener('click', () => {
  if (matchMedia('(pointer: fine)').matches && document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
});
document.addEventListener('mousemove', event => {
  if (document.pointerLockElement === canvas) {
    yaw -= event.movementX * 0.0022;
    pitch -= event.movementY * 0.0022;
  }
});
window.addEventListener('keydown', event => keys.add(event.code));
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());


/* First-person climbing layer: articulated hands, reach checks, stamina and altitude HUD. */
const hud = document.createElement('div');
hud.innerHTML = '<div id="fs-alt">0.0 m</div><div id="fs-stamina"><span>STAMINA</span><i></i></div><div id="fs-status">Tocca una presa vicina per afferrarla</div>';
hud.style.cssText = 'position:fixed;inset:0;pointer-events:none;color:#fff;font:600 12px system-ui;text-shadow:0 2px 8px #000;z-index:4';
document.body.appendChild(hud);
const style = document.createElement('style');
style.textContent = '#fs-alt{position:absolute;right:18px;top:max(14px,env(safe-area-inset-top));font-size:25px}#fs-stamina{position:absolute;left:16px;top:58px;width:125px;font-size:9px;letter-spacing:2px}#fs-stamina i{display:block;height:5px;margin-top:6px;border-radius:8px;background:linear-gradient(90deg,#d7bd80,#f2dfae);width:100%;box-shadow:0 0 6px #000}#fs-status{position:absolute;left:50%;bottom:max(18px,env(safe-area-inset-bottom));transform:translateX(-50%);background:#071018b8;border:1px solid #ffffff44;border-radius:16px;padding:10px 14px;white-space:nowrap}';
document.head.appendChild(style);
const hands = [];
function makeHand(side) {
  const group = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({color:0x986b53,roughness:.82});
  const chalk = new THREE.MeshStandardMaterial({color:0xd9d8cd,roughness:1});
  const palm = new THREE.Mesh(new THREE.SphereGeometry(.19,16,12),skin);
  palm.scale.set(.82,1.2,.55); group.add(palm);
  const chalkPatch = new THREE.Mesh(new THREE.SphereGeometry(.14,12,8),chalk);
  chalkPatch.position.set(0,.12,.02); chalkPatch.scale.set(1.05,.42,.8); group.add(chalkPatch);
  const fingers=[];
  for(let i=0;i<4;i++){
    const finger=new THREE.Group(); const x=(i-1.5)*.085;
    const a=new THREE.Mesh(new THREE.CapsuleGeometry(.035,.12,4,8),skin);
    a.position.set(x,-.20,.005); finger.add(a);
    const b=new THREE.Mesh(new THREE.CapsuleGeometry(.029,.095,4,8),skin);
    b.position.set(x,-.34,.01); finger.add(b);
    finger.position.x=0; group.add(finger); fingers.push(finger);
  }
  const thumb=new THREE.Mesh(new THREE.CapsuleGeometry(.045,.15,4,8),skin);
  thumb.position.set(side*.17,-.16,.015); thumb.rotation.z=side*-.65;group.add(thumb);
  group.position.set(side*.47,-.68,-1.05); group.rotation.x=-.12;
  camera.add(group); hands.push({group,fingers,side});
}
camera.add(new THREE.Group()); makeHand(-1); makeHand(1);
const handLight=new THREE.PointLight(0xffd5a5,.35,2);handLight.position.set(0,-.4,-.7);camera.add(handLight);
let stamina=100, climbing=null, climbProgress=0, climbStartY=camera.position.y, altitude=0, handTremor=0;
const status=hud.querySelector('#fs-status'),bar=hud.querySelector('#fs-stamina i'),alt=hud.querySelector('#fs-alt');
function holdDifficulty(h){const r=h.geometry.parameters?.radius||.2;return r<.19?1.8:r<.25?1.25:.75;}
function attemptClimb(h){
  if(climbing||stamina<8)return;
  const distance=camera.position.distanceTo(h.position);
  if(distance>5.2){status.textContent='Presa troppo lontana';return;}
  climbing=h;climbProgress=0;climbStartY=camera.position.y;
  status.textContent='PRESA · '+(holdDifficulty(h)>1.5?'TACCA DIFFICILE':'PRESA');
}
const baseSelect=selectHold;
selectHold=function(x,y){
  pointer.x=x/innerWidth*2-1;pointer.y=-(y/innerHeight)*2+1;
  raycaster.setFromCamera(pointer,camera);
  const hit=raycaster.intersectObjects(holds,false)[0];
  if(hit){if(selectedHold){selectedHold.material.emissive.setHex(0x000000);selectedHold.material.color.copy(selectedHold.userData.baseColor);}
    selectedHold=hit.object;selectedHold.material.emissive.setHex(0x5a3210);selectedHold.material.color.lerp(new THREE.Color(0xffd18a),.5);attemptClimb(selectedHold);
  }
};

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  if(climbing){climbProgress=Math.min(1,climbProgress+dt*1.25);const ease=climbProgress*climbProgress*(3-2*climbProgress);const rise=Math.max(0,climbing.position.y-camera.position.y+1.15);camera.position.y=THREE.MathUtils.lerp(climbStartY,climbStartY+Math.min(rise,1.15),ease);stamina=Math.max(0,stamina-dt*holdDifficulty(climbing)*7);for(const h of hands){h.group.position.x= h.side*.47 + (h.side===(climbing.position.x<0?-1:1)?-.16*ease:0);h.group.position.y=-.68+.12*ease;}if(climbProgress>=1){climbing=null;status.textContent='Presa raggiunta · cerca la prossima';}}
  else stamina=Math.min(100,stamina+dt*5);
  handTremor=stamina<25?(25-stamina)/25:0;hands.forEach((h,i)=>{h.group.position.x=h.side*.47+Math.sin(performance.now()*.025+i)*handTremor*.025;h.group.position.y=-.68+Math.sin(performance.now()*.018+i*2)*handTremor*.02;h.fingers.forEach(f=>f.rotation.x=handTremor*.12);});bar.style.width=stamina+'%';bar.style.background=stamina<25?'#d06b4d':'linear-gradient(90deg,#d7bd80,#f2dfae)';alt.textContent=(camera.position.y-2.2>0?camera.position.y-2.2:0).toFixed(1)+' m';if(stamina<18)status.textContent='PRESA INSTABILE · riposa';
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const speed = 3.2 * dt;
  if (keys.has('KeyW')) camera.position.addScaledVector(forward, speed);
  if (keys.has('KeyS')) camera.position.addScaledVector(forward, -speed);
  if (keys.has('KeyA')) camera.position.addScaledVector(right, -speed);
  if (keys.has('KeyD')) camera.position.addScaledVector(right, speed);
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, -11, 11);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, 3.0, 16);
  pitch = THREE.MathUtils.clamp(pitch, -1.25, 1.25);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.8));
});