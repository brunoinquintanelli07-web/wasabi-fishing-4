import { useState, type CSSProperties } from "react";
import { StarIcon } from "@/components/icons";
import buttons from "@/components/button.module.css";
import { formatPoints } from "@/features/scoreboard/format";
import { colorOf, findRouletteBet, MAX_PRIZE, payout, POCKET_COLORS } from "../casino";
import styles from "./Casino.module.css";
import { Frame } from "./items";
import type { BetMemory, Stake, View } from "./session";
import { StakePicker, useStake } from "./Stakes";

const NUMBERS = Array.from({ length: 37 }, (_, n) => n);
const OUTSIDE = ["low", "even", "red", "black", "odd", "high"];

interface Props {
  view: View;
  memory: BetMemory;
  onBet: (stake: Stake) => void;
}

/** The table of the roulette: choose where the chip goes and how much it is. */
export function Roulette({ view, memory, onBet }: Props) {
  const stake = useStake(view, memory);
  const [choice, setChoice] = useState(memory.choice);
  const chosen = findRouletteBet(choice)!;
  const { value, kind } = stake;

  const cell = (id: string, label: string | number, extra?: { style?: CSSProperties; color?: string; isCovered?: boolean }) => (
    <button
      key={id}
      type="button"
      aria-pressed={choice === id}
      aria-label={findRouletteBet(id)!.name}
      data-color={extra?.color}
      data-covered={extra?.isCovered || undefined}
      style={extra?.style}
      onClick={() => setChoice(id)}
    >
      {label}
      {choice === id && value !== null && <i className={styles.token} aria-hidden="true">{value}</i>}
    </button>
  );

  const spin = () => {
    const bet = stake.toStake("roulette", choice);
    if (bet) onBet(bet);
  };

  return (
    <Frame title="Ruleta Wasabi" view={view} purse={<><StarIcon />Tenés <strong>{formatPoints(view.game.points)}</strong></>}>
      <div className={styles.roulette}>
        <div className={styles.table}>
          <div className={styles.numbers}>
            {NUMBERS.map((n) =>
              cell(`n${n}`, n, {
                color: colorOf(n),
                // The one that was tapped has its chip: the rest that it covers light up.
                isCovered: choice !== `n${n}` && chosen.wins(n),
                // Its column of three on the table, and its place in it.
                style: n ? ({ "--column": Math.floor((n - 1) / 3), "--lane": (n - 1) % 3 } as CSSProperties) : undefined,
              }),
            )}
          </div>
          <div className={styles.dozens}>
            {["d1", "d2", "d3"].map((id) => cell(id, findRouletteBet(id)!.name))}
          </div>
          <div className={styles.outside}>
            {OUTSIDE.map((id) => cell(id, findRouletteBet(id)!.name, { color: id === "red" || id === "black" ? id : undefined }))}
          </div>
        </div>

        <div>
          <StakePicker view={view} stake={stake} />
          <p className={styles.deal}>
            {/* A single number shows the colour of its pocket. */}
            {chosen.id.startsWith("n") && <span style={{ background: POCKET_COLORS[colorOf(Number(chosen.id.slice(1)))] }} />}
            <b>{chosen.name}</b> paga {chosen.pays}x.
            {value !== null && (kind === "points" ? ` Si sale, te vuelven ${payout(value, chosen.pays)}.` : ` Si sale, tu pez pasa a valer ${payout(value, chosen.pays)}.`)}
          </p>
          <button type="button" className={`${buttons.button} ${styles.spin}`} disabled={view.busy || value === null} onClick={spin}>
            Girar la ruleta
          </button>
          <p className={styles.fine}>
            Premio máximo por tirada: {formatPoints(MAX_PRIZE)}. Se juega solo con puntos y peces del juego, sin dinero real.
          </p>
        </div>
      </div>
    </Frame>
  );
}
