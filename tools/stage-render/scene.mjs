// 舞台背景离屏渲染：Three.js 场景（CC0 模型 + 重新打光/调色）→ 1920×1080 WebP。
// 由 tools/stage-render/render.mjs 通过 Playwright 驱动；不进入产品运行时。
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const W = 1920, H = 1080;
const MODEL_NAMES = ['theater-stage', 'stage-curtain', 'cinema-seat', 'spotlight', 'stage-light', 'stage-truss', 'red-carpet', 'clapperboard', 'director-chair', 'podium', 'movie-camera', 'light-stand'];

export const STAGE_THEMES = {
  'bright-stage': {
    name: '明亮舞台',
    top: '#303a78', bottom: '#141b40', glow: '#4a58bd',
    floor: '#1b1c48', floorMetal: 0.5, floorRough: 0.34,
    hue: 205, sat: 0.55, bright: 1.08, contrast: 1.0,
    seatHue: 238, seatSat: 1.45, seatBright: 1.22, seatTint: '#9b93ff', seatEmissive: 0.22,
    curtainHue: 214, curtainSat: 0.35, curtainBright: 1.32, curtainTint: '#eef4ff', stageTint: '#c9d6ff',
    trussTint: '#c3cdf4',
    key: '#f2f5ff', keyIntensity: 180, fill: '#8fa4ff', rim: '#d3dbff',
    hemi: 0.74, fillScale: 0.6, rimScale: 0.64,
    sideLights: true, seatWash: 82,
    vignetteScale: 0.5,
    // 侧墙/侧席补光：加色叠在底板边缘，模拟两侧面光（左蓝紫、右冷灰）
    sideWash: { left: [8, 55, 50, 0.42], right: [180, 155, 48, 0.56], radius: 0.46 },
    beam: '#cfe0ff', beamOpacity: 0.18,
    floorGlow: '#6c7bf0',
    confetti: ['#ffd36e', '#7f9cff', '#ffffff', '#ff7ab8', '#9d7bff'],
    stars: 0, bloom: 0.26,
  },
  'neon-night': {
    name: '霓虹夜',
    top: '#1c0f45', bottom: '#05030f', glow: '#55147a',
    floor: '#0c0820', floorMetal: 0.68, floorRough: 0.23,
    hue: 248, sat: 1.2, bright: 0.9, contrast: 1.05,
    seatHue: 250, seatSat: 1.45, seatBright: 1.02, seatTint: '#8877ff',
    curtainHue: 268, curtainSat: 1.2, curtainBright: 0.95, curtainTint: '#c4a8ff', stageTint: '#9d8cff',
    trussTint: '#929dd2',
    key: '#dfe6ff', keyIntensity: 200, fill: '#ff3bb0', rim: '#40e8ff',
    beam: '#ff4fd0', beamOpacity: 0.2, beam2: '#3fd8ff',
    floorGlow: '#e02a9a',
    confetti: ['#ff4fd0', '#3fd8ff', '#ffffff', '#9b5cff'],
    stars: 0, bloom: 0.55,
  },
  'starry-mono': {
    name: '星空单色',
    top: '#111834', bottom: '#03040c', glow: '#1d2c5e',
    floor: '#0a0e20', floorMetal: 0.55, floorRough: 0.34,
    hue: 210, sat: 0.3, bright: 0.96, contrast: 1.03,
    seatHue: 215, seatSat: 0.4, seatBright: 1.02, seatTint: '#a4b2de',
    curtainHue: 210, curtainSat: 0.2, curtainBright: 1.05, curtainTint: '#dbe4ff', stageTint: '#c4cff2',
    trussTint: '#a3aed0',
    key: '#e6eeff', keyIntensity: 220, fill: '#566bb4', rim: '#9fb2f0',
    beam: '#c6d4ff', beamOpacity: 0.13,
    floorGlow: '#3e5cae',
    confetti: ['#ffffff', '#b9c8ff', '#7f8fbf', '#dfe8ff'],
    stars: 900, bloom: 0.3,
  },
};

const canvas = document.getElementById('cv');
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance',
});
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const camera = new THREE.PerspectiveCamera(39, W / H, 0.1, 240);
camera.position.set(0, 5.2, 24);
camera.lookAt(0, 4.6, -6);

