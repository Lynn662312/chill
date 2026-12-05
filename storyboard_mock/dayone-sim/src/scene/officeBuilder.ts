import * as THREE from 'three';
import type { MissionLayout } from './workplace';
import { createContactShadowTexture, createDynamicMonitorCanvas } from './textures';

export interface OfficeInteractables {
  interactables: THREE.Object3D[];
  setDockedDisplays: (docked: boolean) => void;
  deskLaptopGroup: THREE.Group;
  meetingLaptopGroup: THREE.Group;
  deskDockHitProxy: THREE.Mesh;
  meetingHdmiLooseGroup: THREE.Group;
  meetingHdmiLedMat: THREE.MeshStandardMaterial;
  meetingHdmiHitProxy: THREE.Mesh;
  deskMonitorCanvas: HTMLCanvasElement;
  deskMonitorTexture: THREE.CanvasTexture;
  deskMonitorMat: THREE.MeshStandardMaterial;
  sideMonitorCanvas: HTMLCanvasElement;
  sideMonitorTexture: THREE.CanvasTexture;
  sideMonitorMat: THREE.MeshStandardMaterial;
  phoneHandset: THREE.Group;
  phoneLedMat: THREE.MeshStandardMaterial;
  slideCanvas: HTMLCanvasElement;
  slideTexture: THREE.CanvasTexture;
  contactShadowTex: THREE.CanvasTexture;
  dispose: () => void;
}

