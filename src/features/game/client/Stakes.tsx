import { useState } from "react";
import { FishIllustration } from "@/features/scoreboard/FishIllustration";
import { formatWeight } from "@/features/scoreboard/format";
import { POINTS_BET, type StakeKind } from "../casino";
import { findSpecies, illustrationOf } from "../catalog";
import styles from "./Casino.module.css";
import { Tabs } from "./items";
import type { BetMemory, Stake, View } from "./session";

const CHIPS = [5, 10, 25, 50, 100, 250, 500];

/** What the player puts on the table, the same at the roulette and at the slot machine. */
export function useStake(view: View, memory: BetMemory) {
  const { points, fish } = view.game;
  const most = Math.min(points, POINTS_BET.max);
  const [kind, setKind] = useState<StakeKind>(memory.kind);
  const [amount, setAmount] = useState(String(Math.min(memory.points, Math.max(most, POINTS_BET.min))));
  const [catchId, setCatchId] = useState(fish[0]?.id);

  const wager = Number(amount);
  const isWagerValid = Number.isInteger(wager) && wager >= POINTS_BET.min && wager <= most;
  // A fish that was lost leaves its place to the next one.
  const chosen = fish.find(({ id }) => id === catchId) ?? fish[0];
  /** What is at stake, or null while there is nothing to bet. */
  const value = kind === "points" ? (isWagerValid ? wager : null) : (chosen?.value ?? null);

  const toStake = (game: Stake["game"], choice?: string): Stake | null => {
    if (value === null) return null;
    return kind === "points" ? { game, choice, kind, points: wager } : { game, choice, kind, catchId: chosen.id };
  };

  return { kind, setKind, amount, setAmount, chosen, setCatchId, most, isWagerValid, value, toStake };
}

export function StakePicker({ view, stake }: { view: View; stake: ReturnType<typeof useStake> }) {
  const { points, fish } = view.game;
  const { kind, amount, most, chosen } = stake;

  return (
    <div>
      <Tabs tabs={{ points: "Apostar puntos", fish: "Apostar un pez" }} tab={kind} onTab={stake.setKind} />

      {kind === "points" ? (
        points < POINTS_BET.min ? (
          <p>Necesitás al menos {POINTS_BET.min} puntos. Se ganan vendiendo peces.</p>
        ) : (
          <div className={styles.points}>
            <label>
              Puntos
              <input
                type="number" inputMode="numeric" min={POINTS_BET.min} max={most} step={1}
                value={amount} onChange={(event) => stake.setAmount(event.target.value)}
                aria-invalid={!stake.isWagerValid || undefined} aria-describedby="bet-limits"
              />
            </label>
            <div className={styles.chips}>
              {CHIPS.filter((chip) => chip <= most).map((chip) => (
                <button key={chip} type="button" aria-pressed={Number(amount) === chip} onClick={() => stake.setAmount(String(chip))}>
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
                  <input type="radio" name="fish" checked={entry.id === chosen.id} onChange={() => stake.setCatchId(entry.id)} />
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
    </div>
  );
}