const loader = new GLTFLoader();
const modelCache = new Map();
function loadModel(name) {
  if (!modelCache.has(name)) {
    modelCache.set(name, loader.loadAsync(`/tools/stage-render/models/${name}.glb`).then(g => g.scene));
  }
  return modelCache.get(name);
}

const texCache = new Map();
/** 贴图重调色：灰度化后按主题色 multiply（保留明暗细节，去掉原贴图的暖色/杂色）。 */
function filteredTexture(srcTex, key, opt) {
  const id = (srcTex.uuid || '') + '|' + key;
  if (texCache.has(id)) return texCache.get(id);
  const img = srcTex.image;
  if (!img) return srcTex;
  const w = img.width || img.videoWidth || 1024;
  const h = img.height || img.videoHeight || 1024;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const gray = opt.tint ? 1 : (opt.sat == null ? 1 : opt.sat);
  g.filter = `grayscale(${gray}) brightness(${opt.bright == null ? 1 : opt.bright}) contrast(${opt.contrast == null ? 1 : opt.contrast}) saturate(${opt.tint ? 1 : (opt.sat == null ? 1 : opt.sat)})`;
  try { g.drawImage(img, 0, 0, w, h); } catch (e) { return srcTex; }
  if (opt.tint) {
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = opt.tint;
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
    if (opt.wash) {
      g.globalAlpha = 0.16;
      g.fillStyle = opt.wash;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = srcTex.flipY;
  tex.wrapS = srcTex.wrapS;
  tex.wrapT = srcTex.wrapT;
  tex.repeat.copy(srcTex.repeat);
  tex.offset.copy(srcTex.offset);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  texCache.set(id, tex);
  return tex;
}

function applyLook(root, theme, kind) {
  const tinted = kind === 'stage' || kind === 'curtain' || kind === 'seat';
  root.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    o.material = mats.map(src => {
      if (!src) return src;
      const m = src.clone();
      if (m.map && tinted) {
        const tint = kind === 'seat' ? theme.seatTint : kind === 'curtain' ? theme.curtainTint : theme.stageTint;
        const bright = kind === 'seat' ? theme.seatBright : kind === 'curtain' ? theme.curtainBright : theme.bright;
        m.map = filteredTexture(src.map, kind + ':' + tint + ':' + bright, {
          tint, bright, contrast: theme.contrast,
          wash: kind === 'stage' ? theme.glow : null,
        });
        m.color = new THREE.Color('#ffffff');
      } else if (kind === 'seat') {
        m.color = new THREE.Color(theme.seatTint);
      } else if (kind === 'curtain') {
        m.color = new THREE.Color(theme.curtainTint);
      } else if (kind === 'truss') {
        m.color = new THREE.Color(theme.trussTint);
      } else {
        m.color = new THREE.Color('#ffffff');
      }
      if (kind === 'seat') {
        m.emissive = new THREE.Color(theme.seatTint).multiplyScalar(theme.seatEmissive == null ? 0.16 : theme.seatEmissive);
        m.emissiveIntensity = 1;
      }
      m.roughness = Math.min(1, (m.roughness == null ? 0.8 : m.roughness) * 0.95 + 0.05);
      m.metalness = Math.min(1, (m.metalness || 0) + (kind === 'truss' ? 0.45 : 0.02));
      m.needsUpdate = true;
      return m;
    });
    if (o.material.length === 1) o.material = o.material[0];
  });
}

function normalize(root, targetWidth) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const s = targetWidth / Math.max(1e-6, size.x);
  root.scale.multiplyScalar(s);
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

