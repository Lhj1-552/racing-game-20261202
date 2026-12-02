// track.js — the circuit itself: a closed Catmull-Rom spline sampled into a
// dense ribbon, with the queries the physics and AI need (nearest point,
// progress along the lap, curvature ahead, off-track tests). One file, one job.

const SAMPLE_STEP = 2.5; // metres between samples along the centreline

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor(def) {
    this.def = def;
    this.width = def.width;
    this.halfWidth = def.width / 2;
    this.samples = []; // { x, y, tx, ty, nx, ny, dist }
    this.length = 0;
    this.buildSamples(def.points);
    this.computeBounds();
  }

  buildSamples(points) {
    const n = points.length;
    const raw = [];
    for (let i = 0; i < n; i++) {
      const p0 = points[(i - 1 + n) % n];
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const p3 = points[(i + 2) % n];
      const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
      for (let s = 0; s < steps; s++) {
        raw.push(catmullRom(p0, p1, p2, p3, s / steps));
      }
    }
    let dist = 0;
    for (let i = 0; i < raw.length; i++) {
      const [x, y] = raw[i];
      const [nx, ny] = raw[(i + 1) % raw.length];
      if (i > 0) dist += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
      const dx = nx - x;
      const dy = ny - y;
      const len = Math.hypot(dx, dy) || 1;
      this.samples.push({
        x, y,
        tx: dx / len, ty: dy / len, // tangent (direction of travel)
        nx: -dy / len, ny: dx / len, // left normal
        dist,
      });
    }
    this.length = dist + Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);
  }

  computeBounds() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of this.samples) {
      minX = Math.min(minX, s.x);
      maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y);
      maxY = Math.max(maxY, s.y);
    }
    const pad = this.halfWidth + 90;
    this.bounds = { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }

  // Nearest sample index to a point, starting the search from a hint index
  // (cars move a little per step, so a local walk is fast and exact enough).
  nearestIndex(x, y, hint) {
    const n = this.samples.length;
    let best = hint;
    let bestD = Infinity;
    const span = 24;
    for (let k = -span; k <= span; k++) {
      const i = (((hint + k) % n) + n) % n;
      const s = this.samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    // If the hint was stale (teleport / first frame), fall back to a full scan.
    if (bestD > 60 * 60) {
      for (let i = 0; i < n; i++) {
        const s = this.samples[i];
        const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    return best;
  }

  // Signed lateral offset from the centreline (positive = left of travel) and
  // distance along the lap, for a point near sample `index`.
  lateralAndProgress(x, y, index) {
    const s = this.samples[index];
    const dx = x - s.x;
    const dy = y - s.y;
    return {
      lateral: dx * s.nx + dy * s.ny,
      progress: s.dist,
      ahead: dx * s.tx + dy * s.ty,
    };
  }

  sampleAt(distance) {
    const d = ((distance % this.length) + this.length) % this.length;
    const n = this.samples.length;
    let lo = 0;
    let hi = n - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.samples[mid].dist <= d) lo = mid;
      else hi = mid - 1;
    }
    return this.samples[lo];
  }

  // How sharply the road turns `ahead` metres past `index` (0 = straight,
  // larger = tighter). The AI brakes on this; the HUD's corner hint uses it.
  curvatureAhead(index, ahead) {
    const a = this.samples[index];
    const b = this.sampleAt(a.dist + ahead);
    const cross = a.tx * b.ty - a.ty * b.tx;
    const dot = a.tx * b.tx + a.ty * b.ty;
    return Math.abs(Math.atan2(cross, dot)) / Math.max(1, ahead);
  }

  // Grid slot for the start line: two cars a row, staggered back.
  startPose(slotIndex, slots) {
    const s = this.samples[0];
    const column = slotIndex % 2 === 0 ? -1 : 1;
    const lateral = column * this.width * 0.24;
    const back = Math.floor(slotIndex / 2) * 10;
    return {
      x: s.x + s.nx * lateral - s.tx * back,
      y: s.y + s.ny * lateral - s.ty * back,
      angle: Math.atan2(s.ty, s.tx),
    };
  }
}
