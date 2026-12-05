// Player avatar, keyboard / mouse movement and the camera rig.
//   • WASD / arrow keys move relative to the camera; Shift walks faster.
//   • Drag (left or right mouse) to orbit; wheel to zoom.
//   • Click the floor to walk there; click a hotspot to walk to it and use it.
//   • Two camera modes: 'follow' (third person) and 'overview' (whole floor).
import * as THREE from 'three';
import { createFigure, animateFigure } from './people.js';

const DEG = Math.PI / 180;
const MOVE_KEYS = {
  KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b',
  KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
};

export class PlayerController {
  constructor({ scene, camera, dom, collision, cameraBlockers, room, options = {} }) {
    this.camera = camera;
    this.dom = dom;
    this.collision = collision;
    this.cameraBlockers = cameraBlockers;
    this.room = room;
    this.radius = options.radius ?? 0.3;
    this.walkSpeed = options.walkSpeed ?? 2.4;
    this.runMultiplier = options.runMultiplier ?? 1.8;
    this.enabled = true;
    this.keys = new Set();
    this.run = false;
    this.speed = 0;
    this.target = null;      // click-to-move destination {x, z, onArrive}
    this.mode = 'follow';

    this.root = new THREE.Group();
    this.root.name = 'player';
    this.visual = createFigure({ color: options.color || '#e7ecef', trousers: '#33404a', seed: 2 });
    this.root.add(this.visual);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.42, 32), new THREE.MeshBasicMaterial({ color: '#2fb38f', transparent: true, opacity: 0.85, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.015;
    this.root.add(ring);
    scene.add(this.root);

    // Click-to-move destination marker
    this.destMarker = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.22, 24), new THREE.MeshBasicMaterial({ color: '#2fb38f', transparent: true, opacity: 0.8, depthWrite: false }));
    this.destMarker.rotation.x = -Math.PI / 2;
    this.destMarker.visible = false;
    scene.add(this.destMarker);

    // Camera rig (spherical around the player's upper body)
    this.yaw = 0;
    this.pitch = 40 * DEG;
    this.distance = 7;
    this.minDistance = 2.2;
    this.maxDistance = 11;
    const span = Math.max(room.maxX - room.minX, room.maxZ - room.minZ);
    this.overview = { yaw: 18 * DEG, pitch: 60 * DEG, distance: span * 1.45, max: span * 2.2 };
    this.camTarget = new THREE.Vector3();
    this.camPos = new THREE.Vector3();
    this.raycaster = new THREE.Raycaster();

