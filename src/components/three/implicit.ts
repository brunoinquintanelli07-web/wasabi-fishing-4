import { BufferGeometry, Color, Float32BufferAttribute, Vector3 } from "three";

/** Rounded cone between two points. Several of them melt into one surface. */
export interface Limb {
  from: Vector3;
  to: Vector3;
  startRadius: number;
  endRadius: number;
}

interface SurfaceOptions {
  /** Size of the grid cells, in metres. */
  cell: number;
  /** Radius of the blend between limbs. */
  blend: number;
  color: (point: Vector3, normal: Vector3) => Color;
}

/** Cells per side of the blocks that share a list of limbs. */
const BLOCK = 6;

/**
 * Skins a set of limbs with one smooth surface (naive surface nets). It gives
 * hands soft joints, which separate cylinders cannot.
 */
export function skinLimbs(limbs: Limb[], options: SurfaceOptions): BufferGeometry {
  const { cell, blend, color } = options;
  const parts = limbs.map(({ from, to, startRadius, endRadius }) => {
    const axis = to.clone().sub(from);
    return { from, axis, length: axis.lengthSq() || 1e-9, startRadius, grow: endRadius - startRadius };
  });

  const field = (x: number, y: number, z: number, nearby: typeof parts) => {
    let distance = 1;
    for (const { from, axis, length, startRadius, grow } of nearby) {
      const px = x - from.x;
      const py = y - from.y;
      const pz = z - from.z;
      const t = Math.min(1, Math.max(0, (px * axis.x + py * axis.y + pz * axis.z) / length));
      const d =
        Math.hypot(px - axis.x * t, py - axis.y * t, pz - axis.z * t) -
        startRadius - grow * t;
      const h = Math.max(blend - Math.abs(distance - d), 0) / blend;
      distance = Math.min(distance, d) - h * h * blend * 0.25;
    }
    return distance;
  };

  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = new Vector3(-Infinity, -Infinity, -Infinity);
  for (const { from, to, startRadius, endRadius } of limbs) {
    const margin = Math.max(startRadius, endRadius) + cell * 2 + blend * 0.3;
    for (const point of [from, to]) {
      min.min(point.clone().subScalar(margin));
      max.max(point.clone().addScalar(margin));
    }
  }
  const nx = Math.ceil((max.x - min.x) / cell) + 1;
  const ny = Math.ceil((max.y - min.y) / cell) + 1;
  const nz = Math.ceil((max.z - min.z) / cell) + 1;
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);

  // Only the limbs near a block of cells can shape the skin inside it.
  const blocksX = Math.ceil(nx / BLOCK);
  const blocksY = Math.ceil(ny / BLOCK);
  const blocks: (typeof parts)[] = [];
  const reach = (BLOCK * cell * Math.sqrt(3)) / 2 + blend + cell * 2;
  for (let z = 0; z < nz; z += BLOCK)
    for (let y = 0; y < ny; y += BLOCK)
      for (let x = 0; x < nx; x += BLOCK) {
        const half = BLOCK / 2;
        const [cx, cy, cz] = [min.x + (x + half) * cell, min.y + (y + half) * cell, min.z + (z + half) * cell];
        blocks.push(parts.filter((part) => field(cx, cy, cz, [part]) < reach));
      }
  const nearbyOf = (i: number, j: number, k: number) =>
    blocks[Math.floor(i / BLOCK) + blocksX * (Math.floor(j / BLOCK) + blocksY * Math.floor(k / BLOCK))];

  const values = new Float32Array(nx * ny * nz).fill(1);
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const nearby = nearbyOf(i, j, k);
        if (nearby.length) values[at(i, j, k)] = field(min.x + i * cell, min.y + j * cell, min.z + k * cell, nearby);
      }

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const vertexOf = new Int32Array(values.length).fill(-1);
  const point = new Vector3();
  const normal = new Vector3();

  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const nearby = nearbyOf(i, j, k);
        if (!nearby.length) continue;
        let inner = 0;
        for (let corner = 0; corner < 8; corner++) {
          if (values[at(i + (corner & 1), j + ((corner >> 1) & 1), k + (corner >> 2))] < 0) inner++;
        }
        if (inner === 0 || inner === 8) continue;
        // The vertex of a cell is the average of where its edges cross the skin.
        let crossings = 0;
        point.set(0, 0, 0);
        for (let corner = 0; corner < 8; corner++) {
          const a = [corner & 1, (corner >> 1) & 1, corner >> 2];
          for (let axis = 0; axis < 3; axis++) {
            if (a[axis]) continue;
            const b = [...a];
            b[axis] = 1;
            const va = values[at(i + a[0], j + a[1], k + a[2])];
            const vb = values[at(i + b[0], j + b[1], k + b[2])];
            if (va < 0 === vb < 0) continue;
            const t = va / (va - vb);
            point.x += a[0] + (b[0] - a[0]) * t;
            point.y += a[1] + (b[1] - a[1]) * t;
            point.z += a[2] + (b[2] - a[2]) * t;
            crossings++;
          }
        }
        point.divideScalar(crossings);
        point.set(min.x + (i + point.x) * cell, min.y + (j + point.y) * cell, min.z + (k + point.z) * cell);
        const e = cell * 0.5;
        normal
          .set(
            field(point.x + e, point.y, point.z, nearby) - field(point.x - e, point.y, point.z, nearby),
            field(point.x, point.y + e, point.z, nearby) - field(point.x, point.y - e, point.z, nearby),
            field(point.x, point.y, point.z + e, nearby) - field(point.x, point.y, point.z - e, nearby),
          )
          .normalize();
        vertexOf[at(i, j, k)] = positions.length / 3;
        positions.push(point.x, point.y, point.z);
        normals.push(normal.x, normal.y, normal.z);
        color(point, normal).toArray(colors, colors.length);
      }

  // One quad around every grid edge that crosses the skin.
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const inside = values[at(i, j, k)] < 0;
        const quads = [
          [values[at(i + 1, j, k)], at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k)],
          [values[at(i, j + 1, k)], at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1)],
          [values[at(i, j, k + 1)], at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k)],
        ];
        for (const [other, ...cells] of quads) {
          if (other < 0 === inside) continue;
          const [a, b, c, d] = cells.map((index) => vertexOf[index]);
          if (inside) indices.push(a, b, c, a, c, d);
          else indices.push(a, c, b, a, d, c);
        }
      }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(normals, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return geometry;
}