function placeAt(root, { x = 0, y = 0, z = 0, rotY = 0 }) {
  root.rotation.y = rotY;
  root.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(root);
  const c = b.getCenter(new THREE.Vector3());
  root.position.x += x - c.x;
  root.position.z += z - c.z;
  root.position.y += y - b.min.y;
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

function gradientBackdrop(theme) {
  const geo = new THREE.PlaneGeometry(160, 90);
  const mat = new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Color(theme.top) },
      bottom: { value: new THREE.Color(theme.bottom) },
      glow: { value: new THREE.Color(theme.glow) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `
      varying vec2 vUv; uniform vec3 top; uniform vec3 bottom; uniform vec3 glow;
      void main(){
        vec3 col = mix(bottom, top, smoothstep(0.0, 1.0, vUv.y));
        float d = distance(vUv, vec2(0.5, 0.52));
        col += glow * smoothstep(0.62, 0.0, d) * 0.55;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 20, -42);
  return mesh;
}

function makeStars(count, radius = 60) {
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 26 + Math.random() * radius;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = 8 + Math.random() * 40;
    pos[i * 3 + 2] = -30 - Math.random() * 12;
    c.setHSL(0.58 + Math.random() * 0.08, 0.15, 0.75 + Math.random() * 0.25);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({
    size: 0.16, vertexColors: true, transparent: true, opacity: 0.9,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
}

function makeConfetti(theme, count = 220) {
  const geo = new THREE.PlaneGeometry(0.16, 0.1);
  const mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  const colors = theme.confetti.map(c => new THREE.Color(c));
  for (let i = 0; i < count; i++) {
    dummy.position.set((Math.random() - 0.5) * 34, 1 + Math.random() * 17, -6 + Math.random() * 18);
    dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    const s = 0.65 + Math.random() * 0.9;
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, colors[i % colors.length]);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

function makeDust(count = 420) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 40;
    pos[i * 3 + 1] = Math.random() * 16;
    pos[i * 3 + 2] = -10 + Math.random() * 22;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({
    color: 0xcdd8ff, size: 0.055, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
}


function makeMedal(theme, pos) {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa4d8, metalness: 0.7, roughness: 0.3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.7, 12), poleMat);
  pole.position.y = 1.35;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.12, 20), poleMat);
  base.position.y = 0.06;
  const discMat = new THREE.MeshStandardMaterial({
    color: 0xf2c14e, metalness: 0.85, roughness: 0.24,
    emissive: new THREE.Color(0x7a5710), emissiveIntensity: 0.35,
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.075, 32), discMat);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = 2.55;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.045, 12, 36), discMat);
  rim.position.set(0, 2.55, 0.05);
  const star = new THREE.Mesh(new THREE.CircleGeometry(0.2, 5), new THREE.MeshBasicMaterial({ color: 0xffe7a0 }));
  star.position.set(0, 2.55, 0.091);
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0x4f6ef2, roughness: 0.7, side: THREE.DoubleSide });
  const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.7), ribbonMat);
  ribbon.position.set(0, 3.12, 0);
  ribbon.rotation.x = 0.15;
  g.add(pole, base, disc, rim, star, ribbon);
  g.position.set(pos.x, pos.y, pos.z);
  g.rotation.y = 0.35;
  return g;
}

function makeBeam(color, opacity, x, z, rotZ, len = 18, radius = 3.2) {
  // 倒锥形光柱：顶部灯口收窄、底部散开；沿高度衰减 + 边缘柔化。
  const geo = new THREE.ConeGeometry(radius, len, 40, 1, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){ vUv=uv; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform vec3 uColor; uniform float uOpacity;
      void main(){
        float edge = pow(abs(dot(normalize(vN), normalize(vV))), 0.55);
        float fade = mix(0.18, 1.0, smoothstep(0.0, 0.92, vUv.y));
        gl_FragColor = vec4(uColor, uOpacity * fade * edge * 0.55);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, len / 2 + 0.2, z);
  m.rotation.z = rotZ;
  m.renderOrder = 5;
  return m;
}

async function buildScene(themeId) {
  const theme = STAGE_THEMES[themeId];
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(new THREE.Color(theme.bottom).getHex(), 0.012);
  const base = new THREE.Group();
  const fx = new THREE.Group();
  scene.add(base, fx);

  base.add(gradientBackdrop(theme));
  if (theme.stars) base.add(makeStars(theme.stars));

  // 地面
  const floorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(theme.floor), metalness: theme.floorMetal, roughness: theme.floorRough,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 90), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 2);
  floor.receiveShadow = true;
  base.add(floor);

  // 地面光池（加色）
  const pool = new THREE.Mesh(
    new THREE.CircleGeometry(13, 48),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(theme.floorGlow), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(0, 0.02, 1.5);
  base.add(pool);

  const [stageSrc, curtainSrc, seatSrc, spotSrc, stageLightSrc, trussSrc, carpetSrc,
    clapperSrc, chairSrc, podiumSrc, cameraSrc, standSrc] = await Promise.all(MODEL_NAMES.map(loadModel));

  // 主舞台
  const stage = stageSrc.clone(true);
  applyLook(stage, theme, 'stage');
  normalize(stage, 20);
  placeAt(stage, { x: 0, y: 0, z: -10 });
  base.add(stage);

  // 红毯 → 深蓝/品红跑道
  const carpet = carpetSrc.clone(true);
  applyLook(carpet, theme, 'stage');
  normalize(carpet, 8);
  placeAt(carpet, { x: 0, y: 0.01, z: 9, rotY: 0 });
  base.add(carpet);

  // 左右幕布
  const curtains = [];
  for (const side of [-1, 1]) {
    const c = curtainSrc.clone(true);
    applyLook(c, theme, 'curtain');
    normalize(c, 7);
    placeAt(c, { x: side * 11.6, y: 0, z: -4.5, rotY: side * 0.28 });
    base.add(c);
    curtains.push(c);
  }

  // 灯架：按节拼接，避免整体横向拉伸把桁架管件拉粗
  for (let i = -2; i <= 2; i++) {
    const truss = trussSrc.clone(true);
    applyLook(truss, theme, 'truss');
    normalize(truss, 4.6);
    placeAt(truss, { x: i * 4.4, y: 11.2, z: -4 });
    base.add(truss);
  }

  // 灯具
  for (const side of [-1, 1]) {
    const spot = spotSrc.clone(true);
    applyLook(spot, theme, 'truss');
    normalize(spot, 1.1);
    placeAt(spot, { x: side * 4.6, y: 11.4, z: -3.6, rotY: side * 0.5 });
    base.add(spot);
    const sl = stageLightSrc.clone(true);
    applyLook(sl, theme, 'truss');
    normalize(sl, 1.25);
    placeAt(sl, { x: side * 8.6, y: 11.4, z: -3.8, rotY: side * 0.8 });
    base.add(sl);
  }

  // 座椅：3 排，蓝紫染色
  const seatProto = seatSrc.clone(true);
  applyLook(seatProto, theme, 'seat');
  normalize(seatProto, 2.4);
  const seatRows = [
    { z: 10.5, y: 0, n: 9, spread: 2.0, scale: 1.05 },
    { z: 13.4, y: 0, n: 11, spread: 1.95, scale: 1.22 },
    { z: 16.6, y: 0, n: 13, spread: 1.9, scale: 1.42 },
  ];
  for (const row of seatRows) {
    for (let i = 0; i < row.n; i++) {
      const s = seatProto.clone(true);
      s.scale.multiplyScalar(row.scale);
      s.rotation.y = Math.PI;
      s.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(s);
      const c = b.getCenter(new THREE.Vector3());
      s.position.x += (i - (row.n - 1) / 2) * row.spread - c.x;
      s.position.z += row.z - c.z;
      s.position.y += row.y - b.min.y;
      base.add(s);
    }
  }


  // 两侧道具：导演椅、灯架、讲台+场记板、摄影机、奖牌（增强明亮剧场的细节与纵深）
  const chair = chairSrc.clone(true);
  applyLook(chair, theme, 'truss');
  normalize(chair, 1.3);
  placeAt(chair, { x: -10.4, y: 0, z: 6.5, rotY: 0.55 });
  base.add(chair);

  const stand = standSrc.clone(true);
  applyLook(stand, theme, 'truss');
  normalize(stand, 1.5);
  placeAt(stand, { x: -10.9, y: 0, z: 7.6, rotY: 0.3 });
  base.add(stand);
  const standLamp = spotSrc.clone(true);
  applyLook(standLamp, theme, 'truss');
  normalize(standLamp, 0.9);
  placeAt(standLamp, { x: -10.9, y: 2.95, z: 7.6, rotY: 0.6 });
  base.add(standLamp);

  const podium = podiumSrc.clone(true);
  applyLook(podium, theme, 'truss');
  normalize(podium, 0.95);
  placeAt(podium, { x: 10.6, y: 0, z: 5.2, rotY: -0.4 });
  base.add(podium);

  const clap = clapperSrc.clone(true);
  applyLook(clap, theme, 'truss');
  normalize(clap, 1.1);
  clap.rotation.x = -0.85;
  placeAt(clap, { x: 10.6, y: 2.02, z: 5.2, rotY: -0.2 });
  base.add(clap);

  const cameraProp = cameraSrc.clone(true);
  applyLook(cameraProp, theme, 'truss');
  normalize(cameraProp, 1.15);
  placeAt(cameraProp, { x: 10.9, y: 0, z: 7.2, rotY: -0.85 });
  base.add(cameraProp);

  base.add(makeMedal(theme, { x: -11.2, y: 0, z: 5.2 }));

  // 灯光
  scene.add(new THREE.HemisphereLight(new THREE.Color(theme.top), new THREE.Color(theme.floor), theme.hemi == null ? 0.68 : theme.hemi));
  const key = new THREE.SpotLight(new THREE.Color(theme.key), theme.keyIntensity, 90, 0.62, 0.55, 1.2);
  key.position.set(0, 15, 10);
  key.target.position.set(0, 0, -6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0002;
  scene.add(key, key.target);
  const fill = new THREE.SpotLight(new THREE.Color(theme.fill), theme.keyIntensity * (theme.fillScale == null ? 0.55 : theme.fillScale), 80, 0.9, 0.9, 1.4);
  fill.position.set(-12, 9, 6);
  fill.target.position.set(0, 2, -6);
  scene.add(fill, fill.target);
  const rim = new THREE.SpotLight(new THREE.Color(theme.rim), theme.keyIntensity * (theme.rimScale == null ? 0.6 : theme.rimScale), 80, 0.9, 0.9, 1.4);
  rim.position.set(13, 10, 4);
  rim.target.position.set(0, 2, -6);
  scene.add(rim, rim.target);
  const front = new THREE.DirectionalLight(new THREE.Color('#c8d4ff'), 1.25);
  front.position.set(0, 7, 26);
  front.target.position.set(0, 2, 2);
  scene.add(front, front.target);
  const seatWash = new THREE.PointLight(new THREE.Color(theme.seatTint), theme.seatWash == null ? 60 : theme.seatWash, 28, 1.6);
  seatWash.position.set(0, 3.4, 16);
  scene.add(seatWash);

  // 两侧面光：打亮侧墙、座椅与道具轮廓（明亮舞台专用；不影响霓虹/星空）
  if (theme.sideLights) {
    const sideKey = (color, intensity, x) => {
      const l = new THREE.SpotLight(new THREE.Color(color), intensity, 60, 0.56, 0.9, 1.3);
      l.position.set(x, 8.5, 10);
      l.target.position.set(x * 0.94, 3.4, -2);
      scene.add(l, l.target);
      return l;
    };
    sideKey('#5c7bff', 110, -16);
    sideKey('#f0f0fa', 95, 16);
    const leftSeat = new THREE.PointLight(new THREE.Color('#7d8cff'), 45, 22, 1.5);
    leftSeat.position.set(-11, 3.2, 13);
    scene.add(leftSeat);
    const rightSeat = new THREE.PointLight(new THREE.Color('#d9d8e8'), 36, 22, 1.5);
    rightSeat.position.set(11, 3.2, 13);
    scene.add(rightSeat);
  }

  // 光效层（透明叠加）
  fx.add(makeBeam(new THREE.Color(theme.beam), theme.beamOpacity, -5.6, -1.5, 0.1));
  fx.add(makeBeam(new THREE.Color(theme.beam2 || theme.beam), theme.beamOpacity * 0.9, 5.6, -1.5, -0.1));
  fx.add(makeBeam(new THREE.Color(theme.rim), theme.beamOpacity * 0.55, -9.2, -2.5, 0.24, 16));
  fx.add(makeBeam(new THREE.Color(theme.fill), theme.beamOpacity * 0.55, 9.2, -2.5, -0.24, 16));
  fx.add(makeConfetti(theme));
  fx.add(makeDust());

  return { scene, base, fx, theme };
}

const vignette = document.createElement('canvas');
vignette.width = W; vignette.height = H;
{
  const g = vignette.getContext('2d');
  const grad = g.createRadialGradient(W / 2, H * 0.46, H * 0.2, W / 2, H * 0.5, H * 0.92);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(0.66, 'rgba(0,0,0,0.07)');
  grad.addColorStop(1, 'rgba(0,0,0,0.44)');
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
}

const grain = document.createElement('canvas');
grain.width = 480; grain.height = 270;
{
  const g = grain.getContext('2d');
  const img = g.createImageData(grain.width, grain.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 120 + Math.random() * 135;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 18;
  }
  g.putImageData(img, 0, 0);
}

const out = document.createElement('canvas');
out.width = W; out.height = H;
const outCtx = out.getContext('2d');

let composer = null;
function ensureComposer(scene, strength) {
  // 每个主题的场景不同：必须重建 composer 的 RenderPass，否则会渲染上一个主题的场景。
  composer = new EffectComposer(renderer);
  composer.setSize(W, H);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), strength, 0.72, 0.74);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
}

function renderBase(built) {
  built.fx.visible = false;
  renderer.setClearColor(0x05050c, 1);
  ensureComposer(built.scene, built.theme.bloom);
  composer.render();
  outCtx.clearRect(0, 0, W, H);
  outCtx.drawImage(renderer.domElement, 0, 0, W, H);
  // 关注度低的主题减弱边缘压暗；明亮舞台需要保留两侧亮度
  outCtx.globalAlpha = built.theme.vignetteScale == null ? 1 : built.theme.vignetteScale;
  outCtx.drawImage(vignette, 0, 0);
  outCtx.globalAlpha = 1;
  const wash = built.theme.sideWash;
  if (wash) {
    // 两侧面光：加色渐变，保留原有纹理明暗；左蓝紫、右冷灰，向画面中心衰减
    const radius = Math.round(W * (wash.radius || 0.58));
    const addWash = (rgb, cx) => {
      const g = outCtx.createRadialGradient(cx, H * 0.5, 0, cx, H * 0.5, radius);
      const [r, gg, b, a] = rgb;
      g.addColorStop(0, `rgba(${r},${gg},${b},${a})`);
      g.addColorStop(0.55, `rgba(${r},${gg},${b},${a * 0.55})`);
      g.addColorStop(1, `rgba(${r},${gg},${b},0)`);
      outCtx.save();
      outCtx.globalCompositeOperation = 'lighter';
      outCtx.fillStyle = g;
      outCtx.fillRect(0, 0, W, H);
      outCtx.restore();
    };
    addWash(wash.left, 0);
    addWash(wash.right, W);
  }
  outCtx.globalAlpha = 0.5;
  outCtx.drawImage(grain, 0, 0, W, H);
  outCtx.globalAlpha = 1;
  return out.toDataURL('image/webp', 0.92);
}

function renderFx(built) {
  built.base.visible = false;
  built.fx.visible = true;
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(built.scene, camera);
  outCtx.clearRect(0, 0, W, H);
  outCtx.drawImage(renderer.domElement, 0, 0, W, H);
  return out.toDataURL('image/webp', 0.92);
}

async function probe() {
  const result = {};
  for (const name of MODEL_NAMES) {
    const src = await loadModel(name);
    const o = src.clone(true);
    o.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(o);
    const size = b.getSize(new THREE.Vector3());
    const center = b.getCenter(new THREE.Vector3());
    const mats = [];
    o.traverse(m => { if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => mats.push(x.name)); });
    result[name] = {
      size: size.toArray().map(v => +v.toFixed(3)),
      center: center.toArray().map(v => +v.toFixed(3)),
      minY: +b.min.y.toFixed(3),
      materials: [...new Set(mats)],
    };
  }
  return result;
}

const builtCache = new Map();
async function getBuilt(themeId) {
  if (!builtCache.has(themeId)) builtCache.set(themeId, await buildScene(themeId));
  return builtCache.get(themeId);
}

window.StageRender = {
  probe,
  async render(themeId) {
    const built = await getBuilt(themeId);
    built.base.visible = true;
    built.fx.visible = true;
    const base = renderBase(built);
    const fx = renderFx(built);
    return { base, fx };
  },
  async screenshot(themeId) {
    const built = await getBuilt(themeId);
    built.base.visible = true;
    built.fx.visible = true;
    built.fx.visible = false;
    renderer.setClearColor(0x05050c, 1);
    ensureComposer(built.scene, built.theme.bloom);
    composer.render();
    return true;
  },
  themes: Object.keys(STAGE_THEMES),
};

window.__stageReady = Promise.all(MODEL_NAMES.map(loadModel)).then(() => true);
