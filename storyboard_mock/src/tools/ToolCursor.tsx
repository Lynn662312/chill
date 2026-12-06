import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Group } from 'three';
import { useGame } from '../procedure/store';
import { FX_LAYER } from '../scene/layers';
import { ToolModel } from './ToolModels';

/** The selected instrument follows the pointer over the scene, tip on the surface. */
export function ToolCursor() {
  const tool = useGame((s) => s.tool);
  const phase = useGame((s) => s.phase);
  const group = useRef<Group>(null);

  useFrame(({ raycaster, pointer, camera, scene }) => {
    const g = group.current;
    if (!g) return;
    // Keep every part of the cursor (including async-loaded models) out of picking.
    g.traverse((o) => o.layers.set(FX_LAYER));
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(scene.children, true)[0];
    g.visible = !!hit && !!tool && phase === 'surgery';
    if (!hit) return;
    g.position.copy(hit.point);
    g.position.y += 0.001;
  });

  if (!tool) return null;
  return (
    <group ref={group} visible={false}>
      <group rotation={tool === 'gauze' ? [0, 0, 0] : [0.45, 0, -0.35]}>
        <ToolModel id={tool} />
      </group>
    </group>
  );
}
