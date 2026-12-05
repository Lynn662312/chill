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

  /** True when a circle can travel in a straight line from a to b. */
  canWalk(ax, az, bx, bz, radius = 0.3) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.1));
    for (let i = 1; i <= n; i++) if (!this.isFree(ax + (bx - ax) * i / n, az + (bz - az) * i / n, radius)) return false;
    return true;
  }

  /**
   * Shortest walkable route from (sx, sz) to (tx, tz) for a circle of radius:
   * A* on a grid, then shortcut with line-of-sight checks. Returns
   * [[x, z], ...] (excluding the start) or null when unreachable.
   */
  findPath(sx, sz, tx, tz, radius = 0.3, cell = 0.25) {
    if (this.canWalk(sx, sz, tx, tz, radius)) return [[tx, tz]];
    const b = this.bounds;
    const W = Math.ceil((b.maxX - b.minX) / cell), H = Math.ceil((b.maxZ - b.minZ) / cell);
    const toI = (x, z) => [Math.min(W - 1, Math.max(0, Math.floor((x - b.minX) / cell))), Math.min(H - 1, Math.max(0, Math.floor((z - b.minZ) / cell)))];
    const cx = i => b.minX + (i + 0.5) * cell, cz = j => b.minZ + (j + 0.5) * cell;
    const free = new Int8Array(W * H).fill(-1);
    const ok = (i, j) => { const k = j * W + i; if (free[k] < 0) free[k] = this.isFree(cx(i), cz(j), radius) ? 1 : 0; return free[k] === 1; };
    const [si, sj] = toI(sx, sz);
    const end = this.nearestFree(tx, tz, radius);
    const [ti, tj] = toI(end.x, end.z);
    const g = new Float64Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1);
    const open = []; // tiny binary heap on f
    const push = (e) => { open.push(e); let i = open.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (open[p][0] <= e[0]) break; open[i] = open[p]; i = p; } open[i] = e; };
    const pop = () => { const top = open[0], last = open.pop(); if (open.length) { let i = 0; for (;;) { let l = 2 * i + 1, r = l + 1, m = i; if (l < open.length && open[l][0] < (m === i ? last[0] : open[m][0])) m = l; if (r < open.length && open[r][0] < (m === i ? last[0] : open[m][0])) m = r; if (m === i) break; open[i] = open[m]; i = m; } open[i] = last; } return top; };
    const hfn = (i, j) => Math.hypot(i - ti, j - tj);
    // The route starts and ends at exact points, not cell centres: a clear spot beside a desk often
    // lies in a cell whose centre is inside the desk margin. So start from every free cell nearby that
    // the start point can walk straight to, and finish at any free cell nearby with a straight walk to
    // the goal point.
    const NEAR = 2;
    for (let dj = -NEAR; dj <= NEAR; dj++) for (let di = -NEAR; di <= NEAR; di++) {
      const i = si + di, j = sj + dj;
      if (i < 0 || j < 0 || i >= W || j >= H || !ok(i, j) || !this.canWalk(sx, sz, cx(i), cz(j), radius)) continue;
      const k = j * W + i, cost = Math.hypot(cx(i) - sx, cz(j) - sz) / cell;
      if (cost < g[k]) { g[k] = cost; push([cost + hfn(i, j), i, j]); }
    }
    if (!open.length) { g[sj * W + si] = 0; push([0, si, sj]); } // boxed in: fall back to the start cell
    const reachesGoal = new Map();
    const atGoal = (i, j) => {
      if (Math.abs(i - ti) > NEAR || Math.abs(j - tj) > NEAR) return false;
      const k = j * W + i;
      if (!reachesGoal.has(k)) reachesGoal.set(k, this.canWalk(cx(i), cz(j), end.x, end.z, radius));
      return reachesGoal.get(k);
    };
    let goal = -1, guard = 0;
    while (open.length && guard++ < 40000) {
      const [f, i, j] = pop();
      const k = j * W + i;
      if (f - hfn(i, j) > g[k] + 1e-4) continue; // stale heap entry: this cell was reached cheaper since
      if (atGoal(i, j)) { goal = k; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const ni = i + di, nj = j + dj;
        if (ni < 0 || nj < 0 || ni >= W || nj >= H || !ok(ni, nj)) continue;
        if (di && dj && (!ok(i + di, j) || !ok(i, j + dj))) continue;
        const nk = nj * W + ni, cost = g[k] + (di && dj ? Math.SQRT2 : 1);
        if (cost < g[nk]) { g[nk] = cost; from[nk] = k; push([cost + hfn(ni, nj), ni, nj]); }
      }
    }
    if (goal < 0) return null;
    const cells = [];
    for (let k = goal; k >= 0; k = from[k]) cells.push([cx(k % W), cz(Math.floor(k / W))]);
    cells.reverse();
    cells.push([end.x, end.z]);
    // String-pull: keep only the points needed to stay clear of obstacles.
    const out = [];
    let ax = sx, az = sz, i = 0;
    while (i < cells.length) {
      let j = cells.length - 1;
      while (j > i && !this.canWalk(ax, az, cells[j][0], cells[j][1], radius)) j--;
      out.push(cells[j]); [ax, az] = cells[j]; i = j + 1;
    }
    return out;
  }
}
