import Image from "next/image";
import { useState } from "react";
import { CoinIcon } from "@/components/icons";
import buttons from "@/components/button.module.css";
import { FishIllustration } from "@/features/scoreboard/FishIllustration";
import { formatCoins, formatWeight } from "@/features/scoreboard/format";
import { BAITS, findSpecies, illustrationOf, pictureOf, RODS, SPECIES, type Rod } from "../catalog";
import type { FishingSession, View } from "./session";
import styles from "./Shop.module.css";

const TABS = [
  { id: "fish", label: "Peces" },
  { id: "baits", label: "Carnadas" },
  { id: "rods", label: "Cañas" },
] as const;

interface ShopProps {
  view: View;
  session: FishingSession;
}

/** Inventory and shop together: each tab shows what you have and what you can buy. */
export function Shop({ view, session }: ShopProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("fish");
  const { game } = view;

  return (
    <>
      <h2 className={styles.title}>Mochila y tienda</h2>
      <p className={styles.money}>
        <CoinIcon />
        Tenés <strong>{formatCoins(game.coins)}</strong>
      </p>
      <div role="group" aria-label="Secciones" className={styles.tabs}>
        {TABS.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
            {id === "fish" && game.fish.length > 0 && ` (${game.fish.length})`}
          </button>
        ))}
      </div>
      {/* Repeated here because the panel covers the messages of the game. */}
      {view.message && (
        <p role="status" className={styles.message} data-bad={view.message.bad || undefined}>
          {view.message.text}
        </p>
      )}
      {tab === "fish" && <Fish view={view} session={session} />}
      {tab === "baits" && <Baits view={view} session={session} />}
      {tab === "rods" && <Rods view={view} session={session} />}
    </>
  );
}

function Fish({ view, session }: ShopProps) {
  const { fish } = view.game;
  if (fish.length === 0) {
    return (
      <p className={styles.note}>
        Tu mochila está vacía. Lo que pesques aparece acá para venderlo.
      </p>
    );
  }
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

function Baits({ view, session }: ShopProps) {
  const { game, busy } = view;
  return (
    <ul className={styles.list}>
      {BAITS.map((bait) => {
        const isFree = "unlimited" in bait;
        const quantity = game.baits[bait.id] ?? 0;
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
              <p className={styles.owned}>{isFree ? "Sin límite" : `Tenés ${quantity}`}</p>
            </div>
            <div className={styles.actions}>
              {isUsed ? (
                <span className={styles.used}>En uso</span>
              ) : (
                (isFree || quantity > 0) && (
                  <button type="button" className={`${buttons.quiet} ${styles.small}`} disabled={busy} onClick={() => session.equipBait(bait.id)}>
                    Usar
                  </button>
                )
              )}
              {!isFree && (
                <button type="button" className={`${buttons.button} ${styles.small}`} disabled={busy || game.coins < cost} onClick={() => session.buyBait(bait.id)}>
                  {bait.pack} por {formatCoins(cost)}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Picture({ id }: { id: string }) {
  return (
    <span className={styles.picture}>
      <Image src={pictureOf(id)} alt="" width={144} height={84} />
    </span>
  );
}

const STRONGEST = RODS[RODS.length - 1];

function Rods({ view, session }: ShopProps) {
  const { game, busy } = view;
  return (
    <ul className={`${styles.list} ${styles.rods}`}>
      {RODS.map((rod) => {
        const isOwned = game.rods.includes(rod.id);
        const isUsed = game.rodId === rod.id;
        return (
          <li key={rod.id} className={styles.item} aria-current={isUsed || undefined}>
            <Picture id={rod.id} />
            <div>
              <p className={styles.name}>{rod.name}</p>
              <p>{rod.description}</p>
              <Stats rod={rod} />
            </div>
            <div className={styles.actions}>
              {isUsed ? (
                <span className={styles.used}>En uso</span>
              ) : isOwned ? (
                <button type="button" className={`${buttons.quiet} ${styles.small}`} disabled={busy} onClick={() => session.equipRod(rod.id)}>
                  Usar
                </button>
              ) : (
                <button type="button" className={`${buttons.button} ${styles.small}`} disabled={busy || game.coins < rod.price} onClick={() => session.buyRod(rod.id)}>
                  Comprar por {formatCoins(rod.price)}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Stats({ rod }: { rod: Rod }) {
  return (
    <dl className={styles.stats}>
      <Stat name="Alcance" share={rod.reach / STRONGEST.reach} text={`${rod.reach} m`} />
      <Stat name="Resistencia" share={rod.strength / STRONGEST.strength} text={`${Math.round(rod.strength * 10)}`} />
      <Stat name="Recogida" share={rod.speed / STRONGEST.speed} text={`${Math.round(rod.speed * 10)}`} />
    </dl>
  );
}

function Stat({ name, share, text }: { name: string; share: number; text: string }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd>
        <span style={{ width: `calc((100% - 3rem) * ${share})` }} />
        <b>{text}</b>
      </dd>
    </div>
  );
}