// These are the interactive storyboard devices. The selected workplace supplies the furniture and shell.
export function buildMissionProps(
  scene: THREE.Scene,
  renderer: THREE.WebGLRenderer,
  layout: MissionLayout,
): OfficeInteractables {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const interactables: THREE.Object3D[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTexs.push(t);
    return t;
  };
  const contactShadowTex = trackTex(createContactShadowTexture());
  const darkMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x232830, roughness: 0.34, metalness: 0.72 }));
  const brushedMetalMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.24, metalness: 0.84 }));
  const brassMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc59a54, roughness: 0.28, metalness: 0.82 }));

  const deskGroup = new THREE.Group();
  deskGroup.position.copy(layout.desk);
  // Source device coordinates use a desktop at 0.77 m.
  deskGroup.position.y -= 0.77;
  scene.add(deskGroup);

  // --- CLICKABLE 3D PORTABLE LAPTOP ON TOP OF DESK ---
  const deskLaptopGroup = new THREE.Group();
  deskLaptopGroup.position.set(0.81, 0.778, 0.15);
  deskGroup.add(deskLaptopGroup);

  const laptopSilverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.72 })
  );
  const laptopKeyMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.62, metalness: 0.15 })
  );

  // Slim aluminum laptop base
  const laptopBase = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.016, 0.31)),
    laptopSilverMat
  );
  laptopBase.position.y = 0.008;
  laptopBase.castShadow = true;
  deskLaptopGroup.add(laptopBase);

  // Recessed dark keyboard bed & trackpad
  const laptopKeys = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.4, 0.004, 0.145)),
    laptopKeyMat
  );
  laptopKeys.position.set(0, 0.017, -0.045);
  deskLaptopGroup.add(laptopKeys);

  const laptopTrackpad = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.13, 0.003, 0.085)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.5 }))
  );
  laptopTrackpad.position.set(0, 0.017, 0.088);
  deskLaptopGroup.add(laptopTrackpad);

  // Hinged display lid angled toward player
  const laptopLidGroup = new THREE.Group();
  laptopLidGroup.position.set(0, 0.016, -0.15);
  laptopLidGroup.rotation.x = -0.22;
  deskLaptopGroup.add(laptopLidGroup);

  const monitorFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.3, 0.012)),
    laptopSilverMat
  );
  monitorFrame.position.set(0, 0.15, 0);
  monitorFrame.castShadow = true;
  laptopLidGroup.add(monitorFrame);

  const screenBezelInset = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.445, 0.285, 0.004)),
    darkMetalMat
  );
  screenBezelInset.position.set(0, 0.15, 0.006);
  laptopLidGroup.add(screenBezelInset);

  const { canvas: deskMonitorCanvas, texture: deskMonitorTexture } =
    createDynamicMonitorCanvas(maxAniso);
  trackTex(deskMonitorTexture);
  const deskMonitorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: deskMonitorTexture,
      emissive: 0xffffff,
      emissiveMap: deskMonitorTexture,
      emissiveIntensity: 0.04,
      roughness: 0.2,
    })
  );
  const monitorScreenMesh = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.425, 0.255)),
    deskMonitorMat
  );
  monitorScreenMesh.position.set(0, 0.152, 0.009);
  laptopLidGroup.add(monitorScreenMesh);

  // USB-C desk docking hub (stays on desk — click to put carried laptop back on desk!)
  const deskDock = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.11, 0.016, 0.055)), darkMetalMat);
  deskDock.position.set(0.49, 0.78, 0.02);
  deskGroup.add(deskDock);

  const deskDockHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.46, 0.16, 0.36)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  deskDockHitProxy.position.set(0.71, 0.84, 0.14);
  deskDockHitProxy.userData = {
    interactType: 'desk_dock',
    label: 'Place Laptop Back on Desk',
    highlightMesh: deskDock,
  };
  deskGroup.add(deskDockHitProxy);
  interactables.push(deskDockHitProxy);

  // --- CLICKABLE 3D HOLDABLE SMARTPHONE (ANDROID) ON DESK ---
  const mobilePhoneGroup = new THREE.Group();
  mobilePhoneGroup.position.set(0.19, 0.778, 0.4);
  mobilePhoneGroup.rotation.y = -0.24;
  deskGroup.add(mobilePhoneGroup);

  const mobileBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.082, 0.01, 0.165)),
    darkMetalMat
  );
  mobileBody.castShadow = true;
  mobilePhoneGroup.add(mobileBody);

  const mobileScreen = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.072, 0.15)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        roughness: 0.15,
      })
    )
  );
  mobileScreen.position.y = 0.006;
  mobileScreen.rotation.x = -Math.PI / 2;
  mobilePhoneGroup.add(mobileScreen);

  const mobileHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.12, 0.22)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  mobileHitProxy.position.y = 0.04;
  mobileHitProxy.userData = {
    interactType: 'mobile_phone',
    label: 'My Android Phone',
    highlightMesh: mobileBody,
  };
  mobilePhoneGroup.add(mobileHitProxy);
  interactables.push(mobileHitProxy);

  // Invisible click proxy for Laptop on Desk
  const pcHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.38, 0.42)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  pcHitProxy.position.set(0, 0.18, -0.02);
  pcHitProxy.userData = {
    interactType: 'pc_desk',
    label: 'Work Laptop (Open / Carry)',
    highlightMesh: monitorFrame,
  };
  deskLaptopGroup.add(pcHitProxy);
  interactables.push(pcHitProxy);

  // --- CLICKABLE 3D DESK TELEPHONE (Liftable Handset + LED) ---
  const phoneGroup = new THREE.Group();
  phoneGroup.position.set(-0.9, 0.77, 0.3);
  phoneGroup.rotation.y = -0.35;
  deskGroup.add(phoneGroup);

  const phoneBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.065, 0.22)), darkMetalMat);
  phoneBase.position.y = 0.032;
  phoneBase.rotation.x = 0.14;
  phoneBase.castShadow = true;
  phoneGroup.add(phoneBase);

  const phoneDisplay = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.11, 0.05)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.45 }))
  );
  phoneDisplay.position.set(0.04, 0.072, -0.04);
  phoneDisplay.rotation.x = -Math.PI / 2 + 0.14;
  phoneGroup.add(phoneDisplay);

  const phoneLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 1.1,
      roughness: 0.2,
    })
  );
  const phoneLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.011, 10, 10)), phoneLedMat);
  phoneLed.position.set(0.09, 0.074, -0.075);
  phoneGroup.add(phoneLed);

  // Liftable handset group
  const phoneHandset = new THREE.Group();
  phoneHandset.position.set(-0.075, 0.082, 0.0);
  phoneGroup.add(phoneHandset);

  const handsetBar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.048, 0.036, 0.22)), darkMetalMat);
  handsetBar.castShadow = true;
  phoneHandset.add(handsetBar);
  for (const hz of [-0.088, 0.088]) {
    const cap = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.035, 12)), darkMetalMat);
    cap.position.set(0, -0.012, hz);
    phoneHandset.add(cap);
  }

  const phoneHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.2, 0.3)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  phoneHitProxy.position.set(0, 0.09, 0);
  phoneHitProxy.userData = {
    interactType: 'phone',
    label: 'Desk Phone',
    highlightMesh: phoneBase,
  };
  phoneGroup.add(phoneHitProxy);
  interactables.push(phoneHitProxy);

  // Clickable 3D DayOne Handbook (Hover & Click to read passwords & guide)
  const handbookGroup = new THREE.Group();
  handbookGroup.position.set(-0.48, 0.775, 0.35);
  handbookGroup.rotation.y = 0.18;
  deskGroup.add(handbookGroup);

  const bookCoverMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.55, metalness: 0.08 })
  );
  const bookCover = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.22, 0.028, 0.29)), bookCoverMat);
  bookCover.position.y = 0.014;
  bookCover.castShadow = true;
  handbookGroup.add(bookCover);

  const bookPages = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.205, 0.02, 0.275)),
    trackMat(new THREE.MeshStandardMaterial({ color: 0xfbf7ee, roughness: 0.88 }))
  );
  bookPages.position.set(0.008, 0.014, 0);
  handbookGroup.add(bookPages);

  const bookBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.006, 0.045)), brassMat);
  bookBand.position.set(0, 0.03, -0.04);
  handbookGroup.add(bookBand);

  const handbookHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.32, 0.14, 0.36)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  handbookHitProxy.position.set(0, 0.05, 0);
  handbookHitProxy.userData = {
    interactType: 'handbook',
    label: 'Handbook (Click to Read)',
    highlightMesh: bookCover,
  };
  handbookGroup.add(handbookHitProxy);
  interactables.push(handbookHitProxy);

  const pen = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.006, 0.006, 0.16, 8)), brassMat);
  pen.rotation.z = Math.PI / 2;
  pen.rotation.y = 0.42;
  pen.position.set(-0.29, 0.79, 0.37);
  deskGroup.add(pen);

  const confTable = new THREE.Group();
  confTable.position.copy(layout.hdmi);
  confTable.position.y -= 0.79;
  confTable.rotation.y = layout.meetingYaw;
  scene.add(confTable);

  // Available Meeting Room HDMI Table Hub + Loose Clickable HDMI Cable (always visible until laptop plugs in!)
  const hdmiTableBox = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.22, 0.022, 0.14)),
    darkMetalMat
  );
  hdmiTableBox.position.set(0.32, 0.798, -0.02);
  confTable.add(hdmiTableBox);

  const meetingHdmiLedMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.2,
      roughness: 0.25,
    })
  );
  const hdmiTableLed = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.012, 10, 10)),
    meetingHdmiLedMat
  );
  hdmiTableLed.position.set(0.38, 0.812, -0.02);
  confTable.add(hdmiTableLed);

  const meetingHdmiLooseGroup = new THREE.Group();
  meetingHdmiLooseGroup.position.set(0.24, 0.795, 0.24);
  confTable.add(meetingHdmiLooseGroup);

  const looseCord = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8)),
    darkMetalMat
  );
  looseCord.rotation.x = Math.PI / 2;
  looseCord.rotation.z = 0.22;
  looseCord.position.set(0.04, 0.006, -0.1);
  meetingHdmiLooseGroup.add(looseCord);

  const hdmiPlugBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.036, 0.016, 0.065)),
    darkMetalMat
  );
  hdmiPlugBody.position.set(0, 0.01, 0.075);
  meetingHdmiLooseGroup.add(hdmiPlugBody);

  const hdmiPlugTip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.026, 0.01, 0.024)),
    brushedMetalMat
  );
  hdmiPlugTip.position.set(0, 0.01, 0.118);
  meetingHdmiLooseGroup.add(hdmiPlugTip);

  const meetingHdmiHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.55, 0.28, 0.55)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  meetingHdmiHitProxy.position.set(-0.08, 0.1, 0.08);
  meetingHdmiHitProxy.userData = {
    interactType: 'meeting_hdmi',
    label: 'HDMI Cable (Bring Laptop to Plug In)',
    highlightMesh: hdmiPlugBody,
  };
  meetingHdmiLooseGroup.add(meetingHdmiHitProxy);
  interactables.push(meetingHdmiHitProxy);

  // Meeting Room Plug-in Laptop (visible once player carries laptop here & plugs into HDMI!)
  const meetingLaptopGroup = new THREE.Group();
  meetingLaptopGroup.position.set(0, 0.792, 0.36);
  meetingLaptopGroup.visible = false;
  confTable.add(meetingLaptopGroup);

  const mBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.016, 0.31)), laptopSilverMat);
  mBase.position.y = 0.008;
  meetingLaptopGroup.add(mBase);

  const mKeys = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.4, 0.004, 0.145)), laptopKeyMat);
  mKeys.position.set(0, 0.017, -0.045);
  meetingLaptopGroup.add(mKeys);

  const mLid = new THREE.Group();
  mLid.position.set(0, 0.016, -0.15);
  mLid.rotation.x = -0.22;
  meetingLaptopGroup.add(mLid);

  const mFrame = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.3, 0.012)), laptopSilverMat);
  mFrame.position.set(0, 0.15, 0);
  mLid.add(mFrame);

  const mScreen = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.425, 0.255)), deskMonitorMat);
  mScreen.position.set(0, 0.152, 0.009);
  mLid.add(mScreen);

  // Plugged-in HDMI cable linking laptop side port straight into the table HDMI box
  const hdmiCable = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.014, 0.012, 0.42)), darkMetalMat);
  hdmiCable.position.set(0.26, 0.01, -0.17);
  hdmiCable.rotation.y = 0.28;
  meetingLaptopGroup.add(hdmiCable);

  const pluggedConnector = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.016, 0.032)), brushedMetalMat);
  pluggedConnector.position.set(0.245, 0.01, 0.02);
  meetingLaptopGroup.add(pluggedConnector);

  const meetingLaptopHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.56, 0.38, 0.42)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  meetingLaptopHitProxy.position.set(0, 0.18, -0.02);
  meetingLaptopHitProxy.userData = {
    interactType: 'pc_desk',
    label: 'Connected Laptop (HDMI Plugged In)',
    highlightMesh: mFrame,
  };
  meetingLaptopGroup.add(meetingLaptopHitProxy);
  interactables.push(meetingLaptopHitProxy);

  const display = new THREE.Group();
  display.position.copy(layout.display);
  display.rotation.y = layout.meetingYaw;
  scene.add(display);
  const slideCanvas = document.createElement('canvas');
  slideCanvas.width = 1024;
  slideCanvas.height = 576;
  const slideTexture = trackTex(new THREE.CanvasTexture(slideCanvas));
  slideTexture.colorSpace = THREE.SRGBColorSpace;
  slideTexture.anisotropy = maxAniso;

  const screenBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.38, 1.94, 0.08)), darkMetalMat);
  screenBezel.castShadow = true;
  display.add(screenBezel);

  const screenSurface = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(3.22, 1.81)),
    trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: slideTexture,
        emissive: 0xffffff,
        emissiveMap: slideTexture,
        emissiveIntensity: 0.16,
        roughness: 0.35,
      })
    )
  );
  screenSurface.position.z = 0.05;
  display.add(screenSurface);

  // Clickable Meeting Room entry proxy (visible from desk view)
  const meetingHitProxy = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.4, 2.4, 0.5)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false }))
  );
  meetingHitProxy.position.copy(layout.door);
  meetingHitProxy.position.y = 1.25;
  meetingHitProxy.userData = { interactType: 'meeting', label: 'Meeting Room', highlightMesh: screenBezel };
  scene.add(meetingHitProxy);
  interactables.push(meetingHitProxy);

  const { canvas: sideMonitorCanvas, texture: sideMonitorTexture } =
    createDynamicMonitorCanvas(maxAniso);
  trackTex(sideMonitorTexture);
  const sideMonitorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: sideMonitorTexture,
      emissive: 0xffffff,
      emissiveMap: sideMonitorTexture,
      emissiveIntensity: 0.04,
      roughness: 0.24,
    })
  );
  // The supplied desk has two fused monitors. Fit a live face inside each existing bezel.
  const screenFace = trackGeo(new THREE.PlaneGeometry(0.84, 0.50));
  const blank = trackMat(new THREE.MeshBasicMaterial({ color: 0x11151b }));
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
    // The small display at the left is also baked into the mesh and tilts on both axes.
    const sideDisplay = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(
      trackGeo(new THREE.PlaneGeometry(0.46, 0.30)), mat);
    sideDisplay.position.set(-0.973, 0.992, -0.385);
    sideDisplay.rotation.set(-0.4, 0.36, 0, 'YXZ');
    sideDisplay.userData = { ...faces[0].userData };
    stand.add(sideDisplay);
    interactables.push(sideDisplay);
    return [...faces, sideDisplay];
  }
  attachDisplays(layout.side, layout.sideScale, sideMonitorMat, 'pc_colleague');
  const deskFaces = attachDisplays(layout.desk, 1, deskMonitorMat, 'pc_desk');
  return {
    interactables,
    setDockedDisplays(docked) {
      for (const face of deskFaces) {
        face.material = docked ? deskMonitorMat : blank;
        face.userData.interactType = docked ? 'pc_desk' : 'desk_dock';
        face.userData.label = docked ? 'Work laptop' : 'Laptop dock';
      }
    },
    deskLaptopGroup,
    meetingLaptopGroup,
    deskDockHitProxy,
    meetingHdmiLooseGroup,
    meetingHdmiLedMat,
    meetingHdmiHitProxy,
    deskMonitorCanvas,
    deskMonitorTexture,
    deskMonitorMat,
    sideMonitorCanvas,
    sideMonitorTexture,
    sideMonitorMat,
    phoneHandset,
    phoneLedMat,
    slideCanvas,
    slideTexture,
    contactShadowTex,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
    },
  };
}
