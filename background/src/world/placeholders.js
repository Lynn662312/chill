// Procedural low-poly stand-ins for every asset type. Each builder returns a
// THREE.Group with its front facing +Z, base on y = 0, footprint centred on
// the origin — the same convention used for GLB models in config/assets.js.
//
// Meshes named 'screen' or 'board' are display surfaces: env.setSurface() can
// put a teammate's canvas / image on them without touching this file.
import * as THREE from 'three';
import { textTexture } from './materials.js';
import { mergeStaticMeshes } from './merge.js';

const unit = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 14);
const sphere = new THREE.IcosahedronGeometry(1, 1);

function add(parent, geo, mat, [sx, sy, sz], [x, y, z], name) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  if (name) m.name = name;
  parent.add(m);
  return m;
}
const B = (p, mat, size, pos, name) => add(p, unit, mat, size, pos, name);
const C = (p, mat, size, pos, name) => add(p, cyl, mat, size, pos, name);

function screenPlane(parent, w, h, pos, texture, name = 'screen') {
  const mat = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(...pos);
  m.name = name;
  parent.add(m);
  return m;
}

/**
 * @param extraBuilders  Optional { [type]: (group, materials) => void } supplied by a module
 *                       (options.placeholderBuilders). They add new types or override built-in ones.
 */
