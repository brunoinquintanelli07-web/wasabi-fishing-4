import { useEffect, useRef, useState } from "react";
import { colorOf, POCKET_COLORS, symbolsOf, WHEEL } from "../casino";
import { findSpecies } from "../catalog";
import styles from "./Celebration.module.css";
import type { Prize } from "./session";
import { SymbolIcon } from "./SymbolIcon";

const CONFETTI = ["#bcd65f", "#ff6b4a", "#ffd36a", "#a5dbd1", "#ffb9ac", "#f5f8ec"];
/** A prize of this many times the stake is a big one. */
const BIG = 10;
const COUNT_MS = 1100;
const decimal = new Intl.NumberFormat("es-UY");

/** Pieces of paper that burst from the two lower corners and fall. */
function throwConfetti(canvas: HTMLCanvasElement, amount: number) {
  const context = canvas.getContext("2d")!;
  const { clientWidth: width, clientHeight: height } = canvas;
  canvas.width = width;
  canvas.height = height;
  const pieces = Array.from({ length: amount }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    return {
      x: side < 0 ? 0 : width,
      y: height * 0.85,
      dx: -side * (0.15 + Math.random() * 0.75) * width * 0.9,
      dy: -(0.55 + Math.random() * 0.85) * height * 1.35,
      size: 6 + Math.random() * 9,
      turn: Math.random() * 6,
      spin: (Math.random() - 0.5) * 14,
      color: CONFETTI[i % CONFETTI.length],
    };
  });
  let last = performance.now();
  let frame = requestAnimationFrame(function fall(now) {
    const delta = Math.min(0.05, (now - last) / 1000);
    last = now;
    context.clearRect(0, 0, width, height);
    let isSeen = false;
    for (const piece of pieces) {
      // Air slows it down quickly, so that it flutters while it falls.
      const drag = Math.exp(-delta * 1.6);
      piece.dx *= drag;
      piece.dy = piece.dy * drag + height * 1.1 * delta;
      piece.x += piece.dx * delta + Math.sin(piece.turn) * 40 * delta;
      piece.y += piece.dy * delta;
      piece.turn += piece.spin * delta;
      if (piece.y > height + 20) continue;
      isSeen = true;
      context.save();
      context.translate(piece.x, piece.y);
      context.rotate(piece.turn);
      context.fillStyle = piece.color;
      // Narrower and wider as it turns over.
      context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, (piece.size / 2) * Math.abs(Math.cos(piece.turn * 1.7)) + 1);
      context.restore();
    }
    if (isSeen) frame = requestAnimationFrame(fall);
  });
  return () => cancelAnimationFrame(frame);
}

/** The party of a winning bet: confetti, rays of light and the prize counting up. */
export function Celebration({ prize }: { prize: Prize }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isStill] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [shown, setShown] = useState(isStill ? prize.payout : 0);
  const isBig = prize.multiplier >= BIG;

  useEffect(() => {
    if (isStill) return;
    const stop = throwConfetti(canvas.current!, isBig ? 340 : 160);
    const start = performance.now();
    let frame = requestAnimationFrame(function count(now) {
      const share = Math.min(1, (now - start) / COUNT_MS);
      setShown(Math.round(prize.payout * (1 - (1 - share) ** 3)));
      if (share < 1) frame = requestAnimationFrame(count);
    });
    return () => {
      stop();
      cancelAnimationFrame(frame);
    };
  }, [prize, isBig, isStill]);

  const number = prize.game === "roulette" ? WHEEL[prize.section] : null;
  const fish = prize.speciesId && findSpecies(prize.speciesId)!.name.toLowerCase();

  return (
    <div className={styles.party} data-big={isBig || undefined}>
      <span className={styles.rays} aria-hidden="true" />
      <canvas ref={canvas} aria-hidden="true" />
      <div className={styles.card} role="status">
        <p className={styles.headline}>{isBig ? "¡Premio grande!" : "¡Ganaste!"}</p>
        <div className={styles.result}>
          {number === null ? (
            symbolsOf(prize.section).map((symbol, i) => <SymbolIcon key={i} symbol={symbol} />)
          ) : (
            <span className={styles.pocket} style={{ background: POCKET_COLORS[colorOf(number)] }}>{number}</span>
          )}
        </div>
        <p className={styles.amount}>
          {/* Readers get the whole prize at once, not every step of the count. */}
          <span aria-hidden="true">{decimal.format(shown)}</span>
          <span className={styles.read}>{decimal.format(prize.payout)}</span>
        </p>
        <p>{fish ? `vale ahora tu ${fish}` : "Wasabi Points para vos"}</p>
      </div>
    </div>
  );
}
