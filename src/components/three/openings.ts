import { Box3, Mesh, Plane, Vector3, type Frustum, type Material, type Object3D } from "three";

/** A hole in a wall. The wall is flat along x or along z. */
export interface Opening {
  min: Vector3;
  max: Vector3;
}

/** Closer to the wall than this, almost everything behind it can be seen. */
const TOO_CLOSE = 0.5;

/** Limits a view to what is seen through an opening from where the eye is. */
export function lookThrough(planes: Plane[], eye: Vector3, { min, max }: Opening): Plane[] {
  const isAcrossX = max.x - min.x < max.z - min.z;
  const wall = isAcrossX ? (min.x + max.x) / 2 : (min.z + max.z) / 2;
  if (Math.abs((isAcrossX ? eye.x : eye.z) - wall) < TOO_CLOSE) return planes;
  const corner = (side: number, y: number) =>
    isAcrossX ? new Vector3(wall, y, side ? max.z : min.z) : new Vector3(side ? max.x : min.x, y, wall);
  const corners = [corner(0, min.y), corner(1, min.y), corner(1, max.y), corner(0, max.y)];
  const middle = corners[0].clone().lerp(corners[2], 0.5);
  const sides = corners.map((from, i) => {
    const plane = new Plane().setFromCoplanarPoints(eye, from, corners[(i + 1) % 4]);
    return plane.distanceToPoint(middle) < 0 ? plane.negate() : plane;
  });
  return [...planes, ...sides];
}

const nearest = new Vector3();

/** Like Frustum.intersectsBox, with any number of planes. */
export function isBoxSeen(planes: Plane[], box: Box3): boolean {
  return planes.every((plane) => {
    const { normal } = plane;
    nearest.set(
      normal.x > 0 ? box.max.x : box.min.x,
      normal.y > 0 ? box.max.y : box.min.y,
      normal.z > 0 ? box.max.z : box.min.z,
    );
    return plane.distanceToPoint(nearest) >= 0;
  });
}

/** After the façade that hides the rooms, or before the outside that they hide. */
const DRAWN = { fromOutside: 2.5, fromInside: -1 };

/** Rooms joined by openings. Only draws what the eye can reach through them. */
export class Rooms {
  private readonly items: { mesh: Mesh; box: Box3; room: number }[] = [];
  private readonly rooms: { box: Box3; opening: Opening }[];
  private readonly entrance: Opening;

  /** Each room has one opening, to the main one. The entrance joins it to the outside. */
  constructor(entrance: Opening, rooms: { box: Box3; opening: Opening }[]) {
    this.entrance = entrance;
    this.rooms = rooms;
  }

  /** Adds the meshes of an object. `sway` is how far they move from where they are now. */
  add(object: Object3D, sway = 0) {
    object.updateWorldMatrix(true, true);
    object.traverse((mesh) => {
      if (!(mesh instanceof Mesh)) return;
      const box = new Box3().setFromObject(mesh);
      const room = this.rooms.findIndex((it) => it.box.containsBox(box));
      this.items.push({ mesh, box: box.expandByScalar(sway), room });
    });
  }

  update(frustum: Frustum, eye: Vector3, isInside: boolean) {
    const here = this.rooms.findIndex(({ box }) => box.containsPoint(eye));
    const main = isInside
      ? here < 0 ? frustum.planes : lookThrough(frustum.planes, eye, this.rooms[here].opening)
      : lookThrough(frustum.planes, eye, this.entrance);
    const views = this.rooms.map(({ opening }, i) => (i === here ? frustum.planes : lookThrough(main, eye, opening)));
    const order = isInside ? DRAWN.fromInside : DRAWN.fromOutside;
    for (const { mesh, box, room } of this.items) {
      mesh.visible = isBoxSeen(room < 0 ? (here < 0 ? main : frustum.planes) : views[room], box);
      if (!(mesh.material as Material).transparent) mesh.renderOrder = order;
    }
  }
}
