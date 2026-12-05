// Creates runtime copies directly from ../3d_assets. Originals remain unchanged.
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {compactPrimitive,prune,getBounds,meshopt,weld,simplify} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});await MeshoptEncoder.ready;await MeshoptSimplifier.ready;
const files=(await fs.readdir('../3d_assets')).filter(f=>f.endsWith('.glb'));
const source=Object.fromEntries(files.map(f=>[f.slice(0,-4).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,''),{source:'3d_assets/'+f}]));
await fs.mkdir('public/models/workplace',{recursive:true});let manifest={};try{manifest=JSON.parse(await fs.readFile('public/models/workplace/manifest.json','utf8'));}catch{}
for(const [id,entry] of Object.entries(source)){
 if(process.argv.includes('--new')&&manifest[id]){console.log('keep',id);continue;}
 const doc=await io.read('../'+entry.source);let sourceTris=0;for(const m of doc.getRoot().listMeshes())for(const p of m.listPrimitives())sourceTris+=(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3;await doc.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:Math.min(1,50000/sourceTris),error:0.02,lockBorder:false}));let triangles=0;
 for(const mesh of doc.getRoot().listMeshes())for(const prim of mesh.listPrimitives()){
  const pos=prim.getAttribute('POSITION').getArray();let indices=prim.getIndices()?.getArray()??Uint32Array.from({length:pos.length/3},(_,i)=>i);
  if(id.endsWith('-3')){
   // This scan contains a second incomplete desk to the +X side. Keep the intact workstation.
   const keep=[];for(let i=0;i<indices.length;i+=3)if([indices[i],indices[i+1],indices[i+2]].every(v=>pos[v*3]<-0.02))keep.push(indices[i],indices[i+1],indices[i+2]);
   indices=new Uint32Array(keep);
  }

  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(indices)).setBuffer(doc.getRoot().listBuffers()[0]));compactPrimitive(prim);triangles+=indices.length/3;
 }
 for(const texture of doc.getRoot().listTextures()){const image=texture.getImage();if(!image)continue;const pipeline=sharp(Buffer.from(image));const meta=await pipeline.metadata();const resized=pipeline.resize(1024,1024,{fit:'inside',withoutEnlargement:true});const bytes=meta.hasAlpha?await resized.png().toBuffer():await resized.jpeg({quality:85}).toBuffer();texture.setImage(new Uint8Array(bytes)).setMimeType(meta.hasAlpha?'image/png':'image/jpeg');}
 await doc.transform(prune(),meshopt({encoder:MeshoptEncoder,level:'medium'}));const file='models/workplace/'+id+'.glb';await io.write('public/'+file,doc);
 const scene=doc.getRoot().getDefaultScene()||doc.getRoot().listScenes()[0];const bounds=getBounds(scene);
 manifest[id]={source:entry.source,file,bytes:(await fs.stat('public/'+file)).size,triangles,bounds};console.log(id,manifest[id].bytes,triangles);
}
await fs.writeFile('public/models/workplace/manifest.json',JSON.stringify(manifest,null,2));
