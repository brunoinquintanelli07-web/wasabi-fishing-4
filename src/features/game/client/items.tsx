import type { ReactNode } from "react";
import { CoinIcon } from "@/components/icons";
import buttons from "@/components/button.module.css";
import { FishIllustration } from "@/features/scoreboard/FishIllustration";
import { formatCoins, formatWeight } from "@/features/scoreboard/format";
import { findSpecies, illustrationOf } from "../catalog";
import type { FishingSession, View } from "./session";
import styles from "./items.module.css";

export interface ItemsProps {
  view: View;
  session: FishingSession;
}

interface FrameProps {
  title: string;
  view: View;
  /** What the player has to spend here. Coins unless it says otherwise. */
  purse?: ReactNode;
  children: ReactNode;
}

export function Frame({ title, view, purse, children }: FrameProps) {
  return (
    <>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.money}>
        {purse ?? (
          <>
            <CoinIcon />
            Tenés <strong>{formatCoins(view.game.coins)}</strong>
          </>
        )}
      </p>
      {/* Repeated here because the panel covers the messages of the game. */}
      {view.message && (
        <p role="status" className={styles.message} data-bad={view.message.bad || undefined}>
          {view.message.text}
        </p>
      )}
      {children}
    </>
  );
}

interface TabsProps<T extends string> {
  tabs: Partial<Record<T, string>>;
  tab: T;
  onTab: (tab: T) => void;
}

export function Tabs<T extends string>({ tabs, tab, onTab }: TabsProps<T>) {
  return (
    <div role="group" aria-label="Secciones" className={styles.tabs}>
      {(Object.entries(tabs) as [T, string][]).map(([id, label]) => (
        <button key={id} type="button" aria-pressed={tab === id} onClick={() => onTab(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** Everything caught, to sell it. */
export function FishList({ view, session }: ItemsProps) {
  const { fish } = view.game;
  if (fish.length === 0) return <p className={styles.note}>No trajiste ningún pez. Volvé cuando pesques algo.</p>;
  const total = fish.reduce((sum, { value }) => sum + value, 0);
  return (
    <>
      <button type="button" className={`${buttons.button} ${styles.sellAll}`} disabled={view.busy} onClick={() => session.sell()}>
        Vender todo por {formatCoins(total)}
      </button>
      <ul className={styles.list}>
        {fish.map((entry) => (
          <li key={entry.id} className={styles.fish}>
            <FishIllustration src={illustrationOf(entry.speciesId)} />
            <div>
              <p className={styles.name}>{findSpecies(entry.speciesId)?.name}</p>
              <p>{formatWeight(entry.grams)}</p>
            </div>
            <button type="button" className={`${buttons.button} ${styles.small}`} disabled={view.busy} onClick={() => session.sell([entry.id])}>
              Vender por {entry.value}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
