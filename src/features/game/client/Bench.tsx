import { useEffect, useLayoutEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { CoinIcon } from "@/components/icons";
import { formatCoins } from "@/features/scoreboard/format";
import styles from "./Bench.module.css";
import type { FishingSession, View } from "./session";
import type { Exhibit, Piece } from "./Showcase";

/** Radians per pixel dragged. */
const TURN = 0.011;
/** A press that moves less than this is a click. */
const CLICK = 5;

/** A name next to a piece of the 3D model. */
export interface Label {
  piece: Piece;
  name: string;
  detail: string;
  /** The first to break. */
  isWeak?: boolean;
}

interface BenchProps {
  title: string;
  view: View;
  session: FishingSession;
  tabs?: ReactNode;
  /** What the stage shows. */
  exhibit: Pick<Exhibit, "tackle" | "baitId" | "focus" | "fish">;
  labels: Label[];
  /** Called with null when the player clicks away from the pieces. */
  onPiece: (piece: Piece | null) => void;
  /** Under the stage. */
  strip: ReactNode;
  children: ReactNode;
}

/** The equipment in 3D on one side, and a drawer to change it on the other. */
export function Bench({ title, view, session, tabs, exhibit, labels, onPiece, strip, children }: BenchProps) {
  const stage = useRef<HTMLDivElement>(null);
  const spots = useRef(new Map<Piece, HTMLElement>());
  const drag = useRef<{ x: number; moved: number } | null>(null);
  const { tackle, baitId, focus, fish } = exhibit;

  // Before the next frame, so the scene never shows without the bench or the other way round.
  useLayoutEffect(() => {
    session.present({
      stage: stage.current!,
      place(piece, x, y) {
        const spot = spots.current.get(piece);
        if (spot) spot.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      },
    });
    return () => session.present(null);
  }, [session]);
  useLayoutEffect(() => session.adjust({ tackle, baitId, focus, fish }), [session, tackle, baitId, focus, fish]);
  useEffect(() => session.adjust({ turn: 0 }), [session, focus, fish]);

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, moved: 0 };
  };
  const onMove = (event: PointerEvent) => {
    if (!drag.current) return;
    const step = event.clientX - drag.current.x;
    drag.current.x = event.clientX;
    drag.current.moved += Math.abs(step);
    session.turnExhibit(step * TURN);
  };
  const onUp = () => {
    if (drag.current && drag.current.moved < CLICK) onPiece(null);
    drag.current = null;
  };

  return (
    <div className={styles.bench}>
      <header className={styles.header}>
        <h2>{title}</h2>
        {tabs}
        <p className={styles.money}>
          <CoinIcon />
          <strong>{formatCoins(view.game.coins)}</strong>
        </p>
      </header>

      <div
        ref={stage}
        className={styles.stage}
        data-close={focus !== null || undefined}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => (drag.current = null)}
      >
        {view.message && (
          <p role="status" className={styles.message} data-bad={view.message.bad || undefined}>
            {view.message.text}
          </p>
        )}
        {/* The drawer has the same choices for the keyboard. */}
        {!fish &&
          labels.map(({ piece, name, detail, isWeak }) => (
            <span
              key={piece}
              ref={(spot) => {
                if (spot) spots.current.set(piece, spot);
                else spots.current.delete(piece);
              }}
              className={styles.spot}
              data-piece={piece}
              data-weak={isWeak || undefined}
              data-focus={focus === piece || undefined}
            >
              <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => onPiece(piece)}>
                <b>{name}</b>
                {detail}
              </button>
            </span>
          ))}
      </div>

      <div className={styles.strip}>{strip}</div>
      <div className={styles.drawer}>{children}</div>
    </div>
  );
}
