import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

// Free Solo — initial first-person 3D environment.
// This prototype contains scenery and camera controls only.

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bbbd2);
scene.fog = new THREE.Fog(0x9bbbd2, 32, 115);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 180);
camera.position.set(0, 2.1, 11);
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

// Sky dome.
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(140, 32, 20),
  new THREE.MeshBasicMaterial({ color: 0x9bbbd2, side: THREE.BackSide, fog: false })
);
scene.add(sky);

// Sunlight and ambient fill.
scene.add(new THREE.HemisphereLight(0xd9edff, 0x514638, 2.0));
const sun = new THREE.DirectionalLight(0xffdfbd, 3.0);
sun.position.set(-18, 26, 16);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -20;
sun.shadow.camera.right = 20;
sun.shadow.camera.top = 24;
sun.shadow.camera.bottom = -12;
sun.shadow.bias = -0.0003;
scene.add(sun);

// Deterministic layered noise for a rugged rock surface.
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
function rockOffset(x, y) {
  return noise(x * 0.42, y * 0.38) * 0.34
    + noise(x * 1.25, y * 1.05) * 0.14
    + noise(x * 3.8, y * 3.2) * 0.045;
}

// Large vertical cliff mesh with uneven relief.
const cliffWidth = 24, cliffHeight = 29, cols = 96, rows = 116;
const vertices = [], uvs = [], indices = [];
for (let iy = 0; iy <= rows; iy++) {
  const y = (iy / rows) * cliffHeight - 2;
  for (let ix = 0; ix <= cols; ix++) {
    const x = (ix / cols - 0.5) * cliffWidth;
    vertices.push(x, y, -2.2 + rockOffset(x, y));
    uvs.push(ix / cols * 5, iy / rows * 6);
  }
}
for (let iy = 0; iy < rows; iy++) {
  for (let ix = 0; ix < cols; ix++) {
    const a = iy * (cols + 1) + ix;
    const b = a + 1, c = a + cols + 1, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
}
const cliffGeometry = new THREE.BufferGeometry();
cliffGeometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
cliffGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
cliffGeometry.setIndex(indices);
cliffGeometry.computeVertexNormals();
const rockMaterial = new THREE.MeshStandardMaterial({
  color: 0x827b70, roughness: 1, metalness: 0,
  flatShading: true
});
const cliff = new THREE.Mesh(cliffGeometry, rockMaterial);
cliff.receiveShadow = true;
cliff.castShadow = true;
scene.add(cliff);

// Rock strata and fractured ledges add readable scale to the wall.
const ledgeMaterial = new THREE.MeshStandardMaterial({ color: 0x625e57, roughness: 1 });
for (let i = 0; i < 17; i++) {
  const y = -1 + i * 1.55;
  const x = Math.sin(i * 2.13) * 5.2;
  const length = 2.0 + (i % 4) * 0.65;
  const ledge = new THREE.Mesh(
    new THREE.BoxGeometry(length, 0.12 + (i % 3) * 0.04, 0.42),
    ledgeMaterial
  );
  ledge.position.set(x, y, -2.35 + rockOffset(x, y) - 0.12);
  ledge.rotation.z = Math.sin(i * 1.7) * 0.12;
  ledge.castShadow = true;
  ledge.receiveShadow = true;
  scene.add(ledge);
}

// Visible climbing holds, irregularly distributed across the face.
// These are visual props only; no grabbing or climbing mechanics yet.
const holdMaterials = [
  new THREE.MeshStandardMaterial({ color: 0x9b8064, roughness: 0.92 }),
  new THREE.MeshStandardMaterial({ color: 0x6d7569, roughness: 0.95 }),
  new THREE.MeshStandardMaterial({ color: 0xa18b70, roughness: 0.9 })
];
for (let i = 0; i < 34; i++) {
  const x = Math.sin(i * 12.9898) * 7.6;
  const y = 0.3 + (i / 34) * 22 + Math.cos(i * 4.2) * 0.55;
  const z = -2.2 + rockOffset(x, y) + 0.08;
  const radius = 0.13 + (i % 4) * 0.045;
  const hold = new THREE.Mesh(
    new THREE.DodecahedronGeometry(radius, 1),
    holdMaterials[i % holdMaterials.length]
  );
  hold.position.set(x, y, z);
  hold.scale.set(1.25, 0.72, 0.7);
  hold.rotation.set(i * 0.31, i * 0.7, i * 0.19);
  hold.castShadow = true;
  hold.receiveShadow = true;
  scene.add(hold);
}

// Ground plane and distant terrain silhouettes.
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(220, 220),
  new THREE.MeshStandardMaterial({ color: 0x55594e, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -2.05;
ground.position.z = -25;
ground.receiveShadow = true;
scene.add(ground);

const ridgeMaterial = new THREE.MeshStandardMaterial({ color: 0x68776f, roughness: 1 });
for (let i = 0; i < 9; i++) {
  const ridge = new THREE.Mesh(
    new THREE.ConeGeometry(7 + (i % 3) * 2, 12 + (i % 4) * 2, 5),
    ridgeMaterial
  );
  ridge.position.set((i - 4) * 15, 2, -48 - (i % 3) * 9);
  ridge.rotation.y = i * 0.8;
  scene.add(ridge);
}

// First-person look controls: pointer lock on desktop, drag on touch.
let yaw = 0, pitch = -0.04;
let dragging = false, lastX = 0, lastY = 0;
const keys = new Set();
const canvas = renderer.domElement;

canvas.addEventListener('click', () => {
  if (matchMedia('(pointer: fine)').matches && document.pointerLockElement !== canvas) {
    canvas.requestPointerLock?.();
  }
});
document.addEventListener('mousemove', (event) => {
  if (document.pointerLockElement === canvas) {
    yaw -= event.movementX * 0.0022;
    pitch -= event.movementY * 0.0022;
  }
});
canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'touch') {
    dragging = true; lastX = event.clientX; lastY = event.clientY;
    canvas.setPointerCapture(event.pointerId);
  }
});
canvas.addEventListener('pointermove', (event) => {
  if (!dragging || event.pointerType !== 'touch') return;
  yaw -= (event.clientX - lastX) * 0.004;
  pitch -= (event.clientY - lastY) * 0.004;
  lastX = event.clientX; lastY = event.clientY;
});
canvas.addEventListener('pointerup', () => dragging = false);
canvas.addEventListener('pointercancel', () => dragging = false);
window.addEventListener('keydown', (event) => keys.add(event.code));
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const speed = 4.0 * dt;
  if (keys.has('KeyW')) camera.position.addScaledVector(forward, speed);
  if (keys.has('KeyS')) camera.position.addScaledVector(forward, -speed);
  if (keys.has('KeyA')) camera.position.addScaledVector(right, -speed);
  if (keys.has('KeyD')) camera.position.addScaledVector(right, speed);
  camera.position.x = THREE.MathUtils.clamp(camera.position.x, -10, 10);
  camera.position.z = THREE.MathUtils.clamp(camera.position.z, 3.5, 16);
  pitch = THREE.MathUtils.clamp(pitch, -1.25, 1.25);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
});