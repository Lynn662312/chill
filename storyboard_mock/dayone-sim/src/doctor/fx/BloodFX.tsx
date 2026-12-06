import { useLayoutEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Object3D, Vector3 } from 'three';
import { SITE } from '../patient/site';
import { FX_LAYER } from '../scene/layers';

interface Drop {
  p: Vector3;
  v: Vector3;
  life: number;
  size: number;
  landed: boolean;
}

const queue: { pos: Vector3; count: number }[] = [];

/** Fire-and-forget blood droplets at a world position. */
export const blood = {
  spawn(pos: Vector3, count = 6) {
    queue.push({ pos: pos.clone(), count });
  },
};

const MAX = 400;
const SURFACE = SITE.center.y + 0.0012;
const dummy = new Object3D();

export function BloodFX() {
  const mesh = useRef<InstancedMesh>(null);
  const drops = useRef<Drop[]>([]);

  useLayoutEffect(() => {
    mesh.current?.layers.set(FX_LAYER);
  }, []);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const list = drops.current;
    while (queue.length) {
      const { pos, count } = queue.shift()!;
      for (let i = 0; i < count && list.length < MAX; i++) {
        list.push({
          p: pos.clone().add(new Vector3(0, 0.002, 0)),
          v: new Vector3((Math.random() - 0.5) * 0.25, 0.15 + Math.random() * 0.25, (Math.random() - 0.5) * 0.25),
          life: 5 + Math.random() * 3,
          size: 0.0008 + Math.random() * 0.0012,
          landed: false,
        });
      }
    }
    const m = mesh.current;
    if (!m) return;
    let n = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const d = list[i];
      d.life -= dt;
      if (d.life <= 0) {
        list.splice(i, 1);
        continue;
      }
      if (!d.landed) {
        d.v.y -= 9.8 * dt;
        d.p.addScaledVector(d.v, dt);
        if (d.p.y <= SURFACE) {
          d.p.y = SURFACE;
          d.landed = true;
        }
      }
    }
    for (const d of list) {
      const fade = Math.min(1, d.life);
      dummy.position.copy(d.p);
      const spread = d.landed ? 1.4 : 1;
      dummy.scale.set(d.size * fade * spread, d.size * fade * (d.landed ? 0.25 : 1), d.size * fade * spread);
      dummy.updateMatrix();
      m.setMatrixAt(n++, dummy.matrix);
    }
    m.count = n;
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX]} frustumCulled={false}>
      <sphereGeometry args={[1, 8, 6]} />
      <meshStandardMaterial color="#6a070d" roughness={0.35} />
    </instancedMesh>
  );
}