    this.#bindInput();
  }

  #bindInput() {
    this.onKeyDown = (e) => {
      if (!this.enabled || isTyping(e)) return;
      const k = MOVE_KEYS[e.code];
      if (k) { this.keys.add(k); this.target = null; this.destMarker.visible = false; e.preventDefault(); }
      if (e.key === 'Shift') this.run = true;
    };
    this.onKeyUp = (e) => {
      const k = MOVE_KEYS[e.code];
      if (k) this.keys.delete(k);
      if (e.key === 'Shift') this.run = false;
    };
    this.onBlur = () => { this.keys.clear(); this.run = false; };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    let drag = null;
    this.onPointerDown = (e) => { drag = { x: e.clientX, y: e.clientY, moved: false }; this.dom.setPointerCapture?.(e.pointerId); };
    this.onPointerMove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      drag.x = e.clientX; drag.y = e.clientY;
      const rig = this.mode === 'overview' ? this.overview : this;
      rig.yaw -= dx * 0.005;
      rig.pitch = THREE.MathUtils.clamp(rig.pitch + dy * 0.004, 12 * DEG, 82 * DEG);
    };
    this.onPointerUp = (e) => {
      this.lastDragWasMove = !!drag?.moved;
      drag = null;
      this.dom.releasePointerCapture?.(e.pointerId);
    };
    this.onWheel = (e) => {
      e.preventDefault();
      const rig = this.mode === 'overview' ? this.overview : this;
      const [min, max] = this.mode === 'overview' ? [12, this.overview.max] : [this.minDistance, this.maxDistance];
      rig.distance = THREE.MathUtils.clamp(rig.distance * (1 + Math.sign(e.deltaY) * 0.1), min, max);
    };
    this.onContext = (e) => e.preventDefault();
    this.dom.addEventListener('pointerdown', this.onPointerDown);
    this.dom.addEventListener('pointermove', this.onPointerMove);
    this.dom.addEventListener('pointerup', this.onPointerUp);
    this.dom.addEventListener('wheel', this.onWheel, { passive: false });
    this.dom.addEventListener('contextmenu', this.onContext);
  }

  /** Was the last pointer gesture a camera drag (so it should not count as a click)? */
  consumeDrag() { const v = this.lastDragWasMove; this.lastDragWasMove = false; return v; }

  setPosition(x, z, rotationYDeg) {
    const p = this.collision.nearestFree(x, z, this.radius);
    this.root.position.set(p.x, 0, p.z);
    if (rotationYDeg !== undefined) {
      this.root.rotation.y = rotationYDeg * DEG;
      this.yaw = rotationYDeg * DEG + Math.PI; // camera behind the player
    }
    this.target = null;
    this.destMarker.visible = false;
    this.snapCamera = true;
  }

  /** Walk to (x, z), routing around furniture and walls. */
  walkTo(x, z, onArrive, stopDistance = 0.15) {
    const p = this.root.position;
    const path = this.collision.findPath?.(p.x, p.z, x, z, this.radius) || [[x, z]];
    const last = path[path.length - 1];
    if (Math.hypot(last[0] - x, last[1] - z) > 0.05) path.push([x, z]); // the hotspot itself may sit inside furniture
    this.target = { x, z, path, onArrive, stopDistance, stuck: 0 };
    this.destMarker.position.set(x, 0.02, z);
    this.destMarker.visible = !onArrive;
  }

  stop() { this.target = null; this.keys.clear(); this.destMarker.visible = false; }

  setMode(mode) { this.mode = mode; this.snapCamera = false; }

  update(dt, time, reducedMotion) {
    const move = new THREE.Vector3();
    if (this.enabled) {
      const f = (this.keys.has('f') ? 1 : 0) - (this.keys.has('b') ? 1 : 0);
      const r = (this.keys.has('r') ? 1 : 0) - (this.keys.has('l') ? 1 : 0);
      if (f || r) {
        const yaw = this.mode === 'overview' ? this.overview.yaw : this.yaw;
        // Camera looks along -(sin yaw, cos yaw); forward is that direction.
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        move.set(fx * f - fz * r, 0, fz * f + fx * r);
      } else if (this.target) {
        const t0 = this.target, wp = t0.path?.length > 1 ? t0.path[0] : [t0.x, t0.z];
        move.set(wp[0] - this.root.position.x, 0, wp[1] - this.root.position.z);
        if (t0.path?.length > 1 && move.length() <= 0.2) { t0.path.shift(); t0.stuck = 0; }
        else if (move.length() <= this.target.stopDistance) {
          const t = this.target; this.target = null; this.destMarker.visible = false; move.set(0, 0, 0);
          t.onArrive?.();
        }
      }
    }
    let speed = 0;
    if (move.lengthSq() > 0) {
      const sp = this.walkSpeed * (this.run ? this.runMultiplier : 1);
      move.normalize().multiplyScalar(sp * dt);
      const p = this.root.position;
      const res = this.collision.move(p.x, p.z, move.x, move.z, this.radius);
      const moved = Math.hypot(res.x - p.x, res.z - p.z);
      p.x = res.x; p.z = res.z;
      speed = moved / dt;
      const heading = Math.atan2(move.x, move.z);
      this.root.rotation.y = lerpAngle(this.root.rotation.y, heading, Math.min(1, dt * 12));
      if (this.target && moved < sp * dt * 0.2) {
        if (++this.target.stuck > 20) {
          // Blocked by furniture: arrive anyway if close enough to the hotspot.
          const t = this.target; this.target = null; this.destMarker.visible = false;
          t.onArrive?.({ blocked: true });
        }
      } else if (this.target) this.target.stuck = 0;
    }
    this.speed = THREE.MathUtils.lerp(this.speed, speed, Math.min(1, dt * 10));
    if (!reducedMotion) animateFigure(this.visual, time, this.speed);
    this.#updateCamera(dt);
  }

  #updateCamera(dt) {
    const room = this.room;
    let target, yaw, pitch, dist;
    if (this.mode === 'overview') {
      target = new THREE.Vector3((room.minX + room.maxX) / 2, 0, (room.minZ + room.maxZ) / 2);
      ({ yaw, pitch, distance: dist } = this.overview);
    } else {
      target = this.root.position.clone().add(new THREE.Vector3(0, 1.45, 0));
      ({ yaw, pitch, distance: dist } = this);
    }
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const desired = target.clone().addScaledVector(dir, dist);
    this.#cutaway(target, desired, dt);
    const k = this.snapCamera ? 1 : 1 - Math.exp(-dt * 8);
    this.camTarget.lerp(target, k);
    this.camPos.lerp(desired, k);
    this.snapCamera = false;
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  // "Dollhouse" cut-away: any opaque wall between the camera and what it looks
  // at drops to a low stub, then pops back a moment after it stops blocking.
  #cutaway(target, cameraPos, dt) {
    this.cut ??= new Map(); // wallGroup -> seconds since last blocking
    const dir = cameraPos.clone().sub(target);
    const len = dir.length();
    this.raycaster.set(target, dir.normalize());
    this.raycaster.far = len;
    const blocking = new Set();
    for (const hit of this.raycaster.intersectObjects(this.cameraBlockers, false)) {
      const g = hit.object.userData.wallGroup;
      if (g) blocking.add(g);
    }
    for (const g of blocking) {
      if (!this.cut.has(g)) { g.visible = false; if (g.userData.stub) g.userData.stub.visible = true; }
      this.cut.set(g, 0);
    }
    for (const [g, t] of this.cut) {
      if (blocking.has(g)) continue;
      if (t + dt > 0.35) { g.visible = true; if (g.userData.stub) g.userData.stub.visible = false; this.cut.delete(g); }
      else this.cut.set(g, t + dt);
    }
  }

  setModel(object3D) {
    this.root.remove(this.visual);
    this.visual = object3D;
    this.root.add(object3D);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.dom.removeEventListener('pointerdown', this.onPointerDown);
    this.dom.removeEventListener('pointermove', this.onPointerMove);
    this.dom.removeEventListener('pointerup', this.onPointerUp);
    this.dom.removeEventListener('wheel', this.onWheel);
    this.dom.removeEventListener('contextmenu', this.onContext);
  }
}

function lerpAngle(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function isTyping(e) {
  const t = e.target;
  return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
}
