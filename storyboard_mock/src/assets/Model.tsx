import { Component, Suspense, useMemo, type ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import { Box3, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, Vector3 } from 'three';
import { ASSETS, type AssetDef, type AssetId } from './manifest';

/** Renders the manifest model for `id`, or `children` (the placeholder) if there is none or it fails to load. */
export function Model({ id, children }: { id: AssetId; children: ReactNode }) {
  const def: AssetDef = ASSETS[id];
  if (!def.url) return <>{children}</>;
  return (
    <LoadErrorBoundary fallback={children} id={id}>
      <Suspense fallback={children}>
        <LoadedModel def={def as AssetDef & { url: string }} />
      </Suspense>
    </LoadErrorBoundary>
  );
}

/**
 * Hi3D exports are a single mesh with one baked colour texture, no normals, and glTF's default
 * metallic = 1, which renders almost black. Fix the material for the chosen shading mode.
 */
function prepareMesh(mesh: Mesh, shading: AssetDef['shading']) {
  const old = mesh.material as MeshStandardMaterial;
  if (shading === 'baked') {
    // Unlit: shows the texture exactly as generated (it already contains shading).
    mesh.material = new MeshBasicMaterial({ map: old.map, toneMapped: false });
  } else {
    if (!mesh.geometry.attributes.normal) mesh.geometry.computeVertexNormals();
    mesh.material = new MeshStandardMaterial({ map: old.map, metalness: 0, roughness: 0.75 });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
}

function LoadedModel({ def }: { def: AssetDef & { url: string } }) {
  const { scene } = useGLTF(def.url);
  const object = useMemo(() => {
    const model = scene.clone(true);
    model.traverse((o) => {
      if ((o as Mesh).isMesh) prepareMesh(o as Mesh, def.shading ?? 'lit');
    });
    if (def.rotation) model.rotation.set(...def.rotation);
    model.updateMatrixWorld(true);
    const size = new Box3().setFromObject(model).getSize(new Vector3());
    const scale = def.height ? def.height / size.y : def.size / Math.max(size.x, size.y, size.z);
    model.scale.multiplyScalar(scale);
    model.updateMatrixWorld(true);
    const box = new Box3().setFromObject(model);
    const center = box.getCenter(new Vector3());
    model.position.x -= center.x;
    model.position.y -= box.min.y;
    model.position.z -= center.z;
    const wrapper = new Group();
    wrapper.add(model);
    return wrapper;
  }, [scene, def]);
  return <primitive object={object} />;
}

class LoadErrorBoundary extends Component<
  { fallback: ReactNode; id: string; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.warn(`[assets] "${this.props.id}" failed to load, using placeholder`, err);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
