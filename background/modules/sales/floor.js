// Place the Sales demo's furniture and supplied Hi3D assets on its authored floor plan.
import * as THREE from 'three';
import { salesFloorAssets, salesFloorObjects } from './assets.js';

export function furnishSales(scene, models, collision) {
  for (const item of salesFloorObjects) {
    const { id, asset, position, rotationY = 0 } = item;
    const entry = salesFloorAssets[asset];
    const file = id === 'workstation-1-desk' ? 'models/interiors/player-workstation.glb' : entry.file;
    const root = models.mount(scene, file, model => {
      if (asset === 'telephone') model.getObjectByName('Handset')?.position.add(new THREE.Vector3(-.075,.082,0));
      const bounds = new THREE.Box3().setFromObject(model);
      const size = bounds.getSize(new THREE.Vector3());
      const scale = entry.fit?.width ? entry.fit.width / size.x
        : entry.fit?.height ? entry.fit.height / size.y : entry.fit?.scale ?? 1;
      // Bounds are measured in the asset's local frame before the placement is transformed.
      model.scale.setScalar(scale);
      const center = bounds.getCenter(new THREE.Vector3());
      model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    });
    root.name = id;
    root.position.fromArray(position);
    root.rotation.y = THREE.MathUtils.degToRad(rotationY);
    if (entry.collider?.size) {
      collision.addFootprint({ x: position[0], z: position[2], rotationY: root.rotation.y, ...entry.collider, id });
    }
  }
}