export function createPlaceholderFactory(M, layout, extraBuilders = {}) {
  const desktopTex = textTexture([{ text: layout.company.name, font: '600 40px system-ui', color: '#e8f1f0' }, { text: 'Workspace', font: '400 26px system-ui', color: '#9fc0bb' }], { width: 256, height: 160, bg: '#23443f' });
  const slideTex = textTexture([
    { text: layout.company.name, font: '700 64px "Segoe UI", system-ui', color: '#ffffff' },
    { text: 'Team meeting', font: '400 40px "Segoe UI", system-ui', color: '#cfe3df' },
  ], { width: 640, height: 360, bg: '#2c5852' });

  const monitor = (g, x, y, z, rotY = 0, w = 0.56, h = 0.33) => {
    const m = new THREE.Group();
    m.position.set(x, y, z); m.rotation.y = rotY; g.add(m);
    B(m, M.black, [0.05, 0.2, 0.05], [0, 0.1, -0.03]);
    B(m, M.black, [0.22, 0.015, 0.16], [0, 0.008, -0.03]);
    B(m, M.black, [w + 0.03, h + 0.03, 0.03], [0, 0.2 + h / 2, 0]);
    screenPlane(m, w, h, [0, 0.2 + h / 2, 0.017], desktopTex);
    return m;
  };
  const keyboard = (g, x, y, z) => B(g, M.charcoal, [0.42, 0.02, 0.14], [x, y + 0.01, z]);

  const builders = {
    officeChair(g) {
      C(g, M.charcoal, [0.04, 0.42, 0.04], [0, 0.24, 0]);
      for (let i = 0; i < 5; i++) {
        const leg = B(g, M.charcoal, [0.04, 0.035, 0.32], [0, 0.05, 0]);
        leg.rotation.y = (i / 5) * Math.PI * 2;
        leg.position.set(Math.sin(leg.rotation.y) * 0.15, 0.05, Math.cos(leg.rotation.y) * 0.15);
      }
      B(g, M.black, [0.5, 0.08, 0.48], [0, 0.48, 0.02]);
      const back = B(g, M.black, [0.46, 0.55, 0.06], [0, 0.82, -0.22]);
      back.rotation.x = -0.12;
      for (const s of [-1, 1]) B(g, M.charcoal, [0.05, 0.05, 0.3], [s * 0.27, 0.68, 0.02]);
    },

    workstation(g) {
      B(g, M.wood, [1.6, 0.04, 0.75], [0, 0.73, -0.25]);
      for (const s of [-1, 1]) B(g, M.greyLight, [0.04, 0.71, 0.7], [s * 0.78, 0.355, -0.25]);
      B(g, M.greyLight, [0.42, 0.6, 0.6], [0.55, 0.3, -0.25]);
      B(g, M.fabric, [1.6, 0.5, 0.04], [0, 1.0, -0.64]);
      monitor(g, -0.3, 0.75, -0.45); monitor(g, 0.3, 0.75, -0.45);
      keyboard(g, 0, 0.75, -0.12);
      const chair = new THREE.Group(); chair.position.set(0, 0, 0.45); chair.rotation.y = Math.PI;
      builders.officeChair(chair); g.add(chair);
    },

    workstationRow(g) {
      for (const z of [-2.6, 0, 2.6]) {
        const w = new THREE.Group(); w.position.z = z; w.rotation.y = 0; builders.workstation(w); g.add(w);
      }
    },

    executiveDesk(g) {
      B(g, M.wood, [1.9, 0.05, 0.9], [0, 0.735, 0]);
      B(g, M.woodDark, [1.8, 0.55, 0.03], [0, 0.42, 0.38]);
      B(g, M.woodDark, [0.45, 0.7, 0.8], [-0.7, 0.35, 0]);
      B(g, M.charcoal, [0.04, 0.7, 0.8], [0.9, 0.35, 0]);
      monitor(g, 0.2, 0.76, -0.2, Math.PI, 0.6, 0.35);
      keyboard(g, 0.2, 0.76, -0.25);
    },

    receptionDesk(g) {
      B(g, M.white, [3.4, 1.05, 0.12], [0, 0.525, 0.38]);             // front fascia
      B(g, M.wood, [3.5, 0.04, 0.34], [0, 1.07, 0.32]);                // transaction ledge
      B(g, M.wood, [3.3, 0.04, 0.7], [0, 0.74, -0.05]);                // work surface
      for (const s of [-1, 1]) B(g, M.white, [0.12, 1.05, 0.8], [s * 1.7, 0.525, 0]);
      B(g, M.wallAccent, [3.0, 0.08, 0.01], [0, 0.55, 0.445]);           // accent stripe
      monitor(g, -0.5, 0.76, 0.12, Math.PI, 0.5, 0.3);
      keyboard(g, -0.5, 0.76, -0.12);
    },

    meetingTable(g) {
      B(g, M.wood, [4.0, 0.05, 1.4], [0, 0.735, 0]);
      for (const x of [-1.3, 1.3]) {
        B(g, M.charcoal, [0.12, 0.7, 0.9], [x, 0.36, 0]);
        B(g, M.charcoal, [0.5, 0.03, 1.0], [x, 0.015, 0]);
      }
      B(g, M.charcoal, [0.3, 0.02, 0.12], [0, 0.765, 0]); // cable port
    },

    presentationScreen(g) {
      B(g, M.wood, [2.4, 0.6, 0.42], [0, 0.3, 0]);
      B(g, M.black, [2.06, 1.2, 0.06], [0, 1.6, -0.12]);
      screenPlane(g, 1.98, 1.12, [0, 1.6, -0.085], slideTex);
      B(g, M.black, [0.3, 0.05, 0.1], [0.6, 0.62, 0.08]); // conference camera/soundbar
    },

    planningBoard(g) {
      B(g, M.frameLight, [3.1, 1.5, 0.04], [0, 1.45, 0]);
      const boardTex = textTexture([{ text: 'TO DO          IN PROGRESS          DONE', font: '600 34px "Segoe UI", system-ui', color: '#41524f' }], { width: 1024, height: 120, bg: '#fbfbf8' });
      const board = screenPlane(g, 3.0, 1.4, [0, 1.45, 0.021], boardTex, 'board');
      board.material = new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: 0.3 });
      screenPlane(g, 2.9, 0.33, [0, 2.0, 0.023], boardTex, 'boardHeader');
      const notes = ['#f6d36b', '#9fd3c7', '#f2a8a0', '#b9c8f0'];
      for (let col = 0; col < 3; col++) {
        for (let i = 0; i < 4 - col; i++) {
          const n = B(g, M.solid(notes[(col + i) % 4], 0.9), [0.24, 0.2, 0.005], [-1.0 + col * 1.0 + (i % 2) * 0.3 - 0.15, 1.6 - Math.floor(i / 2) * 0.27, 0.026], 'note');
          n.castShadow = false;
        }
      }
      for (const x of [-0.5, 0.5]) B(g, M.charcoal, [0.004, 1.1, 0.004], [x, 1.35, 0.024], 'divider');
      B(g, M.frameLight, [1.0, 0.03, 0.08], [0.6, 0.68, 0.05]); // marker tray
    },

    computer(g) {
      monitor(g, 0, 0, -0.05);
      keyboard(g, 0, 0, 0.2);
    },

    telephone(g) {
      B(g, M.charcoal, [0.2, 0.05, 0.18], [0, 0.025, 0]);
      const top = B(g, M.charcoal, [0.12, 0.02, 0.1], [0.03, 0.06, 0.02]);
      top.rotation.x = -0.3;
      B(g, M.black, [0.05, 0.035, 0.19], [-0.08, 0.07, 0]);
      B(g, M.screenOff, [0.07, 0.004, 0.04], [0.04, 0.074, -0.04]);
    },

    documents(g) {
      for (let i = 0; i < 5; i++) {
        const p = B(g, M.paper, [0.21, 0.006, 0.297], [Math.sin(i) * 0.01, 0.003 + i * 0.006, Math.cos(i * 2) * 0.01]);
        p.rotation.y = (i - 2) * 0.04;
      }
      B(g, M.solid('#2f6f8f', 0.8), [0.23, 0.012, 0.31], [0.27, 0.006, 0.02]).rotation.y = 0.2;
      B(g, M.solid('#c8553d', 0.8), [0.23, 0.012, 0.31], [0.27, 0.018, 0.02]).rotation.y = 0.1;
    },

    sofa(g) {
      B(g, M.fabric, [2.0, 0.4, 0.85], [0, 0.2, 0]);
      B(g, M.fabric, [2.0, 0.45, 0.2], [0, 0.6, -0.33]);
      for (const s of [-1, 1]) B(g, M.fabric, [0.18, 0.25, 0.85], [s * 0.91, 0.52, 0]);
      for (const s of [-1, 1]) B(g, M.fabricWarm, [0.42, 0.36, 0.12], [s * 0.45, 0.6, -0.18]).rotation.x = -0.25;
    },

    coffeeTable(g) {
      B(g, M.wood, [1.0, 0.04, 0.55], [0, 0.4, 0]);
      for (const [x, z] of [[-0.45, -0.22], [0.45, -0.22], [-0.45, 0.22], [0.45, 0.22]]) B(g, M.charcoal, [0.03, 0.38, 0.03], [x, 0.19, z]);
      const docs = new THREE.Group();
      docs.position.set(-0.15, 0.42, 0);
      builders.documents(docs);
      g.add(docs);
    },

    plant(g) {
      C(g, M.pot, [0.22, 0.45, 0.22], [0, 0.225, 0]);
      C(g, M.solid('#4a3b2c', 1), [0.2, 0.02, 0.2], [0, 0.45, 0]);
      const leaves = [[0, 0.95, 0, 0.32], [0.14, 0.75, 0.08, 0.24], [-0.12, 0.8, -0.06, 0.26], [0.05, 1.2, -0.05, 0.22], [-0.08, 0.65, 0.12, 0.2]];
      leaves.forEach(([x, y, z, r], i) => add(g, sphere, i % 2 ? M.leafLight : M.leaf, [r, r * 1.3, r], [x, y, z]));
    },

    cabinet(g) {
      B(g, M.white, [1.6, 0.95, 0.45], [0, 0.475, 0]);
      B(g, M.wood, [1.62, 0.03, 0.47], [0, 0.965, 0]);
      for (const x of [-0.4, 0.4]) B(g, M.charcoal, [0.2, 0.015, 0.01], [x, 0.8, 0.23]);
      B(g, M.grey, [0.002, 0.9, 0.002], [0, 0.47, 0.226]);
    },

    pantryCounter(g) {
      B(g, M.white, [3.0, 0.88, 0.62], [0, 0.44, 0]);
      B(g, M.stone, [3.04, 0.04, 0.65], [0, 0.9, 0]);
      B(g, M.white, [3.0, 0.7, 0.35], [0, 1.85, -0.14]);
      B(g, M.frameLight, [0.5, 0.02, 0.36], [-0.7, 0.91, 0]);
      C(g, M.frameLight, [0.015, 0.25, 0.015], [-0.7, 1.05, -0.2]);
      B(g, M.black, [0.32, 0.4, 0.36], [0.6, 1.12, -0.05]);       // coffee machine
      C(g, M.solid('#d9dcdd', 0.3, 0.6), [0.08, 0.22, 0.08], [1.1, 1.03, 0]); // kettle
      for (let i = 0; i < 3; i++) C(g, M.white, [0.04, 0.09, 0.04], [0.1 + i * 0.1, 0.965, 0.15]);
    },

    printer(g) {
      B(g, M.greyLight, [0.62, 0.75, 0.55], [0, 0.375, 0]);
      B(g, M.charcoal, [0.6, 0.18, 0.5], [0, 0.85, -0.02]);
      B(g, M.screenOff, [0.18, 0.02, 0.12], [0.18, 0.95, 0.18]).rotation.x = -0.4;
    },

    waterDispenser(g) {
      B(g, M.white, [0.32, 1.0, 0.32], [0, 0.5, 0]);
      C(g, M.solid('#9dc6e0', 0.1), [0.13, 0.42, 0.13], [0, 1.22, 0]);
    },
  };

  return {
    types: [...new Set([...Object.keys(builders), ...Object.keys(extraBuilders)])],
    /** Build a placeholder group for `type`. Unknown types become a labelled crate. */
    create(type) {
      const g = new THREE.Group();
      g.name = 'placeholder:' + type;
      const build = extraBuilders[type] ? (grp) => extraBuilders[type](grp, M) : builders[type];
      (build || ((grp) => B(grp, M.grey, [0.6, 0.6, 0.6], [0, 0.3, 0])))(g);
      mergeStaticMeshes(g);
      g.userData.placeholder = type;
      return g;
    },
    dispose() { desktopTex.dispose(); slideTex.dispose(); },
  };
}
