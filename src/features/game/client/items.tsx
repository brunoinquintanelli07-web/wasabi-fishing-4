import Image from "next/image";
import type { ReactNode } from "react";
import { CoinIcon } from "@/components/icons";
import buttons from "@/components/button.module.css";
import { FishIllustration } from "@/features/scoreboard/FishIllustration";
import { formatCoins, formatWeight } from "@/features/scoreboard/format";
import { BAITS, findSpecies, illustrationOf, pictureOf, SPECIES } from "../catalog";
import { CLASS_NAMES, equip, isOwned, listGear, partOf, type GearOf, type Slot } from "../gear";
import { STATS, type Stat } from "./gearStats";
import type { FishingSession, View } from "./session";
import styles from "./items.module.css";

export interface ItemsProps {
  view: View;
  session: FishingSession;
}

/** The shop sells and the backpack equips: the same lists serve both. */
type Mode = "buy" | "equip";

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

export function FishList({ view, session, canSell }: ItemsProps & { canSell?: boolean }) {
  const { fish } = view.game;
  if (fish.length === 0) {
    return (
      <p className={styles.note}>
        {canSell ? "No trajiste ningún pez. Volvé cuando pesques algo." : "No hay peces. Lo que pesques aparece acá y se vende en la pescadería."}
      </p>
    );
  }
  const total = fish.reduce((sum, { value }) => sum + value, 0);
  return (
    <>
      {canSell && (
        <button type="button" className={`${buttons.button} ${styles.sellAll}`} disabled={view.busy} onClick={() => session.sell()}>
          Vender todo por {formatCoins(total)}
        </button>
      )}
      <ul className={styles.list}>
        {fish.map((entry) => (
          <li key={entry.id} className={styles.fish}>
            <FishIllustration src={illustrationOf(entry.speciesId)} />
            <div>
              <p className={styles.name}>{findSpecies(entry.speciesId)?.name}</p>
              <p>{formatWeight(entry.grams)}</p>
            </div>
            {canSell ? (
              <button type="button" className={`${buttons.button} ${styles.small}`} disabled={view.busy} onClick={() => session.sell([entry.id])}>
                Vender por {entry.value}
              </button>
            ) : (
              <span>Vale {entry.value}</span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

export function BaitList({ view, session, mode, areLures }: ItemsProps & { mode: Mode; areLures: boolean }) {
  const { game, busy } = view;
  const baits = BAITS.filter((bait) => {
    if ("isLure" in bait !== areLures) return false;
    return mode === "buy" ? !("unlimited" in bait) : "unlimited" in bait || game.baits[bait.id];
  });
  if (baits.length === 0) {
    return <p className={styles.note}>No tenés señuelos. Se compran en la tienda de pesca, dentro del café.</p>;
  }
  return (
    <ul className={styles.list}>
      {baits.map((bait) => {
        const isUsed = game.baitId === bait.id;
        const cost = bait.price * bait.pack;
        const attracts = SPECIES.filter((species) => species.baits[bait.id] >= 1)
          .map((species) => species.name.toLowerCase())
          .join(", ");
        return (
          <li key={bait.id} className={styles.item} aria-current={isUsed || undefined}>
            <Picture id={bait.id} />
            <div>
              <p className={styles.name}>{bait.name}</p>
              <p>{bait.description}</p>
              <p>Atrae: {attracts}.</p>
              <p className={styles.owned}>{"unlimited" in bait ? "Sin límite" : `Tenés ${game.baits[bait.id] ?? 0}`}</p>
            </div>
            <div className={styles.actions}>
              {isUsed ? (
                <span className={styles.used}>En uso</span>
              ) : (
                mode === "equip" && (
                  <button type="button" className={`${buttons.quiet} ${styles.small}`} disabled={busy} onClick={() => session.equipBait(bait.id)}>
                    Usar
                  </button>
                )
              )}
              {mode === "buy" && (
                <button type="button" className={`${buttons.button} ${styles.small}`} disabled={busy || game.coins < cost} onClick={() => session.buyBait(bait.id)}>
                  {bait.pack > 1 ? `${bait.pack} por` : "Comprar por"} {formatCoins(cost)}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Rods, reels, lines, hooks or floats, compared with the one in use. */
export function PartList<S extends Slot>({ view, session, mode, slot }: ItemsProps & { mode: Mode; slot: S }) {
  const { game, busy } = view;
  const current = partOf(game.tackle, slot);
  const parts = listGear(slot).filter((part) => mode === "buy" || isOwned(part, game.gear));
  return (
    <ul className={styles.list} data-long={slot === "rod" || undefined}>
      {parts.map((part) => {
        const isMine = isOwned(part, game.gear);
        const isUsed = part.id === current.id;
        const change = equip(game.tackle, slot, part.id, game.gear);
        const problem = "problem" in change ? change.problem : null;
        return (
          <li key={part.id} className={styles.item} aria-current={isUsed || undefined}>
            <Picture id={part.id} />
            <div>
              <p className={styles.name}>{part.name}</p>
              {"weight" in part && <p className={styles.weight}>Equipo {CLASS_NAMES[part.weight].toLowerCase()}</p>}
              <p>{part.description}</p>
              <Stats<GearOf[S]> stats={STATS[slot]} part={part} current={isUsed ? undefined : current} />
              {!isUsed && problem && <p className={styles.problem}>{problem}</p>}
            </div>
            <div className={styles.actions}>
              {isUsed ? (
                <span className={styles.used}>En uso</span>
              ) : isMine && mode === "buy" ? (
                <span className={styles.used}>En la mochila</span>
              ) : isMine ? (
                <button type="button" className={`${buttons.quiet} ${styles.small}`} disabled={busy || problem !== null} onClick={() => session.equipGear(slot, part.id)}>
                  Usar
                </button>
              ) : (
                <button type="button" className={`${buttons.button} ${styles.small}`} disabled={busy || game.coins < part.price} onClick={() => session.buyGear(slot, part.id)}>
                  Comprar por {formatCoins(part.price)}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Picture({ id }: { id: string }) {
  return (
    <span className={styles.picture}>
      <Image src={pictureOf(id)} alt="" width={144} height={84} />
    </span>
  );
}

interface StatsProps<T> {
  stats: Stat<T>[];
  part: T;
  /** Shows how much better or worse the part is than this one. */
  current?: T;
}

export function Stats<T>({ stats, part, current }: StatsProps<T>) {
  return (
    <dl className={styles.stats}>
      {stats.map(({ name, read, unit = "", most }) => {
        const value = read(part);
        const change = current === undefined ? 0 : value - read(current);
        return (
          <div key={name}>
            <dt>{name}</dt>
            <dd>
              <span className={styles.track}>
                <span style={{ width: `${Math.min(1, value / most) * 100}%` }} />
              </span>
              <b>{value}{unit}</b>
              {change !== 0 && (
                <i data-worse={change < 0 || undefined}>
                  {change > 0 ? "+" : "−"}{Math.abs(change)}
                </i>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
