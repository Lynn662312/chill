import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { stations, assetFiles } from './layout.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { CAMERA_MODES, SPAWN, isFree, movePlayer, findFreePoint } from './navigation.js';

export function createWorld(host, { onSelect = () => {}, onNear = () => {}, onFallback = () => {}, onAssetStatus = () => {}, onMode = () => {}, onLocation = () => {}, onHeading = () => {}, onLock = () => {} } = {}) {
  let mode = 'third', yaw = 0, pitch = -0.08, paused = false, disposed = false, labels = true;
  let nearest = null, destination = null, selected = null, lastNear = '', lastLocation = '';
  const keys = new Set(), touchInput = { x: 0, z: 0 };
  const events = new AbortController();
  const listen = (target, name, callback, options = {}) => target.addEventListener(name, callback, { ...options, signal: events.signal });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e7eae3');
  scene.fog = new THREE.Fog('#e7eae3', 32, 75);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  const home = new THREE.Vector3(20, 23, 26);
  camera.position.copy(home);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  host.prepend(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'BeliFlow immersive office. WASD to move, drag to look. Keys 1, 2, 3 change camera.');
  renderer.domElement.tabIndex = 0;
  listen(renderer.domElement, 'webglcontextlost', e => { e.preventDefault(); pause(true); renderer.setAnimationLoop(null); onFallback(); });
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, 0);
  controls.enableDamping = !reduce; controls.enabled = false;
  controls.minDistance = 12; controls.maxDistance = 42;
  controls.maxPolarAngle = Math.PI / 2.4;
  controls.minPolarAngle = 0.25;
  controls.enablePan = false;
  const ambient = new THREE.HemisphereLight('#fff9e6', '#728a85', 2.6);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#fff0d8', 4);
  sun.position.set(-8, 18, 8); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 15, bottom: -15, near: 1, far: 60 });
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.04;
  scene.add(sun);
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
  box(18.5,0.08,13.5,'#e4ddca',0,-0.05,0);
  for(let x=-9;x<9;x+=0.6) box(0.012,0.006,13.5,'#cbc4b2',x,0,0);
  box(18.5,3.5,0.18,'#f0efe4',0,1.7,-6.75);
  box(0.18,3.5,13.5,'#ecece2',-9.25,1.7,0);
  box(18.5,0.15,0.25,'#aaa99a',0,0.08,-6.6);
  // Window frames and a stylized Kuala Lumpur skyline.
  for(let i=0;i<5;i++) {
    box(2.6,2.3,0.07,'#afcccb',-7.5+i*3.7,2.0,-6.64);
    box(0.07,2.45,0.12,'#fbfcf3',-7.5+i*3.7,2,-6.54);
    box(2.7,0.07,0.12,'#fbfcf3',-7.5+i*3.7,1.3,-6.54);
  }
  for(let i=0;i<22;i++) {
    const height=1.8+((i*13)%9)*0.3;
    box(0.8,height,0.7,'#bbc9c5',-14+i*1.3,height/2-0.1,-10-(i%3));
  }
  for(const x of [1.8,2.7]) { box(0.5,4.8,0.6,'#9fb6b4',x,2.2,-10); cylinder(0,0.18,0.8,'#9fb6b4',x,5,-10); }
  box(1.0,0.15,0.3,'#9fb6b4',2.25,3,-10);
  label('BELIFLOW',-5,3.0,-6.48,3,'#f0efe4');
  label('MAKE EVERY ORDER FEEL CERTAIN',3.7,3.0,-6.48,5,'#f0efe4');
  box(6.4,0.035,4.4,'#c5d1c3',-5.2,0.02,-3.7);
  box(5.8,0.035,4.0,'#d1c8d9',-5.5,0.02,3);
  box(5.2,0.035,4.0,'#c9d8d5',4.8,0.02,3);
  const glass = new THREE.MeshPhysicalMaterial({color:'#cee2dc',transparent:true,opacity:0.17,roughness:0.1,depthWrite:false});
  const pane=new THREE.Mesh(new THREE.BoxGeometry(0.05,2.7,4.4),glass); pane.position.set(-1.9,1.4,-4.2);scene.add(pane);
  for(const z of [-6.35,-2.05]) box(0.08,2.9,0.08,'#70827b',-1.9,1.45,z);
  solid(-1.9,-4.2,0.08,4.4,2.9);
  function table(x,z,w=2.8,d=1.3) {
    box(w,0.15,d,'#c49d73',x,1.0,z);
    for(const dx of [-w/2+0.15,w/2-0.15]) for(const dz of [-d/2+0.15,d/2-0.15]) box(0.09,0.95,0.09,'#4b5d54',x+dx,0.48,z+dz);
    solid(x,z,w,d);
  }
  table(-5.2,-3.8,3.6,1.6);

  box(0.65,0.025,0.45,'#f7f4e6',-5.3,1.09,-3.5);
  box(0.65,0.42,0.03,'#586c62',-5.3,1.3,-3.8);

  table(5,3,3.2,1.6);
  for(let i=0;i<4;i++) box(0.38,0.015,0.3,['#e8bb6e','#b2c9c1','#f2e7c9','#c2afd4'][i],4.1+i*0.55,1.09,3);
  // Sprint whiteboard and authored sticky notes.
  box(4.2,2.25,0.14,'#87988d',5,1.9,-5.6);box(4,2.05,0.06,'#faf9ed',5,1.9,-5.5);
  const sprintTitle=label('THIS SPRINT  /  NEXT  /  LATER',5,2.6,-5.45,3.7,'#faf9ed');

  for(let i=0;i<9;i++) box(0.65,0.42,0.02,['#edc479','#bed0bd','#d0c3dc'][i%3],3.7+(i%3)*1.25,2.1-Math.floor(i/3)*0.52,-5.44);
  solid(5,-5.6,4.2,0.15,3.1);
  box(2.4,0.45,0.95,'#997eab',-6,0.6,3.6);box(2.4,0.8,0.2,'#997eab',-6,1,4.0);
  box(0.24,0.6,1.0,'#8c729d',-7.2,0.8,3.6);box(0.24,0.6,1.0,'#8c729d',-4.8,0.8,3.6);solid(-6,3.6,2.6,1.1);
  table(-5.8,2.1,1.6,0.8);box(0.65,0.03,0.4,'#eee8d7',-5.8,1.1,2.1);
  // Coffee counter, storage, desk lamps, notebooks and greenery give the office a lived-in scale.
  box(1.6,1.05,0.7,'#82958a',-8.4,-0.0+0.55,-0.2);box(1.7,0.1,0.8,'#e7dfce',-8.4,1.12,-0.2);
  box(0.5,0.5,0.4,'#384d45',-8.4,1.42,-0.2);solid(-8.4,-0.2,1.7,0.8);
  for(const [x,z] of [[-4.3,-3.8],[0.65,0.2],[4.5,3],[-8,0]]) cylinder(0.09,0.07,0.19,'#f4eee0',x,1.2,z);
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
  box(18.5,0.15,13.5,'#f2f2e8',0,3.65,0,enclosure);
  for(const x of [-5,0,5])box(2.5,0.04,0.16,'#fff9d8',x,3.54,-0.5,enclosure);
  box(1.65,2.65,0.04,'#72877c',0,1.32,6.63,enclosure);
  box(1.4,1.8,0.03,'#bdcfca',0,1.66,6.6,enclosure);
  box(0.06,0.32,0.06,'#d8c995',0.56,1.1,6.55,enclosure);

  // Original player character. A single avatar is a navigation aid, not an NPC module.
  const avatar = new THREE.Group();avatar.position.set(SPAWN.x,0,SPAWN.z);scene.add(avatar);
  const body = new THREE.Group();avatar.add(body);
  const capsule=(r,length,color,x,y,z,parent=body)=>{const m=new THREE.Mesh(new THREE.CapsuleGeometry(r,length,5,10),material(color));m.position.set(x,y,z);parent.add(m);return m;};
  capsule(0.22,0.35,'#31594c',0,1.08,0);
  cylinder(0.16,0.19,0.1,'#d8c496',0,0.82,0,body);
  capsule(0.17,0.1,'#d6a27e',0,1.6,0);
  const hair=new THREE.Mesh(new THREE.SphereGeometry(0.187,12,10,0,Math.PI*2,0,Math.PI*0.62),material('#35362e'));hair.position.set(0,1.65,-0.015);body.add(hair);
  box(0.1,0.1,0.08,'#d6a27e',0,1.58,0.17,body);
  box(0.09,0.25,0.02,'#eadbb7',0,1.19,0.205,body);
  box(0.2,0.3,0.11,'#b9a579',0,1.12,-0.23,body);
  const limbs=[];
  for(const side of [-1,1]){
    const leg=new THREE.Group();leg.position.set(side*0.12,0.78,0);body.add(leg);
    capsule(0.095,0.45,'#343e3d',0,-0.3,0,leg);box(0.19,0.13,0.33,'#e3e1d2',0,-0.69,0.06,leg);
    const arm=new THREE.Group();arm.position.set(side*0.28,1.27,0);body.add(arm);
    capsule(0.075,0.3,'#31594c',0,-0.19,0,arm);capsule(0.064,0.06,'#d6a27e',0,-0.43,0,arm);
    limbs.push({leg,arm,side});
  }
  avatar.rotation.y=Math.PI;
  const shadow=new THREE.Mesh(new THREE.CircleGeometry(0.34,24),new THREE.MeshBasicMaterial({color:'#334b3b',transparent:true,opacity:0.18,depthWrite:false}));shadow.rotation.x=-Math.PI/2;shadow.position.y=0.04;avatar.add(shadow);
  const markers=[];
  for(const s of stations){
    const anchor=new THREE.Vector3(s.x,2.1,s.z);
    const button=document.createElement('button');button.className='world-marker';button.setAttribute('aria-label','Inspect '+s.name);
    button.innerHTML=`<span class="marker-diamond"></span><span class="marker-name">${s.name}</span>`;
    listen(button,'click',()=>inspect(s));host.append(button);markers.push({s,anchor,button});
  }
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const assetStatus={};
  function place(model,x,z,length,angle=0){
    const root=new THREE.Group();const clone=model.clone(true);root.add(clone);scene.add(root);
    const bounds=new THREE.Box3().setFromObject(clone);const size=bounds.getSize(new THREE.Vector3());const center=bounds.getCenter(new THREE.Vector3());
    clone.position.set(-center.x,-bounds.min.y,-center.z);root.scale.setScalar(length/Math.max(size.x,size.z));root.rotation.y=angle;root.position.set(x,0.035,z);
    root.updateMatrixWorld(true);const placed=new THREE.Box3().setFromObject(root);const psize=placed.getSize(new THREE.Vector3());
    root.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
    return {root,width:psize.x,depth:psize.z};
  }
  for(const asset of assetFiles){
    assetStatus[asset.id]='loading';onAssetStatus(asset.id,'loading');
    loader.load(new URL(`models/workplace/${asset.id}.glb`,document.baseURI).href,gltf=>{
      if(asset.id==='hi3d-2026-12-05'){const p=place(gltf.scene,-0.5,0.4,2.8);solid(-0.5,0.4,p.width,p.depth);}
      if(asset.id==='hi3d-2026-12-05-1'){const p=place(gltf.scene,3.3,-3.5,6.1,Math.PI/2);solid(3.3,-3.5,p.width,p.depth);}
      if(asset.id==='hi3d-2026-12-05-3'){const p=place(gltf.scene,3.5,-0.2,2.6);solid(3.5,-0.2,p.width,p.depth);}
      if(asset.id==='hi3d-2026-12-05-4')for(const [x,z,a] of [[-6.3,-2.4,Math.PI],[-4.7,-2.4,Math.PI],[-6.3,-5.2,0],[-4.7,-5.2,0],[4,4.5,Math.PI],[5.5,4.5,Math.PI],[5.5,1.5,0]]){const p=place(gltf.scene,x,z,0.76,a);solid(x,z,p.width,p.depth);}
      if(disposed)return;const safe=findFreePoint(avatar.position,colliders);avatar.position.x=safe.x;avatar.position.z=safe.z;renderer.shadowMap.needsUpdate=true;assetStatus[asset.id]='loaded';onAssetStatus(asset.id,'loaded');
    },undefined,error=>{assetStatus[asset.id]='error';onAssetStatus(asset.id,'error');console.warn('Could not load supplied asset',asset.source,error);});
  }
  const floorRay = new THREE.Raycaster();
  const floor = new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const pointer = new THREE.Vector2();
  const head = new THREE.Vector3(), desired = new THREE.Vector3(), look = new THREE.Vector3();
  const occlusionRay = new THREE.Ray(), hit = new THREE.Vector3();
  const obstacleBox = new THREE.Box3();
  let drag = null, walkPhase = 0, last = performance.now();

  function inspect(station = nearest) {
    if(!station || paused)return;
    selected=station.id;destination=null;onSelect(station.id);
  }
  function clearInput(){keys.clear();touchInput.x=0;touchInput.z=0;destination=null;drag=null;}
  function unlock(){if(document.pointerLockElement===renderer.domElement)document.exitPointerLock();}
  function pause(value){paused=value;controls.enabled=!value&&mode==='bird';clearInput();if(value)unlock();}
  function setMode(next){
    if(!CAMERA_MODES.includes(next)||disposed)return;
    unlock();clearInput();mode=next;controls.enabled=mode==='bird'&&!paused;
    enclosure.visible=mode!=='bird';body.visible=mode!=='first';
    camera.fov=mode==='bird'?38:70;camera.updateProjectionMatrix();
    if(mode==='bird'){camera.position.copy(home);controls.target.set(0,0,0);controls.update();}
    updateCamera();onMode(mode);
  }
  function updateCamera(){
    if(mode==='bird'){controls.update();return;}
    head.copy(avatar.position);head.y=mode==='first'?1.64:1.25;
    if(mode==='first'){
      camera.position.copy(head);
      look.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
      camera.lookAt(head.clone().add(look));
    }else{
      desired.set(head.x+Math.sin(yaw)*3.8,Math.min(3.25,2.8-pitch*2),head.z+Math.cos(yaw)*3.8);
      desired.x=THREE.MathUtils.clamp(desired.x,-8.95,8.95);desired.z=THREE.MathUtils.clamp(desired.z,-6.4,6.4);
      look.copy(desired).sub(head);let distance=look.length();occlusionRay.set(head,look.normalize());
      for(const c of colliders){obstacleBox.min.set(c.x-c.w,0,c.z-c.d);obstacleBox.max.set(c.x+c.w,c.height,c.z+c.d);if(occlusionRay.intersectBox(obstacleBox,hit))distance=Math.min(distance,Math.max(0.35,head.distanceTo(hit)-0.15));}
      camera.position.copy(head).addScaledVector(look,distance);camera.lookAt(head);
      body.visible=distance>0.65;
    }
    camera.updateMatrixWorld();
  }
  function rotate(dx,dy){if(mode==='bird'||paused)return;yaw-=dx*0.004;pitch=THREE.MathUtils.clamp(pitch-dy*0.003,-0.7,0.65);updateCamera();}
  listen(renderer.domElement,'pointerdown',e=>{
    if(paused)return;renderer.domElement.focus({preventScroll:true});
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY};
    if(mode!=='bird')renderer.domElement.setPointerCapture(e.pointerId);
  });
  listen(renderer.domElement,'pointermove',e=>{
    if(document.pointerLockElement===renderer.domElement){rotate(e.movementX,e.movementY);return;}
    if(drag?.id===e.pointerId){rotate(e.clientX-drag.x,e.clientY-drag.y);drag.x=e.clientX;drag.y=e.clientY;}
  });
  listen(renderer.domElement,'pointerup',e=>{
    if(!drag)return;const clicked=Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<5;drag=null;
    if(mode==='bird'&&clicked&&!paused){const r=renderer.domElement.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);floorRay.setFromCamera(pointer,camera);const point=new THREE.Vector3();if(floorRay.ray.intersectPlane(floor,point)&&isFree(point.x,point.z,colliders))destination=point;}
  });
  listen(renderer.domElement,'pointercancel',()=>{drag=null;});
  listen(document,'pointerlockchange',()=>{clearInput();onLock(document.pointerLockElement===renderer.domElement);});
  listen(document,'pointerlockerror',()=>onLock(false));
  listen(window,'keydown',e=>{
    if(paused||e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
    const key=e.key.toLowerCase();
    if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift'].includes(key)){
      if(e.target.tagName==='BUTTON'&&key.startsWith('arrow'))return;
      e.preventDefault();keys.add(key);destination=null;
    }
    if(['1','2','3'].includes(key))setMode(CAMERA_MODES[Number(key)-1]);
    if(key==='e')inspect();
    if(key==='r'){yaw=0;pitch=-0.08;setMode(mode);}
    if(key==='escape'){unlock();clearInput();}
  });
  listen(window,'keyup',e=>keys.delete(e.key.toLowerCase()));
  listen(window,'blur',clearInput);
  listen(document,'visibilitychange',()=>{if(document.hidden)clearInput();});
  const resize=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.updateProjectionMatrix();updateCamera();});resize.observe(host);
  function animate(now){
    if(disposed)return;const dt=Math.min((now-last)/1000,0.05);last=now;
    let moving=false;
    if(!paused){
      const input={x:(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0)+touchInput.x,z:(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0)+touchInput.z};
      let movementYaw=yaw;
      if(mode==='bird')movementYaw=Math.atan2(camera.position.x-controls.target.x,camera.position.z-controls.target.z);
      if(destination){const diff=destination.clone().sub(avatar.position);if(diff.length()<0.12)destination=null;else{diff.normalize();input.x=diff.x;input.z=diff.z;movementYaw=0;}}
      const before=avatar.position.clone();const position=movePlayer(avatar.position,input,movementYaw,dt,colliders,keys.has('shift'));
      avatar.position.x=position.x;avatar.position.z=position.z;
      moving=before.distanceToSquared(avatar.position)>0.000001;
      if(moving){const dx=position.x-before.x,dz=position.z-before.z;avatar.rotation.y=Math.atan2(dx,dz);walkPhase+=dt*(keys.has('shift')?13:8);}
      else if(destination)destination=null;
      const sorted=stations.map(s=>({s,d:Math.hypot(s.x-position.x,s.z-position.z)})).sort((a,b)=>a.d-b.d);
      nearest=sorted[0].d<3.0?sorted[0].s:null;
      if((nearest?.id||'')!==lastNear){lastNear=nearest?.id||'';onNear(nearest);}
      const location=sorted[0].d<3.8?sorted[0].s:null;
      if((location?.id||'')!==lastLocation){lastLocation=location?.id||'';onLocation(location);}
    }
    for(const {arm,leg,side} of limbs){const swing=moving&&!reduce?Math.sin(walkPhase)*0.36*side:0;leg.rotation.x=swing;arm.rotation.x=-swing*0.7;}
    updateCamera();
    const heading=mode==='bird'?Math.atan2(camera.position.x-controls.target.x,camera.position.z-controls.target.z):yaw;
    onHeading(Math.round(((heading*180/Math.PI)%360+360)%360),{x:avatar.position.x,z:avatar.position.z});
    const facing=new THREE.Vector3();camera.getWorldDirection(facing);
    for(const {s,anchor,button} of markers){
      const view=anchor.clone().project(camera);const inFront=anchor.clone().sub(camera.position).dot(facing)>0;
      const show=labels&&(mode==='bird'||nearest?.id===s.id)&&inFront&&view.z<1&&Math.abs(view.x)<0.94&&Math.abs(view.y)<0.8;
      button.hidden=!show;button.style.left=(view.x*0.5+0.5)*host.clientWidth+'px';button.style.top=(-view.y*0.5+0.5)*host.clientHeight+'px';
    }
    renderer.render(scene,camera);
  }
  setMode('third');renderer.setAnimationLoop(animate);
  return {
    setMode,pause,
    home(){yaw=0;pitch=-0.08;setMode(mode);},
    resetPosition(){const point=findFreePoint(SPAWN,colliders);avatar.position.set(point.x,0,point.z);yaw=0;pitch=-0.08;clearInput();updateCamera();},
    focus(id){
      const s=stations.find(s=>s.id===id);if(!s)return;
      const points={manager:{x:-3.1,z:-1.5},research:{x:-3.7,z:2.1},analytics:{x:0,z:2.1},roadmap:{x:7.2,z:-2.2},launch:{x:2.6,z:3.3}};
      const point=findFreePoint(points[id],colliders);avatar.position.set(point.x,0,point.z);yaw=Math.atan2(point.x-s.x,point.z-s.z);pitch=-0.08;clearInput();selected=id;
      if(mode==='bird'){controls.target.set(s.x,0.3,s.z);camera.position.set(s.x+13,17,s.z+16);controls.update();}else updateCamera();
      onLocation(s);
    },
    select(id){selected=id;},
    inspect(){inspect();},
    setLight(value){const evening=value==='evening';sun.color.set(evening?'#ffcca0':'#fff0d8');sun.intensity=evening?1.7:4;renderer.shadowMap.needsUpdate=true;ambient.intensity=evening?1.3:2.6;scene.background.set(evening?'#9fb3b4':'#e7eae3');scene.fog.color.copy(scene.background);},
    setLabels(value){labels=value;},
    setTouchInput(x,z){touchInput.x=x;touchInput.z=z;},
    lockPointer(){if(mode==='bird'||paused)return false;renderer.domElement.focus();const request=renderer.domElement.requestPointerLock?.();request?.catch(()=>onLock(false));return true;},
    setVisible(value){renderer.setAnimationLoop(value?animate:null);},
    getSnapshot(){return {mode,paused,assets:{...assetStatus},position:{x:avatar.position.x,z:avatar.position.z},camera:camera.position.toArray(),yaw,pitch,avatarVisible:body.visible,selected,locked:document.pointerLockElement===renderer.domElement,location:nearest?.id||null};},
    dispose(){disposed=true;unlock();events.abort();renderer.setAnimationLoop(null);resize.disconnect();controls.dispose();markers.forEach(m=>m.button.remove());scene.traverse(o=>{o.geometry?.dispose();});mats.forEach(m=>m.dispose());renderer.dispose();renderer.domElement.remove();},
  };
}
