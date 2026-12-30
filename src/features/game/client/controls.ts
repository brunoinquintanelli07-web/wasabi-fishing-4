import type { FishingSession, FreePanel, Panel } from "./session";

const SENSITIVITY = { mouse: 0.0021, touch: 0.0052, keys: 1.7 };
const MOVES: Record<string, [x: number, y: number]> = {
  KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0],
};
const TURNS: Record<string, [x: number, y: number]> = {
  ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1],
};

const PANELS: Record<string, FreePanel> = { KeyP: "ranking", KeyE: "backpack", KeyM: "map" };
const FREE: Record<FreePanel, true> = { ranking: true, backpack: true, map: true };

/** Keyboard, mouse and touch, turned into movement, looking and one action. */
export class Controls {
  yaw = 0;
  pitch = 0;
  /** Virtual joystick, -1..1 on each axis. */
  readonly stick = { x: 0, y: 0 };
  private keys = new Set<string>();
  private pointer: { id: number; x: number; y: number } | null = null;
  private jumpAsked = false;
  private readonly surface: HTMLElement;
  private readonly session: FishingSession;
  private panel: Panel = null;
  private readonly unsubscribe: () => void;
  private readonly events = new AbortController();

  constructor(surface: HTMLElement, session: FishingSession) {
    this.surface = surface;
    this.session = session;
    this.unsubscribe = session.subscribe(this.onView);
    const options = { signal: this.events.signal };
    window.addEventListener("keydown", this.onKeyDown, options);
    window.addEventListener("keyup", this.onKeyUp, options);
    window.addEventListener("blur", this.letGo, options);
    document.addEventListener("mousemove", this.onMouseMove, options);
    document.addEventListener("mouseup", this.onMouseUp, options);
    surface.addEventListener("pointerdown", this.onPointerDown, options);
    surface.addEventListener("pointermove", this.onPointerMove, options);
    surface.addEventListener("pointerup", this.onPointerEnd, options);
    surface.addEventListener("pointercancel", this.onPointerEnd, options);
    surface.addEventListener("contextmenu", (event) => event.preventDefault(), options);
  }

  dispose() {
    this.events.abort();
    this.unsubscribe();
    if (this.isLocked) document.exitPointerLock();
  }

  get isLocked() {
    return document.pointerLockElement === this.surface;
  }

  /** Needs a click or a key press. Some browsers refuse: dragging still works. */
  capture() {
    if (this.isLocked || matchMedia("(pointer: coarse)").matches) return;
    try {
      // Older browsers return nothing instead of a promise.
      void Promise.resolve(this.surface.requestPointerLock()).catch(() => {});
    } catch {
      // Not supported.
    }
  }

  /** Walking direction from the keyboard or the joystick. */
  move(): { x: number; y: number } {
    let { x, y } = this.stick;
    for (const key of this.keys) {
      if (key in MOVES) {
        x += MOVES[key][0];
        y += MOVES[key][1];
      }
    }
    const length = Math.hypot(x, y);
    return length > 1 ? { x: x / length, y: y / length } : { x, y };
  }

  get isRunning() {
    return this.keys.has("ShiftLeft") || this.keys.has("ShiftRight");
  }

  /** True once for each press of the space bar. */
  takeJump() {
    const asked = this.jumpAsked;
    this.jumpAsked = false;
    return asked;
  }

  /** Turns with the arrow keys, for those who play without a mouse. */
  update(delta: number) {
    for (const key of this.keys) {
      if (key in TURNS) {
        this.look(TURNS[key][0] * SENSITIVITY.keys * delta, TURNS[key][1] * SENSITIVITY.keys * delta);
      }
    }
  }

  private look(yaw: number, pitch: number) {
    this.yaw += yaw;
    this.pitch = Math.min(1.25, Math.max(-1.25, this.pitch + pitch));
  }

  private letGo = () => {
    this.keys.clear();
    this.session.release();
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { panel } = this.session.getView();
    if (event.code === "Escape" && panel) {
      this.session.openPanel(null);
    } else if (event.repeat) {
      if ((event.code === "Space" || event.code === "Enter") && !panel) event.preventDefault();
    } else if (event.target instanceof HTMLInputElement) {
      return;
    } else if (event.code in PANELS) {
      this.session.openPanel(PANELS[event.code]);
    } else if (event.code === "KeyF" && (panel === null || !(panel in FREE))) {
      if (panel) this.session.openPanel(null);
      else this.session.use();
    } else if (event.code === "KeyN") {
      this.session.sounds.toggleMute();
    } else if (event.code === "KeyR" && this.session.getView().near === "radio") {
      this.session.openPanel("radio");
    } else if (panel) {
      return;
    } else if (event.code === "Space") {
      event.preventDefault();
      this.jumpAsked = true;
    } else if (event.code === "Enter" || event.code === "NumpadEnter") {
      // On a button or a link, Enter is theirs.
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement) return;
      event.preventDefault();
      this.session.press();
    } else if (event.code === "ShiftLeft" || event.code === "ShiftRight") {
      this.keys.add(event.code);
    } else if (event.code === "KeyG") {
      this.session.kick();
    } else if (event.code === "KeyT") {
      this.session.giveCake();
    } else if (event.code === "KeyQ") {
      this.session.nextBait();
    } else if (event.code in MOVES || event.code in TURNS) {
      event.preventDefault();
      this.keys.add(event.code);
    }
  };

  /** Panels need the mouse and closing them gives it back. */
  private onView = () => {
    const { panel } = this.session.getView();
    if (panel === this.panel) return;
    this.panel = panel;
    this.keys.clear();
    if (panel) {
      if (this.isLocked) document.exitPointerLock();
    } else this.capture();
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.keys.delete(event.code);
    if (event.code === "Enter" || event.code === "NumpadEnter") this.session.release();
  };

  private onMouseMove = (event: MouseEvent) => {
    if (!this.isLocked) return;
    this.look(-event.movementX * SENSITIVITY.mouse, -event.movementY * SENSITIVITY.mouse);
  };

  private onMouseUp = (event: MouseEvent) => {
    if (event.button === 0 && this.isLocked) this.session.release();
  };

  private onPointerDown = (event: PointerEvent) => {
    if (this.isLocked) {
      if (event.button === 0) this.session.press();
      return;
    }
    // The first click only takes the mouse. Touch and refused locks drag.
    this.pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
    if (event.pointerType === "mouse") this.capture();
  };

  private onPointerMove = (event: PointerEvent) => {
    if (this.isLocked || this.pointer?.id !== event.pointerId) return;
    this.look(
      (event.clientX - this.pointer.x) * SENSITIVITY.touch,
      (event.clientY - this.pointer.y) * SENSITIVITY.touch,
    );
    this.pointer.x = event.clientX;
    this.pointer.y = event.clientY;
  };

  private onPointerEnd = (event: PointerEvent) => {
    if (this.pointer?.id === event.pointerId) this.pointer = null;
  };
}
