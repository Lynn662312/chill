// The shared BeliFlow floor, furnished for the storyboard's sales shift.
import * as THREE from 'three';
import { layout } from '../../src/config/layout.js';
import { buildArchitecture } from '../../src/world/architecture.js';
import { createMaterials } from '../../src/world/materials.js';
import { createPlaceholderFactory } from '../../src/world/placeholders.js';
import { AssetLibrary } from '../../src/world/assetLibrary.js';
import { salesFloorAssets, salesFloorObjects } from './assets.js';

export function buildSalesFloor(scene, renderer, collision) {
  scene.background = new THREE.Color('#dfe6e8');
  scene.environmentIntensity = 0.55;
  scene.add(new THREE.HemisphereLight('#fffdf6', '#b9b2a4', 1.25));
  const sun = new THREE.DirectionalLight('#fff4e2', 1.7);
  sun.position.set(6, 14, 5);
  sun.castShadow = renderer.shadowMap.enabled;
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -14, near: 1, far: 40 });
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const materials = createMaterials();
  const architecture = buildArchitecture({ layout, materials, collision });
  scene.add(architecture.group);
  const placeholders = createPlaceholderFactory(materials, layout);
  const library = new AssetLibrary({ registry: salesFloorAssets, baseUrl: new URL('./', document.baseURI).href,
    placeholders, maxAnisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()) });
  let disposed = false;
  const objects = salesFloorObjects;

  const ready = library.preload(objects.map(item => item.asset)).then(report => {
    if (disposed) { library.dispose(); return []; }
    for (const { id, asset, position, rotationY = 0 } of objects) {
      const { object, footprint } = library.instantiate(asset);
      object.name = id;
      object.position.fromArray(position);
      object.rotation.y = THREE.MathUtils.degToRad(rotationY);
      scene.add(object);
      if (footprint) collision.addFootprint({ x: position[0], z: position[2], rotationY: object.rotation.y, ...footprint, id });
    }
    renderer.shadowMap.needsUpdate = true;
    return Object.values(report).filter(entry => entry.file && entry.source !== 'glb').map(entry => entry.file);
  });
  return {
    ready,
    dispose() {
      disposed = true;
      architecture.dispose();
      placeholders.dispose();
      library.dispose();
      materials.dispose();
    },
  };
}
