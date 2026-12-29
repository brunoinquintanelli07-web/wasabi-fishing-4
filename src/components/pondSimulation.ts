const JOINTS = 12;
/** Half width of the body at each joint, as a share of its length. */
const WIDTHS = [0.05, 0.11, 0.145, 0.16, 0.158, 0.146, 0.126, 0.1, 0.074, 0.05, 0.034, 0.028];
const SHADOW = "rgb(14 47 39 / 17%)";
const KOI = "rgb(255 107 74 / 88%)";

interface Fish {
  /** Head first. The rest of the body follows it, which makes it swing. */
  spine: { x: number; y: number }[];
  length: number;
  angle: number;
  speed: number;
  phase: number;
  /** 1 right after a scare, then fades. */
  fear: number;
  color: string;
}

interface Ripple {
  x: number;
  y: number;
  age: number;
  life: number;
  size: number;
}

/** Shortest turn from one angle to another. */
const turn = (from: number, to: number) =>
  Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Runs the pond until the returned function is called. */
export function startPond(canvas: HTMLCanvasElement): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const isStill = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let width = 0;
  let height = 0;
  let frame = 0;
  let last = 0;
  let nextBubble = 1;
  let fish: Fish[] = [];
  const ripples: Ripple[] = [];
  const pointer = { x: 0, y: 0, rippleX: 0, rippleY: 0, isActive: false };

  const createFish = (index: number): Fish => {
    const isKoi = index % 4 === 1;
    const length = isKoi ? 105 : 80 + Math.random() * 110;
    const x = Math.random() * width;
    const y = Math.random() * height;
    const angle = Math.random() * Math.PI * 2;
    return {
      spine: Array.from({ length: JOINTS }, (_, joint) => ({
        x: x - Math.cos(angle) * joint * (length / JOINTS),
        y: y - Math.sin(angle) * joint * (length / JOINTS),
      })),
      length,
      angle,
      speed: 26 + Math.random() * 22,
      phase: Math.random() * 10,
      fear: 0,
      color: isKoi ? KOI : SHADOW,
    };
  };

  const resize = () => {
    const ratio = Math.min(window.devicePixelRatio, 2);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = Math.min(10, Math.max(4, Math.round((width * height) / 130_000)));
    fish = Array.from({ length: count }, (_, index) => fish[index] ?? createFish(index));
    if (isStill) draw();
  };

  const swim = (one: Fish, seconds: number) => {
    const head = one.spine[0];
    one.fear = Math.max(0, one.fear - seconds * 0.9);
    one.phase += seconds * (3 + one.fear * 16);

    let goal = one.angle + Math.sin(one.phase * 0.31) * 0.6;
    let urge = 0.45;
    const margin = one.length * 0.4;
    const dx = pointer.x - head.x;
    const dy = pointer.y - head.y;
    const distance = Math.hypot(dx, dy);
    if (head.x < -margin || head.x > width + margin || head.y < -margin || head.y > height + margin) {
      goal = Math.atan2(height / 2 - head.y, width / 2 - head.x);
      urge = 1.3;
    } else if (one.fear > 0) {
      goal = one.angle;
    } else if (pointer.isActive && distance < 420) {
      // Curious, but it circles instead of touching the pointer.
      goal = Math.atan2(dy, dx) + (distance < 90 ? Math.PI / 2 : 0);
      urge = 1.1;
    }
    const change = turn(one.angle, goal);
    one.angle += Math.sign(change) * Math.min(Math.abs(change), urge * seconds);

    const heading = one.angle + Math.sin(one.phase) * 0.22;
    const pace = one.speed * (1 + one.fear * one.fear * 14);
    head.x += Math.cos(heading) * pace * seconds;
    head.y += Math.sin(heading) * pace * seconds;
    const gap = one.length / JOINTS;
    for (let joint = 1; joint < JOINTS; joint++) {
      const before = one.spine[joint - 1];
      const point = one.spine[joint];
      const angle = Math.atan2(point.y - before.y, point.x - before.x);
      point.x = before.x + Math.cos(angle) * gap;
      point.y = before.y + Math.sin(angle) * gap;
    }
  };

  const drawFish = ({ spine, length, color, phase }: Fish) => {
    const left: [number, number][] = [];
    const right: [number, number][] = [];
    spine.forEach((point, joint) => {
      const from = spine[Math.max(0, joint - 1)];
      const to = spine[Math.min(JOINTS - 1, joint + 1)];
      const angle = Math.atan2(to.y - from.y, to.x - from.x) + Math.PI / 2;
      const half = WIDTHS[joint] * length;
      left.push([point.x + Math.cos(angle) * half, point.y + Math.sin(angle) * half]);
      right.unshift([point.x - Math.cos(angle) * half, point.y - Math.sin(angle) * half]);
    });
    context.fillStyle = color;
    context.beginPath();
    const outline = [...left, ...right];
    outline.forEach(([x, y], index) => {
      const [nextX, nextY] = outline[(index + 1) % outline.length];
      context.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
    });
    context.closePath();

    // The tail is a wasabi leaf, like the one of the brand.
    const end = spine[JOINTS - 1];
    const before = spine[JOINTS - 3];
    const angle = Math.atan2(end.y - before.y, end.x - before.x) + Math.sin(phase - 2) * 0.35;
    const at = (along: number, across: number): [number, number] => [
      end.x + (Math.cos(angle) * along - Math.sin(angle) * across) * length,
      end.y + (Math.sin(angle) * along + Math.cos(angle) * across) * length,
    ];
    context.moveTo(...at(-0.02, 0));
    context.bezierCurveTo(...at(0.03, -0.17), ...at(0.24, -0.2), ...at(0.23, -0.07));
    context.quadraticCurveTo(...at(0.22, -0.02), ...at(0.17, 0));
    context.quadraticCurveTo(...at(0.22, 0.02), ...at(0.23, 0.07));
    context.bezierCurveTo(...at(0.24, 0.2), ...at(0.03, 0.17), ...at(-0.02, 0));

    const chest = spine[3];
    const body = Math.atan2(chest.y - spine[1].y, chest.x - spine[1].x);
    for (const side of [-1, 1]) {
      const fin = body + side * (0.95 + Math.sin(phase * 0.5) * 0.15);
      const x = chest.x + Math.cos(fin) * length * 0.18;
      const y = chest.y + Math.sin(fin) * length * 0.18;
      context.moveTo(x + Math.cos(fin) * length * 0.08, y + Math.sin(fin) * length * 0.08);
      context.ellipse(x, y, length * 0.08, length * 0.035, fin, 0, Math.PI * 2, true);
    }
    context.fill();
  };

  const draw = () => {
    context.clearRect(0, 0, width, height);
    fish.forEach(drawFish);
    for (const { x, y, age, life, size } of ripples) {
      if (age < 0) continue;
      const progress = age / life;
      context.beginPath();
      context.arc(x, y, size * (1 - (1 - progress) ** 2), 0, Math.PI * 2);
      context.lineWidth = 1 + 3 * (1 - progress);
      context.strokeStyle = `rgb(245 248 236 / ${0.75 * (1 - progress)})`;
      context.stroke();
    }
  };

  const loop = (now: number) => {
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now;
    for (const one of fish) swim(one, seconds);
    for (let index = ripples.length - 1; index >= 0; index--) {
      ripples[index].age += seconds;
      if (ripples[index].age > ripples[index].life) ripples.splice(index, 1);
    }
    nextBubble -= seconds;
    if (nextBubble < 0) {
      nextBubble = 1.5 + Math.random() * 2.5;
      const { x, y } = fish[Math.floor(Math.random() * fish.length)].spine[0];
      ripples.push({ x, y, age: 0, life: 1.8, size: 45 });
    }
    draw();
    frame = requestAnimationFrame(loop);
  };

  const onMove = ({ clientX: x, clientY: y, pointerType }: PointerEvent) => {
    pointer.x = x;
    pointer.y = y;
    pointer.isActive = pointerType === "mouse";
    if (Math.hypot(x - pointer.rippleX, y - pointer.rippleY) > 70) {
      pointer.rippleX = x;
      pointer.rippleY = y;
      ripples.push({ x, y, age: 0, life: 1.1, size: 38 });
    }
  };
  const onDown = ({ clientX: x, clientY: y }: PointerEvent) => {
    for (const ring of [0, 1, 2]) {
      ripples.push({ x, y, age: -ring * 0.13, life: 1.4, size: 190 - ring * 45 });
    }
    for (const one of fish) {
      const head = one.spine[0];
      const distance = Math.hypot(head.x - x, head.y - y);
      if (distance > 460) continue;
      one.fear = 1 - (distance / 460) * 0.5;
      one.angle = Math.atan2(head.y - y, head.x - x);
    }
  };
  const onLeave = () => {
    pointer.isActive = false;
  };

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  if (!isStill) {
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    document.documentElement.addEventListener("pointerleave", onLeave);
    last = performance.now();
    frame = requestAnimationFrame(loop);
  }
  return () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onDown);
    document.documentElement.removeEventListener("pointerleave", onLeave);
  };
}
