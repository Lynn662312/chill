import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { stations, assetFiles } from './layout.js';
import { buildProductStudio } from './studio.js';
import { disposeObjectResources } from '../../src/world/dispose.js';
import { CAMERA_MODES, SPAWN, isFree, movePlayer, findFreePoint } from './navigation.js';

export function createWorld(host, { onSelect = () => {}, onNear = () => {}, onFallback = () => {}, onAssetStatus = () => {}, onMode = () => {}, onLocation = () => {}, onHeading = () => {}, onLock = () => {} } = {}) {
  let mode = 'third', yaw = 0, pitch = -0.08, paused = false, disposed = false, labels = true;
  let nearest = null, destination = null, selected = null, lastNear = '', lastLocation = '';
  const keys = new Set(), touchInput = { x: 0, z: 0 };
  const events = new AbortController();
  const listen = (target, name, callback, options = {}) => target.addEventListener(name, callback, { ...options, signal: events.signal });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene();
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
  renderer.toneMappingExposure = 1.05;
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
  const studio = buildProductStudio(scene, renderer);
  const { ambient, sun, fill, material, box, cylinder, enclosure, colliders } = studio;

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
  const assetStatus = {};
  studio.loadFurniture((id, status) => {
    assetStatus[id] = status;
    onAssetStatus(id, status);
  }, () => {
    const safe = findFreePoint(avatar.position, colliders);
    avatar.position.set(safe.x, 0, safe.z);
  });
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
    enclosure.visible=mode!=='bird';body.visible=mode!=='first';renderer.shadowMap.needsUpdate=true;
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
    setLight(value){const evening=value==='evening';sun.color.set(evening?'#ffcca0':'#fff0d8');fill.intensity=evening?0.32:0.45;sun.intensity=evening?1.7:4;renderer.shadowMap.needsUpdate=true;ambient.intensity=evening?1.1:2.1;scene.background.set(evening?'#9fb3b4':'#dce7e3');scene.fog.color.copy(scene.background);},
    setLabels(value){labels=value;},
    setTouchInput(x,z){touchInput.x=x;touchInput.z=z;},
    lockPointer(){if(mode==='bird'||paused)return false;renderer.domElement.focus();const request=renderer.domElement.requestPointerLock?.();request?.catch(()=>onLock(false));return true;},
    setVisible(value){renderer.setAnimationLoop(value?animate:null);},
    getSnapshot(){return {modelSources:assetFiles.map(a=>a.source),mode,paused,assets:{...assetStatus},position:{x:avatar.position.x,z:avatar.position.z},camera:camera.position.toArray(),yaw,pitch,avatarVisible:body.visible,selected,locked:document.pointerLockElement===renderer.domElement,location:nearest?.id||null};},
    dispose(){disposed=true;unlock();events.abort();renderer.setAnimationLoop(null);resize.disconnect();controls.dispose();markers.forEach(m=>m.button.remove());studio.dispose();disposeObjectResources(scene);renderer.dispose();renderer.domElement.remove();},
  };
}
