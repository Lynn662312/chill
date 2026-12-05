// Dev-only page: renders each optimized model from several angles so the team
// can identify it before assigning it a purpose in src/config/assets.js.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const grid = document.getElementById('grid');
const params = new URLSearchParams(location.search);
const only = params.get('slug');
const PX = Number(params.get('px') || 320);
if (only) grid.style.gridTemplateColumns = '1fr';
const manifest = await fetch(params.get('manifest') || 'models/optimized/manifest.json').then(r => r.json());
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(PX, PX);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const loader = new GLTFLoader();
const views = [
  ['front +Z', new THREE.Vector3(0, 0, 1)],
  ['right +X', new THREE.Vector3(1, 0, 0)],
  ['top +Y', new THREE.Vector3(0, 1, 0.001)],
  ['3/4', new THREE.Vector3(1, 0.7, 1.2)],
];

for (const [slug, info] of Object.entries(manifest)) {
  if (only && slug !== only) continue;
  const card = document.createElement('div');
  card.className = 'card';
  card.innerHTML = `<h2>${slug}</h2><div class="views"></div><pre></pre>`;
  grid.append(card);
  const gltf = await loader.loadAsync(info.file);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f6f6f1');
  scene.add(new THREE.HemisphereLight('#ffffff', '#888888', 2.2));
  const dl = new THREE.DirectionalLight('#ffffff', 2); dl.position.set(2, 3, 4); scene.add(dl);
  scene.add(gltf.scene);
  scene.add(new THREE.AxesHelper(0.7));
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = size.length() / 2;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  for (const [name, dir] of views) {
    camera.position.copy(center).addScaledVector(dir.clone().normalize(), radius * Number(params.get('dist') || 3.6));
    camera.lookAt(center);
    renderer.render(scene, camera);
    const wrap = document.createElement('div');
    const c = document.createElement('canvas'); c.width = c.height = PX;
    c.getContext('2d').drawImage(renderer.domElement, 0, 0);
    wrap.append(c, Object.assign(document.createElement('span'), { textContent: name }));
    card.querySelector('.views').append(wrap);
  }
  card.querySelector('pre').textContent =
    `source: ${info.source}\nnormalized size (x,y,z): ${size.toArray().map(v => v.toFixed(3)).join(', ')}\n` +
    `tris: ${info.sourceTris ? info.sourceTris.toLocaleString() + ' -> ' : ''}${(info.tris || 0).toLocaleString()}   file: ${((info.bytes || 0) / 1e6).toFixed(2)} MB`;
}
document.body.dataset.ready = '1';
