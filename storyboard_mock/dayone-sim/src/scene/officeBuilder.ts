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
  const inlay = prop(desk,'desk-inlay',[0,0,0]);
  const keyboard = prop(desk,'keyboard',[.06,.006,.32]);
  keyboard.name = 'desk_keyboard';
  // The cleaned scan retains tall underside fragments. Keep its 44 cm width and a 35 mm profile.
  keyboard.scale.y = 0.65;
  const deskLaptopGroup = laptop(desk,[.81,.006,.15]);
  const deskLaptopHit = hit(deskLaptopGroup,[0,.18,-.02],[.56,.38,.42],'pc_desk','Work laptop');
  const dock = prop(desk,'dock',[.49,.004,.02]);
  const deskDockHitProxy = hit(desk,[.71,.08,.14],[.46,.16,.36],'desk_dock','Laptop dock');
  const mobile = prop(desk,'smartphone',[.53,.006,.47],-.24);
  const mobileHit = hit(mobile,[0,.035,0],[.14,.09,.19],'mobile_phone','Your phone');

  const phone = group(desk,[-.9,.002,.30]);
  phone.rotation.y = -.35;
  const phoneHandset = group(phone,[-.075,.082,0]);
  models.mount(phone,interiorFile('telephone'), model => {
    const receiver = model.getObjectByName('Handset');
    if (!receiver) throw new Error('Missing telephone receiver');
    phoneHandset.add(receiver);
  });
  const phoneLedMat = led(phone,[.094,.067,-.067],0x10b981);
  const phoneHit = hit(phone,[0,.09,0],[.32,.2,.30],'phone','Desk phone');
  const book=prop(desk,'handbook',[-.52,.004,.41],.18);
  const handbookHit = hit(book,[0,.05,0],[.32,.14,.36],'handbook','Handbook');
  const pen = prop(desk,'pen',[-.68,.005,.42],.42);

  const conference = group(scene,layout.hdmi.toArray());
  conference.rotation.y = layout.meetingYaw;
  const hub=prop(conference,'hdmi-hub',[.32,.001,-.02]);
  const meetingHdmiLedMat=led(hub,[.06,.030,-.022],0xf59e0b);
  // The cable's fixed end stays in the hub; only the connector end moves.
  const meetingHdmiLooseGroup=prop(conference,'hdmi-loose',[.24,.005,.24]);
  const meetingHdmiHitProxy=hit(conference,[.25,.06,.26],[.34,.12,.34],'meeting_hdmi','HDMI cable');
  const hubPortLocal = new THREE.Vector3(.32,.017,0);
  const meetingLaptopGroup=laptop(conference,[0,.003,.36]);
  meetingLaptopGroup.visible=false;
  // The plugged-in cable only shows once the connector is in the laptop's port.
  const meetingConnectedCable = prop(meetingLaptopGroup,'hdmi-connected',[0,0,0]);
  meetingConnectedCable.name = 'hdmi_connected_cable';
  hub.name = 'hdmi_hub';
  const meetingLaptopHit = hit(meetingLaptopGroup,[0,.18,-.02],[.56,.38,.42],'pc_desk','Your laptop');
  // Port light beside the plug: glows green once the cable is in.
  const portGlowMat = new THREE.MeshStandardMaterial({color:0x10b981, emissive:0x10b981, emissiveIntensity:0});
  const portGlow = new THREE.Mesh(new THREE.BoxGeometry(.004,.008,.03), portGlowMat);
  portGlow.position.set(.2315,.014,.03);
  meetingLaptopGroup.add(portGlow);
  // Where the laptop goes. Only clickable while the player carries the laptop.
  const meetingTableHit = hit(conference,[0,.06,.36],[.52,.12,.42],'meeting_table','Meeting table');
  meetingTableHit.visible = false;
  const carriedLaptop = laptop(scene,[0,0,0],true);
  carriedLaptop.name = 'carried_laptop';
  carriedLaptop.visible=false;

  // Cable in hand: a sagging tube from the hub port to the connector the player holds.
  const cableMat = new THREE.MeshStandardMaterial({color:0x17191d, roughness:.55, metalness:.05});
  const heldCable = new THREE.Mesh(new THREE.BufferGeometry(), cableMat);
  heldCable.visible = false;
  heldCable.castShadow = true;
  heldCable.name = 'held_hdmi_cable';
  scene.add(heldCable);
  const heldPlug = new THREE.Group();
  const plugBody = new THREE.Mesh(new THREE.BoxGeometry(.022,.016,.046), cableMat);
  const plugTip = new THREE.Mesh(new THREE.BoxGeometry(.017,.009,.016),
    new THREE.MeshStandardMaterial({color:0xc9a227, roughness:.3, metalness:.9}));
  plugTip.position.z = .03;
  heldPlug.add(plugBody, plugTip);
  heldPlug.visible = false;
  heldPlug.name = 'held_hdmi_plug';
  scene.add(heldPlug);
  const cableStart = new THREE.Vector3();
  const cableCurve = new THREE.CatmullRomCurve3([0,1,2,3,4].map(() => new THREE.Vector3()));
  const lastCableEnd = new THREE.Vector3(Infinity, 0, 0);
  function hubPortWorld(target: THREE.Vector3) {
    conference.updateMatrixWorld();
    return target.copy(hubPortLocal).applyMatrix4(conference.matrixWorld);
  }
  function setHeldCable(end: THREE.Vector3 | null, facing = 0) {
    heldCable.visible = heldPlug.visible = !!end;
    if (!end) { lastCableEnd.set(Infinity, 0, 0); return; }
    heldPlug.position.copy(end);
    heldPlug.rotation.set(-.35, facing, 0);
    if (lastCableEnd.distanceToSquared(end) < 1e-5) return;
    lastCableEnd.copy(end);
    hubPortWorld(cableStart);
    const span = Math.hypot(end.x - cableStart.x, end.z - cableStart.z);
    const pts = cableCurve.points;
    pts[0].copy(cableStart);
    // Over the table edge, then a gentle sag, then up into the hand.
    pts[1].lerpVectors(cableStart, end, .22); pts[1].y = cableStart.y + .01;
    pts[2].lerpVectors(cableStart, end, .5); pts[2].y = Math.min(cableStart.y, end.y) - .12 - span * .06;
    pts[3].lerpVectors(cableStart, end, .82); pts[3].y = end.y - .1;
    pts[4].copy(end).add(new THREE.Vector3(0, -.03, 0));
    heldCable.geometry.dispose();
    heldCable.geometry = new THREE.TubeGeometry(cableCurve, 28, .0055, 6, false);
  }

  // Subtle objective marker: a small warm star that floats over the current task.
  const starCanvas = document.createElement('canvas');
  starCanvas.width = starCanvas.height = 128;
  const sc = starCanvas.getContext('2d')!;
  sc.translate(64, 64);
  sc.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 22 : 52, a = -Math.PI / 2 + i * Math.PI / 5;
    sc.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  sc.closePath();
  sc.shadowColor = 'rgba(0,0,0,.35)'; sc.shadowBlur = 8;
  sc.fillStyle = '#f2c14e'; sc.fill();
  sc.shadowBlur = 0; sc.lineWidth = 5; sc.strokeStyle = '#fff8e6'; sc.stroke();
  const starTexture = new THREE.CanvasTexture(starCanvas);
  starTexture.colorSpace = THREE.SRGBColorSpace;
  const objectiveStar = new THREE.Sprite(new THREE.SpriteMaterial({
    map: starTexture, transparent: true, depthTest: false, depthWrite: false, opacity: .9, toneMapped: false }));
  objectiveStar.scale.setScalar(.16);
  objectiveStar.renderOrder = 999;
  objectiveStar.visible = false;
  scene.add(objectiveStar);

  const display=prop(scene,'presentation-display',layout.display.toArray(),layout.meetingYaw);
  const slideCanvas=document.createElement('canvas');
  slideCanvas.width=1024; slideCanvas.height=576;
  const slideTexture=new THREE.CanvasTexture(slideCanvas);
  slideTexture.colorSpace=THREE.SRGBColorSpace;
  slideTexture.anisotropy=maxAniso;
  surface(display,liveScreen(slideTexture,.16),3.22,1.81,[0,0,.044]).name='presentation_screen';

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
      face.userData = { interactType: target, label: target === 'pc_desk' ? 'Desk monitor' : "Sales Alex's PC" };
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
  const sideFaces = attachDisplays(layout.side, layout.sideScale, sideMonitorMat, 'pc_colleague');
  const deskFaces = attachDisplays(layout.desk, 1, deskMonitorMat, 'pc_desk');
  // Everything that rests on the desk (on its inlay) or on the meeting table, in settling order.
  // Placed heights were estimates; settleProps measures the real top.
  const resting: THREE.Object3D[] = [keyboard, deskLaptopGroup, dock, mobile, phone, book, pen,
    hub, meetingHdmiLooseGroup, meetingLaptopGroup];
  function visualBounds(object: THREE.Object3D) {
    object.updateWorldMatrix(true, true);
    const box = new THREE.Box3();
    object.traverse(child => {
      const mesh = child as THREE.Mesh;
      // Hit proxies are invisible boxes: they are not part of what you see resting on the surface.
      if (!mesh.isMesh || (mesh.material as THREE.Material).visible === false) return;
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
    });
    return box;
  }
  type SurfaceAt = (x: number, z: number, fromY: number, also: THREE.Object3D[]) => number | null;
  /** Rest each prop on the highest surface under its footprint (no floating, no sinking into the top). */
  function settleProps(surfaceAt: SurfaceAt) {
    // The inlay is the desk-top skin: its lip wraps down the desk edge, so it is authored in place
    // and only serves as the surface the desk props rest on.
    const settled: THREE.Object3D[] = [inlay];
    const report: Record<string, number> = {};
    for (const item of resting) {
      const box = visualBounds(item);
      if (box.isEmpty()) continue;
      const inset = (a: number, b: number, t: number) => a + (b - a) * t;
      let top = -Infinity;
      for (const [tx, tz] of [[.5,.5],[.15,.15],[.85,.15],[.15,.85],[.85,.85]]) {
        const y = surfaceAt(inset(box.min.x, box.max.x, tx), inset(box.min.z, box.max.z, tz), box.min.y + 0.12, settled);
        if (y !== null) top = Math.max(top, y);
      }
      // Only small corrections: a large one means the ray found something else, so leave the prop.
      const lift = top + 0.001 - box.min.y;
      if (Number.isFinite(lift) && Math.abs(lift) <= 0.06) item.position.y += lift;
      report[item.name || item.children[0]?.userData.assetId || 'prop'] = +(Number.isFinite(lift) ? lift : 0).toFixed(4);
      settled.push(item);
    }
    return report;
  }
  // Where each interaction is measured from for the 2.2 m reach rule.
  const anchors = {
    pc_desk: deskLaptopHit, meeting_laptop: meetingLaptopHit, desk_dock: deskDockHitProxy,
    mobile_phone: mobileHit, phone: phoneHit, handbook: handbookHit,
    meeting_hdmi: meetingHdmiHitProxy, meeting_table: meetingTableHit, pc_colleague: sideFaces[0],
  };
  deskLaptopGroup.name = 'desk_laptop';
  meetingLaptopGroup.name = 'meeting_laptop';
  return { settleProps, missionRoots: [desk, conference], interactables, anchors, deskLaptopGroup, meetingLaptopGroup, meetingConnectedCable, meetingLaptopHit, carriedLaptop, deskDockHitProxy,
    smartphone: mobile, meetingTableHit, portGlowMat, hubPortWorld, setHeldCable, objectiveStar,
    meetingHdmiLooseGroup, meetingHdmiLedMat, meetingHdmiHitProxy, deskMonitorCanvas, deskMonitorTexture,
    deskMonitorMat, sideMonitorCanvas, sideMonitorTexture, sideMonitorMat, phoneHandset, phoneLedMat,
    slideCanvas, slideTexture, contactShadowTex, drawBoard,
    setDockedDisplays(docked: boolean) {
      for (const face of deskFaces) {
        face.material = docked ? deskMonitorMat : blank;
        face.userData.interactType = docked ? 'pc_desk' : 'desk_dock';
        face.userData.label = docked ? 'Desk monitor' : 'Laptop dock';
        face.userData.anchor = docked ? undefined : 'desk_dock';
      }
    },
    dispose() { blank.dispose(); contactShadowTex.dispose(); starTexture.dispose(); heldCable.geometry.dispose(); }
  };
}
