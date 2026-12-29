import { useState } from "react";
import { StarIcon } from "@/components/icons";
import buttons from "@/components/button.module.css";
import { FishIllustration } from "@/features/scoreboard/FishIllustration";
import { formatPoints, formatWeight } from "@/features/scoreboard/format";
import { payout, POINTS_BET, PRIZE_COLORS, PRIZES, WHEEL, type StakeKind } from "../casino";
import { findSpecies, illustrationOf } from "../catalog";
import styles from "./Casino.module.css";
import { Frame, Tabs } from "./items";
import type { Stake, View } from "./session";

const CHIPS = [5, 10, 25, 50, 100, 250];
const decimal = new Intl.NumberFormat("es-UY");

/** Choosing what to put on the wheel, with the odds in sight. */
export function Casino({ view, onBet }: { view: View; onBet: (stake: Stake) => void }) {
  const { points, fish } = view.game;
  const most = Math.min(points, POINTS_BET.max);
  const [kind, setKind] = useState<StakeKind>("points");
  const [amount, setAmount] = useState(String(Math.min(10, Math.max(most, POINTS_BET.min))));
  const [catchId, setCatchId] = useState(fish[0]?.id);

  const wager = Number(amount);
  const isWagerValid = Number.isInteger(wager) && wager >= POINTS_BET.min && wager <= most;
  const chosen = fish.find(({ id }) => id === catchId);
  const stake = kind === "points" ? (isWagerValid ? wager : null) : (chosen?.value ?? null);

  const bet = () => {
    if (kind === "points") onBet({ kind, points: wager });
    else if (chosen) onBet({ kind, catchId: chosen.id });
  };

  return (
    <Frame
      title="La rueda de la fortuna"
      view={view}
      purse={<><StarIcon />Tenés <strong>{formatPoints(points)}</strong></>}
    >
      <Tabs tabs={{ points: "Apostar puntos", fish: "Apostar un pez" }} tab={kind} onTab={setKind} />

      {kind === "points" ? (
        points < POINTS_BET.min ? (
          <p>Necesitás al menos {POINTS_BET.min} puntos. Se ganan vendiendo peces.</p>
        ) : (
          <div className={styles.points}>
            <label>
              Puntos
              <input
                type="number" inputMode="numeric" min={POINTS_BET.min} max={most} step={1}
                value={amount} onChange={(event) => setAmount(event.target.value)}
                aria-invalid={!isWagerValid || undefined} aria-describedby="bet-limits"
              />
            </label>
            <div className={styles.chips}>
              {CHIPS.filter((chip) => chip <= most).map((chip) => (
                <button key={chip} type="button" aria-pressed={wager === chip} onClick={() => setAmount(String(chip))}>
                  {chip}
                </button>
              ))}
            </div>
            <p id="bet-limits">Entre {POINTS_BET.min} y {most}. Lo que pierdas también baja en el ranking.</p>
          </div>
        )
      ) : fish.length === 0 ? (
        <p>No tenés peces en la mochila. Pescá uno y volvé.</p>
      ) : (
        <>
          <ul className={styles.fish}>
            {fish.map((entry) => (
              <li key={entry.id}>
                <label>
                  <input type="radio" name="fish" checked={entry.id === catchId} onChange={() => setCatchId(entry.id)} />
                  <FishIllustration src={illustrationOf(entry.speciesId)} />
                  <span>
                    <b>{findSpecies(entry.speciesId)?.name}</b>
                    {formatWeight(entry.grams)}, vale {entry.value}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p>Si ganás, el pez vale más al venderlo. Si perdés, no vuelve.</p>
        </>
      )}

      <table className={styles.odds}>
        <caption>Qué puede salir</caption>
        <thead>
          <tr>
            <th scope="col">Premio</th>
            <th scope="col">Casillas</th>
            <th scope="col">{kind === "points" ? "Te vuelven" : "Pasa a valer"}</th>
          </tr>
        </thead>
        <tbody>
          {PRIZES.map(({ multiplier, sections }) => (
            <tr key={multiplier}>
              <th scope="row">
                <span style={{ background: PRIZE_COLORS[multiplier] }} />
                {multiplier ? `${decimal.format(multiplier)}x` : "Nada"}
              </th>
              <td>{sections} de {WHEEL.length}</td>
              <td>
                {multiplier === 0 && kind === "fish" ? "Perdés el pez"
                  : stake === null ? "" : payout(stake, multiplier)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <button type="button" className={`${buttons.button} ${styles.spin}`} disabled={view.busy || stake === null} onClick={bet}>
        Girar la rueda
      </button>
      <p className={styles.fine}>Se juega solo con puntos y peces del juego. No hay dinero real.</p>
    </Frame>
  );
}
