// Lightweight 2D collision on the floor plane (XZ). Every solid thing is an
// axis-aligned box; the player is a circle. Cheap enough for any laptop, and
// predictable: no physics engine needed for walking around an office.

export class CollisionWorld {
  constructor(bounds) {
    this.bounds = bounds; // { minX, maxX, minZ, maxZ }
    this.boxes = [];
  }

  /** Add an axis-aligned box. Returns it so callers can remove it later. */
  addBox(minX, maxX, minZ, maxZ, id = '') {
    const box = { minX, maxX, minZ, maxZ, id };
    this.boxes.push(box);
    return box;
  }

  /**
   * Add a rectangle footprint for a placed object.
   * size/offset are in the object's local space; rotationY in radians.
   * Rotated rectangles are wrapped in their (conservative) bounding box.
   */
  addFootprint({ x, z, rotationY = 0, size: [w, d], offset: [ox, oz] = [0, 0], id = '' }) {
    const c = Math.cos(rotationY), s = Math.sin(rotationY);
    const cx = x + ox * c + oz * s;
    const cz = z - ox * s + oz * c;
    const hw = (Math.abs(c) * w + Math.abs(s) * d) / 2;
    const hd = (Math.abs(s) * w + Math.abs(c) * d) / 2;
    return this.addBox(cx - hw, cx + hw, cz - hd, cz + hd, id);
  }

  remove(box) {
    const i = this.boxes.indexOf(box);
    if (i >= 0) this.boxes.splice(i, 1);
  }

  removeById(id) {
    this.boxes = this.boxes.filter(b => b.id !== id);
  }

  /** True when a circle of `radius` at (x, z) touches nothing solid. */
  isFree(x, z, radius = 0.3) {
    const b = this.bounds;
    if (x - radius < b.minX || x + radius > b.maxX || z - radius < b.minZ || z + radius > b.maxZ) return false;
    for (const box of this.boxes) {
      const nx = Math.max(box.minX, Math.min(x, box.maxX));
      const nz = Math.max(box.minZ, Math.min(z, box.maxZ));
      const dx = x - nx, dz = z - nz;
      if (dx * dx + dz * dz < radius * radius) return false;
    }
    return true;
  }

  /**
   * Move a circle by (dx, dz), sliding along obstacles. Sub-steps keep fast
   * movement from tunnelling through thin walls and glass.
   * Returns the new { x, z } and whether any movement was blocked.
   */
  move(x, z, dx, dz, radius = 0.3) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * 0.5)));
    const sx = dx / steps, sz = dz / steps;
    let blocked = false;
    for (let i = 0; i < steps; i++) {
      if (this.isFree(x + sx, z, radius)) x += sx; else blocked = true;
      if (this.isFree(x, z + sz, radius)) z += sz; else blocked = true;
    }
    return { x, z, blocked };
  }

  /** Nearest free point to (x, z), searching outward in rings. */
  nearestFree(x, z, radius = 0.3) {
    if (this.isFree(x, z, radius)) return { x, z };
    for (let r = 0.25; r < 6; r += 0.25) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.isFree(px, pz, radius)) return { x: px, z: pz };
      }
    }
    return { x, z };
  }
}
