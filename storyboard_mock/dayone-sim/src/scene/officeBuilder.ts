import * as THREE from 'three';
import type { MissionLayout } from './workplace';
import { createContactShadowTexture, createDynamicMonitorCanvas } from './textures';
import { OfficeModels, interiorFile } from './officeModels';

type XYZ = [number, number, number];
export interface BoardCard { heading: string; line: string }

export function buildMissionProps(scene: THREE.Scene, renderer: THREE.WebGLRenderer, layout: MissionLayout, models: OfficeModels) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const interactables: THREE.Object3D[] = [];
  const contactShadowTex = createContactShadowTexture();
  const hitMaterial = new THREE.MeshBasicMaterial({visible: false});
  function group(parent: THREE.Object3D, pos: XYZ) {
    const object = new THREE.Group();
    object.position.set(...pos);
    parent.add(object);
    return object;
  }
  function hit(parent: THREE.Object3D, pos: XYZ, size: XYZ, interactType: string, label: string) {
    const object = new THREE.Mesh(new THREE.BoxGeometry(...size), hitMaterial);
    object.position.set(...pos);
    object.userData = { interactType, label };
    parent.add(object);
    interactables.push(object);
    return object;
  }
  function prop(parent: THREE.Object3D, name: string, pos: XYZ, yaw = 0) {
    const root = models.mount(parent, interiorFile(name));
    root.position.set(...pos);
    root.rotation.y = yaw;
    return root;
  }
  function liveScreen(texture: THREE.CanvasTexture, intensity: number) {
    return new THREE.MeshStandardMaterial({ map:texture, emissive:0xffffff, emissiveMap:texture,
      emissiveIntensity:intensity, roughness:.35, metalness:0 });
  }
  function surface(parent: THREE.Object3D, mat: THREE.Material, width: number, height: number, pos: XYZ) {
    const face = new THREE.Mesh(new THREE.PlaneGeometry(width,height), mat);
    face.position.set(...pos);
    parent.add(face);
    return face;
  }
  function led(parent: THREE.Object3D, pos: XYZ, color: number) {
    const material = new THREE.MeshStandardMaterial({color, emissive:color, emissiveIntensity:1});
    const indicator = new THREE.Mesh(new THREE.SphereGeometry(.008,10,6),material);
    indicator.position.set(...pos);
    parent.add(indicator);
    return material;
  }
  const {canvas: deskMonitorCanvas, texture: deskMonitorTexture} = createDynamicMonitorCanvas(maxAniso);
  const {canvas: sideMonitorCanvas, texture: sideMonitorTexture} = createDynamicMonitorCanvas(maxAniso);
  const deskMonitorMat = liveScreen(deskMonitorTexture,.04);
  const sideMonitorMat = liveScreen(sideMonitorTexture,.04);
  const desk = group(scene,layout.desk.toArray());
  desk.position.y += .007;

  function laptop(parent: THREE.Object3D, pos: XYZ, closed = false) {
    const holder = group(parent,pos);
    models.mount(holder,interiorFile('laptop'), model => {
      const lid = model.getObjectByName('Lid');
      if (!lid) throw new Error('Missing laptop hinge');
      const hinge = group(model,[0,.021,-.142]);
      hinge.add(lid);
      hinge.rotation.x = closed ? Math.PI / 2 : -.22;
      if (!closed) surface(hinge,deskMonitorMat,.425,.255,[0,.149,.0102]);
    });
    return holder;
  }
  prop(desk,'desk-inlay',[0,0,0]);
  const deskLaptopGroup = laptop(desk,[.81,.006,.15]);
  hit(deskLaptopGroup,[0,.18,-.02],[.56,.38,.42],'pc_desk','Work Laptop (Open / Carry)');
  prop(desk,'dock',[.49,.004,.02]);
  const deskDockHitProxy = hit(desk,[.71,.08,.14],[.46,.16,.36],'desk_dock','Place Laptop Back on Desk');
  const mobile = prop(desk,'smartphone',[.53,.006,.47],-.24);
  hit(mobile,[0,.035,0],[.14,.09,.19],'mobile_phone','My Android Phone');

  const phone = group(desk,[-.9,.002,.30]);
  phone.rotation.y = -.35;
  const phoneHandset = group(phone,[-.075,.082,0]);
  models.mount(phone,interiorFile('telephone'), model => {
    const receiver = model.getObjectByName('Handset');
    if (!receiver) throw new Error('Missing telephone receiver');
    phoneHandset.add(receiver);
  });
  const phoneLedMat = led(phone,[.094,.067,-.067],0x10b981);
  hit(phone,[0,.09,0],[.32,.2,.30],'phone','Desk Phone');
  const book=prop(desk,'handbook',[-.52,.004,.41],.18);
  hit(book,[0,.05,0],[.32,.14,.36],'handbook','Handbook (Click to Read)');
  prop(desk,'pen',[-.68,.005,.42],.42);

  const conference = group(scene,layout.hdmi.toArray());
  conference.rotation.y = layout.meetingYaw;
  const hub=prop(conference,'hdmi-hub',[.32,.001,-.02]);
  const meetingHdmiLedMat=led(hub,[.06,.030,-.022],0xf59e0b);
  const meetingHdmiLooseGroup=prop(conference,'hdmi-loose',[.24,.005,.24]);
  const meetingHdmiHitProxy=hit(meetingHdmiLooseGroup,[-.08,.1,.08],[.55,.28,.55],'meeting_hdmi','HDMI cable');
  const meetingLaptopGroup=laptop(conference,[0,.003,.36]);
  meetingLaptopGroup.visible=false;
  prop(meetingLaptopGroup,'hdmi-connected',[0,0,0]);
  hit(meetingLaptopGroup,[0,.18,-.02],[.56,.38,.42],'pc_desk','Connected Laptop (HDMI Plugged In)');
  const carriedLaptop = laptop(scene,[0,0,0],true);
  carriedLaptop.visible=false;

  const display=prop(scene,'presentation-display',layout.display.toArray(),layout.meetingYaw);
  const slideCanvas=document.createElement('canvas');
  slideCanvas.width=1024; slideCanvas.height=576;
  const slideTexture=new THREE.CanvasTexture(slideCanvas);
  slideTexture.colorSpace=THREE.SRGBColorSpace;
  slideTexture.anisotropy=maxAniso;
  surface(display,liveScreen(slideTexture,.16),3.22,1.81,[0,0,.044]);
  hit(scene,[layout.door.x,1.25,layout.door.z],[1.4,2.4,.5],'meeting','Meeting Room');

  const sales = layout.name === 'BeliFlow Sales office';
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width=1024; boardCanvas.height=408;
  const boardTex=new THREE.CanvasTexture(boardCanvas);
  boardTex.colorSpace=THREE.SRGBColorSpace;
  boardTex.anisotropy=maxAniso;
  const boardPosition: XYZ = sales ? [1,1.84,-9.604] : [5,1.84,-5.55];
  surface(scene,new THREE.MeshBasicMaterial({map:boardTex}),3.30,1.32,boardPosition);
  function drawBoard(cards: BoardCard[]) {
    const c=boardCanvas.getContext('2d')!;
    c.fillStyle='#f4f2e8'; c.fillRect(0,0,1024,408);
    c.fillStyle='#24463d'; c.font='600 38px system-ui';
    c.fillText(sales ? 'Sales team call board' : 'Product planning',42,66);
    cards.forEach(({heading,line},i) => {
      const x=42+i*318;
      c.fillStyle=['#d8e3d5','#ebe0c6','#dfdce8'][i%3]; c.fillRect(x,103,294,231);
      c.fillStyle='#29443a'; c.font='600 25px system-ui'; c.fillText(heading,x+20,155,256);
      c.font='22px system-ui'; c.fillText(line,x+20,224,256);
    });
    boardTex.needsUpdate=true;
  }
  // The supplied desk has two fused monitors. Fit a live face inside each existing bezel.
  const screenFace = new THREE.PlaneGeometry(0.84, 0.50);
  const blank = new THREE.MeshBasicMaterial({ color: 0x11151b });
  function attachDisplays(base: THREE.Vector3, scale: number, mat: THREE.Material, target: 'pc_desk' | 'pc_colleague') {
    const stand = new THREE.Group();
    stand.position.set(base.x, layout.furnitureBase, base.z);
    stand.scale.setScalar(scale);
    scene.add(stand);
    const faces = [-0.248, 0.624].map(x => {
      const face = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(screenFace, mat);
      face.position.set(x, 1.231, -0.393);
      face.userData = { interactType: target, label: target === 'pc_desk' ? 'Work laptop' : 'Side PC (Sales Alex)' };
      stand.add(face);
      interactables.push(face);
      return face;
    });
    if (target === 'pc_desk') return faces;
    // The small display at the left is also baked into the mesh and tilts on both axes.
    const sideDisplay = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(
      new THREE.PlaneGeometry(0.46, 0.30), mat);
    sideDisplay.position.set(-0.973, 0.992, -0.385);
    sideDisplay.rotation.set(-0.4, 0.36, 0, 'YXZ');
    sideDisplay.userData = { ...faces[0].userData };
    stand.add(sideDisplay);
    interactables.push(sideDisplay);
    return [...faces, sideDisplay];
  }
  attachDisplays(layout.side, layout.sideScale, sideMonitorMat, 'pc_colleague');
  const deskFaces = attachDisplays(layout.desk, 1, deskMonitorMat, 'pc_desk');
  return { interactables, deskLaptopGroup, meetingLaptopGroup, carriedLaptop, deskDockHitProxy,
    meetingHdmiLooseGroup, meetingHdmiLedMat, meetingHdmiHitProxy, deskMonitorCanvas, deskMonitorTexture,
    deskMonitorMat, sideMonitorCanvas, sideMonitorTexture, sideMonitorMat, phoneHandset, phoneLedMat,
    slideCanvas, slideTexture, contactShadowTex, drawBoard,
    setDockedDisplays(docked: boolean) {
      for (const face of deskFaces) {
        face.material = docked ? deskMonitorMat : blank;
        face.userData.interactType = docked ? 'pc_desk' : 'desk_dock';
        face.userData.label = docked ? 'Work laptop' : 'Laptop dock';
      }
    },
    dispose() { blank.dispose(); contactShadowTex.dispose(); }
  };
}
