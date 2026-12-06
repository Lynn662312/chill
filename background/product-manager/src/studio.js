import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { assetFiles } from './layout.js';
import { disposeObjectResources } from '../../src/world/dispose.js';

// Both the standalone studio and the career simulation use this floor and furniture.
export function buildProductStudio(scene, renderer) {
  scene.background = new THREE.Color('#dce7e3');
  scene.fog = new THREE.Fog('#dce7e3', 32, 75);
  let disposed = false;
  const ambient = new THREE.HemisphereLight('#fff9ef', '#9b9b89', 2.1);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#fff0d8', 4);
  sun.position.set(-7, 14, -4); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 15, bottom: -15, near: 1, far: 60 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const fill=new THREE.AmbientLight('#fff0dd',0.45);scene.add(fill);
  const mats = new Map();
  function material(color) { if (!mats.has(color)) mats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.8 })); return mats.get(color); }
  const colliders = [];
  function box(w, h, d, color, x, y, z, parent = scene) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  }
  function cylinder(top, bottom, height, color, x, y, z, parent = scene) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 16), material(color));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  }
  function solid(x,z,w,d,height=1.6) { colliders.push({x,z,w:w/2+0.25,d:d/2+0.25,height}); }
  function label(text, x, y, z, width=3, bg='#f7f7ec', fg='#23483f') {
    const c = document.createElement('canvas'); c.width=768; c.height=160;
    const ctx=c.getContext('2d'); ctx.fillStyle=bg; ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=fg; ctx.font='600 55px sans-serif'; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillText(text,384,80,730);
    const tex=new THREE.CanvasTexture(c); tex.colorSpace=THREE.SRGBColorSpace;
    const m=new THREE.Mesh(new THREE.PlaneGeometry(width,width*160/768),new THREE.MeshBasicMaterial({map:tex,side:THREE.DoubleSide}));
    m.position.set(x,y,z); scene.add(m); return m;
  }
  // Open-front architectural cutaway: warm timber, acoustic carpet and glazed meeting room.
  box(19,0.45,14,'#c3c9bc',0,-0.32,0);
  // Seeded wood texture: variation within a single draw call, not dozens of floor strips.
  const woodCanvas=document.createElement('canvas');woodCanvas.width=1024;woodCanvas.height=1024;
  const wood=woodCanvas.getContext('2d');let seed=71;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  wood.fillStyle='#c5ae8c';wood.fillRect(0,0,1024,1024);
  for(let x=0;x<1024;x+=64){for(let y=-256;y<1024;y+=256){const offset=(x/64%2)*128;const light=68+random()*8;wood.fillStyle=`hsl(34 27% ${light}%)`;wood.fillRect(x+1,y+offset+1,62,254);for(let n=0;n<65;n++){wood.strokeStyle=`rgba(97,72,44,${random()*0.09})`;wood.beginPath();const gx=x+random()*64;wood.moveTo(gx,y+offset);wood.bezierCurveTo(gx+5,y+80+offset,gx-3,y+170+offset,gx,y+256+offset);wood.stroke();}}}
  const woodTexture=new THREE.CanvasTexture(woodCanvas);woodTexture.colorSpace=THREE.SRGBColorSpace;woodTexture.wrapS=woodTexture.wrapT=THREE.RepeatWrapping;woodTexture.repeat.set(2,1.5);woodTexture.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const flooring=box(18.5,0.08,13.5,'#e4ddca',0,-0.05,0);flooring.material=new THREE.MeshStandardMaterial({map:woodTexture,roughness:0.78});
  box(18.5,0.75,0.18,'#eeeadd',0,0.35,-6.75);
  box(18.5,0.35,0.18,'#eeeadd',0,3.35,-6.75);
  box(0.18,3.5,13.5,'#ecece2',-9.25,1.7,0);
  box(18.5,0.15,0.25,'#aaa99a',0,0.08,-6.6);
  // Glazed windows reveal the supplied building across a planted courtyard.
  const windowMaterial=new THREE.MeshPhysicalMaterial({color:'#bedad7',roughness:0.08,transparent:true,opacity:0.12,depthWrite:false,side:THREE.DoubleSide});
  for(let i=0;i<6;i++){
    const x=-9.15+i*3.05;box(0.09,2.6,0.16,'#dadfd4',x,1.95,-6.7);
    const window=new THREE.Mesh(new THREE.PlaneGeometry(2.96,2.48),windowMaterial);window.position.set(x+1.52,1.95,-6.7);scene.add(window);
  }
  box(18.5,0.09,0.36,'#d2ccba',0,0.74,-6.6);
  const courtyard=box(35,0.18,21,'#b8c2ad',-1,-0.6,-17.5);courtyard.castShadow=false;
  box(28,0.03,1.8,'#dedccf',-1,-0.49,-8.7);
  for(let i=0;i<7;i++){const shrub=new THREE.Mesh(new THREE.SphereGeometry(0.8,10,8),material(i%2?'#8b9f79':'#9eac8b'));shrub.scale.set(1.4,0.6,0.7);shrub.position.set(-11+i*3.5,0,-9.8);scene.add(shrub);}
  label('B E L I F L O W',-9.12,2.25,0,2.6,'#ecece2').rotation.y=Math.PI/2;
  label('PRODUCT STUDIO',4.9,3.36,-6.59,3.3,'#eeeadd');
  box(6.4,0.035,4.4,'#b7c4b4',-5.2,0.02,-3.7);
  box(5.8,0.035,4.0,'#cec9bb',-5.5,0.02,3);
  box(5.2,0.035,4.0,'#c0cdc5',4.8,0.02,3);
  const glass = new THREE.MeshPhysicalMaterial({color:'#cee2dc',transparent:true,opacity:0.17,roughness:0.1,depthWrite:false});
  const pane=new THREE.Mesh(new THREE.BoxGeometry(0.05,2.7,4.4),glass); pane.position.set(-1.9,1.4,-4.2);scene.add(pane);
  for(const z of [-6.35,-2.05]) box(0.08,2.9,0.08,'#70827b',-1.9,1.45,z);
  solid(-1.9,-4.2,0.08,4.4,2.9);
  // Sprint whiteboard and authored sticky notes.
  box(4.2,2.25,0.14,'#87988d',5,1.9,-5.6);box(4,2.05,0.06,'#faf9ed',5,1.9,-5.5);
  label('THIS SPRINT  /  NEXT  /  LATER',5,2.6,-5.45,3.7,'#faf9ed');

  for(let i=0;i<9;i++) box(0.65,0.42,0.02,['#edc479','#bed0bd','#d0c3dc'][i%3],3.7+(i%3)*1.25,2.1-Math.floor(i/3)*0.52,-5.44);
  solid(5,-5.6,4.2,0.15,3.1);
  box(2.4,0.45,0.95,'#8d9a88',-6,0.6,3.6);box(2.4,0.8,0.2,'#8d9a88',-6,1,4.0);
  box(0.24,0.6,1.0,'#77866f',-7.2,0.8,3.6);box(0.24,0.6,1.0,'#77866f',-4.8,0.8,3.6);solid(-6,3.6,2.6,1.1);
  box(1.45,0.12,0.7,'#c49d73',-5.8,0.48,2.1);for(const x of [-6.35,-5.25])box(0.07,0.45,0.55,'#4b5d54',x,0.22,2.1);solid(-5.8,2.1,1.45,0.7,0.55);box(0.4,0.03,0.3,'#eee8d7',-5.8,0.56,2.1);
  // Coffee counter, storage, desk lamps, notebooks and greenery give the office a lived-in scale.
  box(1.6,1.05,0.7,'#82958a',-8.4,-0.0+0.55,-0.2);box(1.7,0.1,0.8,'#e7dfce',-8.4,1.12,-0.2);
  box(0.5,0.5,0.4,'#384d45',-8.4,1.42,-0.2);solid(-8.4,-0.2,1.7,0.8);
  for(const [x,z] of [[-8,0]]) cylinder(0.09,0.07,0.19,'#f4eee0',x,1.2,z);
  function plant(x,z,size=1) {
    cylinder(0.3*size,0.22*size,0.5*size,'#d9c5a8',x,0.25*size,z);
    cylinder(0.035,0.04,1.2*size,'#667952',x,0.9*size,z);
    for(let i=0;i<7;i++) {
      const a=i*2.4;const leaf=new THREE.Mesh(new THREE.SphereGeometry(0.3*size,8,6),material(i%2?'#698d60':'#547b55'));
      leaf.scale.set(0.65,1.6,0.7);leaf.rotation.z=Math.sin(a)*0.7;leaf.position.set(x+Math.sin(a)*0.25*size,(0.7+i*0.12)*size,z+Math.cos(a)*0.2*size);leaf.castShadow=true;scene.add(leaf);
    }
    solid(x,z,0.5*size,0.5*size);
  }
  [[-8,-5.7],[-8.1,5.5],[8.2,-5.5],[8.2,5.2],[2.3,-5.7]].forEach(([x,z])=>plant(x,z));
  // Indoor boundaries are hidden only in the bird's-eye cutaway.
  const enclosure = new THREE.Group();scene.add(enclosure);
  box(0.18,3.5,13.5,'#e4e8dd',9.25,1.7,0,enclosure);
  box(18.5,3.5,0.18,'#e7eade',0,1.7,6.75,enclosure);
  const ceiling=box(18.5,0.15,13.5,'#eeece2',0,3.65,0,enclosure);ceiling.castShadow=false;ceiling.material=new THREE.MeshStandardMaterial({color:'#eeece2',roughness:1,emissive:'#e4dfcf',emissiveIntensity:0.25});
  for(const x of [-5,0,5]){const lamp=box(2.5,0.04,0.16,'#fff9d8',x,3.54,-0.5,enclosure);lamp.material=new THREE.MeshBasicMaterial({color:'#fff8d9'});lamp.castShadow=false;}
  box(1.65,2.65,0.04,'#72877c',0,1.32,6.63,enclosure);
  box(1.4,1.8,0.03,'#bdcfca',0,1.66,6.6,enclosure);
  box(0.06,0.32,0.06,'#d8c995',0.56,1.1,6.55,enclosure);

  function place(model,x,z,length,angle=0){
    const root=new THREE.Group();const clone=model.clone(true);root.add(clone);scene.add(root);
    const bounds=new THREE.Box3().setFromObject(clone);const size=bounds.getSize(new THREE.Vector3());const center=bounds.getCenter(new THREE.Vector3());
    clone.position.set(-center.x,-bounds.min.y,-center.z);root.scale.setScalar(length/Math.max(size.x,size.z));root.rotation.y=angle;root.position.set(x,0.035,z);
    root.updateMatrixWorld(true);const placed=new THREE.Box3().setFromObject(root);const psize=placed.getSize(new THREE.Vector3());
    root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    return {root,width:psize.x,depth:psize.z};
  }

  async function loadFurniture(onStatus = (id, status) => {}, onPlacement = () => {}) {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    await Promise.all(assetFiles.map(async asset => {
      onStatus(asset.id, 'loading');
      try {
        const url = new URL('models/workplace/' + asset.id + '.glb', document.baseURI);
        const { scene: model } = await loader.loadAsync(url.href);
        if (disposed) { disposeObjectResources(model); return; }
        for (const [x, z, width, angle] of studioPlacements[asset.role]) {
          const placed = place(model, x, z, width, angle);
          placed.root.name = asset.name;
          placed.root.userData.assetId = asset.id;
          placed.root.userData.assetSource = 'glb';
          if (asset.role === 'building') {
            placed.root.position.y = -0.42;
            placed.root.traverse(object => { if (object.isMesh) object.castShadow = false; });
          } else {
            solid(x, z, placed.width, placed.depth, fixtureHeight[asset.role]);
          }
        }
        renderer.shadowMap.needsUpdate = true;
        onStatus(asset.id, 'loaded');
        onPlacement();
      } catch (error) {
        if (disposed) return;
        onStatus(asset.id, 'error');
        console.warn('Could not load supplied asset', asset.source, error);
      }
    }));
  }

  return { ambient, sun, fill, material, box, cylinder, enclosure, colliders, loadFurniture,
    dispose() { disposed = true; mats.forEach(m => m.dispose()); },
  };
}

// [x, z, longest footprint dimension in metres, optional yaw in radians].
/** @type {Record<string, number[][]>} */
export const studioPlacements = {
  desk: [[-0.7, 0, 2.5], [1, -3.7, 2.05], [3.6, -3.7, 2.05], [6.2, -3.7, 2.05]],
  conference: [[-5.2, -3.7, 4.25], [5, 3, 3.45]],
  chair: [[-0.7, 1.35], [1, -2.45], [3.6, -2.45], [6.2, -2.45]].map(([x, z]) => [x, z, 0.65, Math.PI]),
  building: [[-4, -19, 16, Math.PI / 2]],
};
const fixtureHeight = { desk: 1.55, conference: 1.4, chair: 1.15 };
