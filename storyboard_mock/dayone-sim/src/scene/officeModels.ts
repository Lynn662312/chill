import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { disposeObjectResources } from '../../../../background/src/world/dispose.js';

export const interiorFile = (name: string) => 'models/interiors/' + name + '.glb';

// One decoded template per file per workplace. Clones share geometry and materials.
export class OfficeModels {
  private loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private templates = new Map<string, Promise<THREE.Group>>();
  private placements: Promise<void>[] = [];
  private failed = new Set<string>();
  private disposed = false;

  mount(parent: THREE.Object3D, file: string, configure?: (instance: THREE.Group) => void) {
    const root = new THREE.Group();
    parent.add(root);
    let loading = this.templates.get(file);
    if (!loading) {
      loading = this.loader.loadAsync(new URL(file, document.baseURI).href).then(({ scene }) => {
        scene.traverse(child => {
          if (!(child instanceof THREE.Mesh)) return;
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          child.castShadow = !materials.some(material => material.transparent);
          child.receiveShadow = true;
        });
        if (this.disposed) disposeObjectResources(scene);
        return scene;
      });
      this.templates.set(file, loading);
    }
    this.placements.push(loading.then(template => {
      if (this.disposed) return;
      const model = template.clone(true);
      model.userData.assetSource = 'glb';
      model.userData.assetId = file.split('/').pop()!.replace(/\.glb$/, '');
      configure?.(model);
      root.add(model);
    }).catch(() => { this.failed.add(file); }));
    return root;
  }

  async ready() {
    await Promise.all(this.placements);
    return [...this.failed];
  }

  dispose() {
    this.disposed = true;
    this.templates.clear();
    // Placed resources are released together with the viewport scene.
  }
}
