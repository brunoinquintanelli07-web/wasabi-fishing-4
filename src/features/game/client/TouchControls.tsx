import { useRef, type PointerEvent, type RefObject } from "react";
import type { Controls } from "./controls";
import type { FishingSession, Phase } from "./session";
import styles from "./TouchControls.module.css";

const LABELS: Record<Phase, string> = {
  ready: "Lanzar",
  charging: "Soltá",
  casting: "…",
  waiting: "Sacar",
  retrieving: "Traer",
  bite: "¡Clavar!",
  hooking: "…",
  fighting: "Recoger",
  finishing: "…",
  caught: "Seguir",
};

interface TouchControlsProps {
  phase: Phase;
  isIndoors: boolean;
  session: FishingSession;
  controls: RefObject<Controls | null>;
}

/** Joystick to walk and one button to fish. Dragging the scene looks around. */
export function TouchControls({ phase, isIndoors, session, controls }: TouchControlsProps) {
  const knob = useRef<HTMLSpanElement>(null);

  const push = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.getBoundingClientRect();
    const radius = box.width / 2;
    let x = (event.clientX - box.left) / radius - 1;
    let y = (event.clientY - box.top) / radius - 1;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    tilt(x, y);
  };
  const tilt = (x: number, y: number) => {
    const stick = controls.current?.stick;
    if (stick) Object.assign(stick, { x, y: -y });
    knob.current!.style.transform = `translate(${x * 60}%, ${y * 60}%)`;
  };

  return (
    <div className={styles.touch}>
      <div
        className={styles.stick}
        role="presentation"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          push(event);
        }}
        onPointerMove={push}
        onPointerUp={() => tilt(0, 0)}
        onPointerCancel={() => tilt(0, 0)}
      >
        <span ref={knob} />
      </div>
      {!isIndoors && (
        <button
          type="button"
          className={styles.action}
          data-urgent={phase === "bite" || undefined}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            session.press();
          }}
          onPointerUp={() => session.release()}
          onPointerCancel={() => session.release()}
          onContextMenu={(event) => event.preventDefault()}
        >
          {LABELS[phase]}
        </button>
      )}
    </div>
  );
}
