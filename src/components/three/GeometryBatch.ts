import {
  BufferGeometry,
  Color,
  Euler,
  Float32BufferAttribute,
  Matrix3,
  Matrix4,
  Quaternion,
  Vector3,
  type ColorRepresentation,
} from "three";

type Axis = "x" | "y" | "z";

interface BoxOptions {
  size: [number, number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
  color?: ColorRepresentation;
  /** Direction of the wood grain. The texture's V axis follows it. */
  grain?: Axis;
  /** Shifts the texture so that neighbouring boards do not look identical. */
  uvOffset?: [number, number];
}

const AXES: Axis[] = ["x", "y", "z"];

/**
 * Collects many small pieces into one geometry, so that a wall made of hundreds
 * of boards costs a single draw call. UVs are in metres.
 */
export class GeometryBatch {
  private positions: number[] = [];
  private normals: number[] = [];
  private uvs: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  vertex(
    position: Vector3,
    normal: Vector3,
    u: number,
    v: number,
    color: Color,
  ): number {
    this.positions.push(position.x, position.y, position.z);
    this.normals.push(normal.x, normal.y, normal.z);
    this.uvs.push(u, v);
    this.colors.push(color.r, color.g, color.b);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number) {
    this.indices.push(a, b, c);
  }

  box({
    size,
    position,
    rotation = [0, 0, 0],
    color = "#ffffff",
    grain = "y",
    uvOffset = [0, 0],
  }: BoxOptions) {
    const matrix = new Matrix4().compose(
      new Vector3(...position),
      new Quaternion().setFromEuler(new Euler(...rotation)),
      new Vector3(1, 1, 1),
    );
    const tint = new Color(color);
    const grainIndex = AXES.indexOf(grain);

    for (let axis = 0; axis < 3; axis++) {
      // On the cut ends no face axis follows the grain, so either one works.
      const v = axis === grainIndex ? (axis + 1) % 3 : grainIndex;
      const u = 3 - axis - v;
      for (const side of [-1, 1]) {
        const normal = new Vector3().setComponent(axis, side);
        const worldNormal = normal.clone().transformDirection(matrix);
        const corners = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([cu, cv]) => {
          const point = new Vector3();
          point.setComponent(axis, (side * size[axis]) / 2);
          point.setComponent(u, (cu * size[u]) / 2);
          point.setComponent(v, (cv * size[v]) / 2);
          return this.vertex(
            point.applyMatrix4(matrix),
            worldNormal,
            (cu * size[u]) / 2 + uvOffset[0],
            (cv * size[v]) / 2 + uvOffset[1],
            tint,
          );
        });
        const edgeU = new Vector3().setComponent(u, 1);
        const edgeV = new Vector3().setComponent(v, 1);
        const outward = edgeU.cross(edgeV).dot(normal) > 0;
        const [a, b, c, d] = corners;
        if (outward) this.indices.push(a, b, c, a, c, d);
        else this.indices.push(a, c, b, a, d, c);
      }
    }
  }

  /** Tapered tube through the given points: trunks, branches, logs and cables. */
  tube(
    points: Vector3[],
    startRadius: number,
    endRadius: number,
    sides: number,
    color: ColorRepresentation,
    { capped = false, uvOffset = 0 } = {},
  ) {
    const tint = new Color(color);
    const reference = new Vector3(0.31, 0.12, 0.94).normalize();
    const rings: number[][] = [];
    let length = 0;

    points.forEach((point, i) => {
      const before = points[Math.max(0, i - 1)];
      const after = points[Math.min(points.length - 1, i + 1)];
      const tangent = after.clone().sub(before).normalize();
      const across = reference.clone().cross(tangent).normalize();
      const over = tangent.clone().cross(across);
      const t = points.length > 1 ? i / (points.length - 1) : 0;
      const radius = startRadius + (endRadius - startRadius) * t;
      if (i > 0) length += point.distanceTo(points[i - 1]);

      const ring: number[] = [];
      for (let s = 0; s <= sides; s++) {
        const angle = (s / sides) * Math.PI * 2;
        const normal = across
          .clone()
          .multiplyScalar(Math.cos(angle))
          .addScaledVector(over, Math.sin(angle));
        ring.push(
          this.vertex(
            point.clone().addScaledVector(normal, radius),
            normal,
            (s / sides) * startRadius * 6 + uvOffset,
            length + uvOffset,
            tint,
          ),
        );
      }
      rings.push(ring);
    });

    for (let i = 0; i < rings.length - 1; i++) {
      for (let s = 0; s < sides; s++) {
        const a = rings[i][s];
        const b = rings[i][s + 1];
        const c = rings[i + 1][s + 1];
        const d = rings[i + 1][s];
        this.indices.push(a, b, c, a, c, d);
      }
    }

    if (!capped) return;
    for (const end of [0, points.length - 1]) {
      const other = end === 0 ? 1 : end - 1;
      const normal = points[end].clone().sub(points[other]).normalize();
      const radius = end === 0 ? startRadius : endRadius;
      const centre = this.vertex(points[end], normal, 0, 0, tint);
      const rim = rings[end].map((index) => {
        const p = new Vector3().fromArray(this.positions, index * 3);
        return this.vertex(p, normal, radius, radius, tint);
      });
      for (let s = 0; s < sides; s++) {
        if (end === 0) this.indices.push(centre, rim[s + 1], rim[s]);
        else this.indices.push(centre, rim[s], rim[s + 1]);
      }
    }
  }

  /** Copies any other geometry, such as a sphere or a lathe. */
  add(
    geometry: BufferGeometry,
    {
      position = [0, 0, 0],
      rotation = [0, 0, 0],
      scale = [1, 1, 1],
      color = "#ffffff",
    }: Partial<Record<"position" | "rotation" | "scale", [number, number, number]>> & {
      color?: ColorRepresentation;
    } = {},
  ) {
    const matrix = new Matrix4().compose(
      new Vector3(...position),
      new Quaternion().setFromEuler(new Euler(...rotation)),
      new Vector3(...scale),
    );
    const normalMatrix = new Matrix3().getNormalMatrix(matrix);
    const tint = new Color(color);
    const points = geometry.getAttribute("position");
    const normals = geometry.getAttribute("normal");
    const uv = geometry.getAttribute("uv");
    const base = this.positions.length / 3;
    for (let i = 0; i < points.count; i++) {
      this.vertex(
        new Vector3().fromBufferAttribute(points, i).applyMatrix4(matrix),
        new Vector3().fromBufferAttribute(normals, i).applyMatrix3(normalMatrix).normalize(),
        uv ? uv.getX(i) : 0,
        uv ? uv.getY(i) : 0,
        tint,
      );
    }
    const index = geometry.getIndex();
    const count = index ? index.count : points.count;
    for (let i = 0; i < count; i++) this.indices.push(base + (index ? index.getX(i) : i));
    geometry.dispose();
  }

  get isEmpty() {
    return this.indices.length === 0;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute(
      "position",
      new Float32BufferAttribute(this.positions, 3),
    );
    geometry.setAttribute("normal", new Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute("uv", new Float32BufferAttribute(this.uvs, 2));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    return geometry;
  }
}
