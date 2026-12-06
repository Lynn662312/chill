// Run from background/ after the Blender exports. Source Hi3D art is preserved.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { addSurfaceMaps } from './office-materials.mjs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { compactPrimitive, getBounds, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder,
});
const models = fileURLToPath(new URL('../public/models/', import.meta.url));
const dest = path.join(models, 'interiors');
const deskFile = 'hi3d-untitled-allparts-20261205-191207.glb';
const desk = await io.read(path.join(models,'workplace',deskFile));
const primitive = desk.getRoot().listMeshes()[0].listPrimitives()[0];
const positions = primitive.getAttribute('POSITION');
const min = positions.getMinNormalized([]);
const max = positions.getMaxNormalized([]);
const scale = 2.5 / (max[0]-min[0]);
const origin = min.map((v,i) => i === 1 ? v : (v + max[i]) / 2);
const onLaptop = Array.from({length:positions.getCount()}, (_,i) => {
  const [x,y,z] = positions.getElement(i,[]).map((n,axis) => (n-origin[axis])*scale);
  // The small angled laptop occupies the west corner of this exact scan.
  const laptop = x < -.59 && y > .615 && z < .29 && (x < -.74 || y < 1.06);
  // The lumpy scanned keyboard in front of the monitors (keyboard.glb replaces it), the dark cable
  // strip behind it (stopping short of the scanned mouse) and a stray sliver below the left monitor.
  // The desk inlay (top at 0.664 m) hides everything under it, so scan surface from 0.655 m up goes
  // too: left in place it z-fights with the inlay as dark crumbs.
  const keyboard = x > -.47 && x < .30 && z > .07 && z < .44 && y > .655 && y < .8;
  const cableStrip = x > -.5 && x < .75 && z > -.1 && z < .085 && y > .655 && y < .675;
  const sliver = x > -.6 && x < -.56 && z > -.06 && z < .02 && y > .664 && y < 1.2;
  return laptop || keyboard || cableStrip || sliver;
});
const input = primitive.getIndices().getArray();
const kept = [];
for (let i=0; i<input.length; i+=3) {
  if (![input[i],input[i+1],input[i+2]].some(index => onLaptop[index])) kept.push(input[i],input[i+1],input[i+2]);
}
// The laptop crop removes ~32% of the scan's triangles and the keyboard crop ~10%.
if (kept.length === input.length || kept.length < input.length*.55) throw new Error('Unexpected workstation crop');
primitive.getIndices().setArray(Uint32Array.from(kept));
compactPrimitive(primitive);
await desk.transform(prune(),meshopt({encoder:MeshoptEncoder,level:'medium'}));
await io.write(path.join(dest,'player-workstation.glb'),desk);

for (const name of await fs.readdir(dest)) {
  if (!name.endsWith('.glb') || name === 'player-workstation.glb') continue;
  const file = path.join(dest,name);
  const source = await fs.readFile(file);
  const header = JSON.parse(source.toString('utf8',20,20+source.readUInt32LE(12)));
  if (header.extensionsUsed?.includes('EXT_meshopt_compression')) continue;
  const doc = await io.read(file);
  await addSurfaceMaps(doc);
  // Preserve material boundaries, printed legends, node names and the hinge/handset pivots.
  await doc.transform(weld(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:16}));
  await io.write(file,doc);
}


const manifest = {};
for (const file of (await fs.readdir(dest)).filter(n => n.endsWith('.glb')).sort()) {
  const doc = await io.read(path.join(dest,file));
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  const {min,max} = getBounds(scene);
  const triangles = root.listMeshes().flatMap(m => m.listPrimitives()).reduce((sum,p) =>
    sum + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount())/3,0);
  manifest[file] = {
    source: file === 'player-workstation.glb' ? '3d_assets/Hi3D_Untitled_allparts_20261205_191207.glb'
      : file === 'keyboard.glb' ? '3d_assets/keyboard.glb (tools/prepare-keyboard.mjs)'
      : file.endsWith('-shell.glb') ? 'background/tools/blender/office_shells.py' : 'background/tools/blender/office_props.py',
    bytes:(await fs.stat(path.join(dest,file))).size, triangles,
    dimensionsMeters:max.map((v,i)=>Number((v-min[i]).toFixed(3))),
    surfaces:root.listMaterials().map(material=>material.getName()),
    textures:root.listTextures().map(texture=>texture.getSize()),
    movingParts:root.listNodes().map(node=>node.getName()).filter(name=>name==='Lid'||name==='Handset'),
  };
}
await fs.writeFile(path.join(dest,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
