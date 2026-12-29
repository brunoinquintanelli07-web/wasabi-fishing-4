import Image from "next/image";
import { useEffect, useState } from "react";
import buttons from "@/components/button.module.css";
import { CoinIcon } from "@/components/icons";
import { formatCoins } from "@/features/scoreboard/format";
import { BAITS, findBait, pictureOf, SPECIES, type BaitId } from "../catalog";
import { heaviestCatch, kilosHeld } from "../fight";
import {
  assemble, CLASS_NAMES, equip, isOwned, listGear, partOf, SLOT_NAMES, weakestParts,
  type Slot, type Tackle,
} from "../gear";
import styles from "./Bench.module.css";
import type { Label } from "./Bench";
import { BAIT_STATS, SETUP_STATS, STATS, type Stat } from "./gearStats";
import type { FishingSession, View } from "./session";
import type { Exhibit, Piece } from "./Showcase";

type Category = Slot | "baits" | "lures";

/** In the order in which they are tied. */
const CATEGORIES: Category[] = ["rod", "reel", "line", "float", "hook", "baits", "lures"];
const NAMES: Record<Category, { one: string; many: string }> = {
  ...SLOT_NAMES,
  baits: { one: "Carnada", many: "Carnadas" },
  lures: { one: "Señuelo", many: "Señuelos" },
};
/** Small things can be bought from the backpack. The rest needs a visit to the shop. */
const ANYWHERE: Category[] = ["line", "float", "hook", "baits"];
/** A species that likes a bait less than this hardly ever takes it. */
const TEMPTED = 0.3;

const isSlot = (category: Category): category is Slot => category !== "baits" && category !== "lures";
const isLure = (baitId: string) => Boolean(findBait(baitId)!.isLure);

const decimals = new Intl.NumberFormat("es-UY", { maximumFractionDigits: 1 });
const shortWeight = (grams: number) =>
  grams < 1000 ? `${Math.round(grams / 10) * 10} g`
  : `${decimals.format(grams < 10_000 ? Math.round(grams / 100) / 10 : Math.round(grams / 1000))} kg`;

/** A category, the item that the player looks at, and how it would look in use. */
export interface RackState {
  category: Category;
  id: string;
  tackle: Tackle;
  baitId: string;
  focus: Piece | null;
  open: (category: Category) => void;
  pick: (id: string) => void;
  /** From the labels of the model. Null steps back. */
  look: (piece: Piece | null) => void;
}

export function useRack({ game }: View): RackState {
  const [category, setCategory] = useState<Category>("line");
  const [picked, setPicked] = useState<string | null>(null);
  const [isClose, setIsClose] = useState(false);
  const hasLure = isLure(game.baitId);

  const inUse =
    isSlot(category) ? partOf(game.tackle, category).id
    : (category === "lures") === hasLure ? game.baitId
    : category === "baits" ? "pan"
    : (BAITS.find((bait) => "isLure" in bait && game.baits[bait.id])?.id ?? "cucharita");
  const id = picked ?? inUse;

  let { tackle } = game;
  let baitId: string = game.baitId;
  if (isSlot(category)) {
    // Tries it on, even before buying it.
    const change = equip(tackle, category, id, [...game.gear, id]);
    tackle = "tackle" in change ? change.tackle : { ...tackle, [category]: id };
    if (hasLure && (category === "float" || category === "hook")) baitId = "pan";
  } else baitId = id;

  const open = (next: Category) => {
    setCategory(next);
    setPicked(null);
    setIsClose(true);
  };
  return {
    category, id, tackle, baitId, open,
    focus: !isClose ? null : isSlot(category) ? category : "bait",
    pick(next) {
      setPicked(next);
      setIsClose(true);
    },
    look(piece) {
      if (piece === null) setIsClose(false);
      else open(piece !== "bait" ? piece : isLure(baitId) ? "lures" : "baits");
    },
  };
}

/** Names and limits of the pieces on the stage. */
export function labelsOf({ tackle, baitId }: Pick<Exhibit, "tackle" | "baitId">, view: View): Label[] {
  const bait = findBait(baitId)!;
  const weak = weakestParts(tackle, bait);
  const slots: Slot[] = bait.isLure ? ["rod", "reel", "line"] : ["rod", "reel", "line", "float", "hook"];
  return [
    ...slots.map((slot) => {
      const part = partOf(tackle, slot);
      const isWeak = weak.length === 1 && weak[0] === slot;
      const detail =
        "strength" in part ? `${kilosHeld(part.strength)} kg${isWeak ? ", cede primero" : ""}`
        : "capacity" in part ? `${part.capacity} m de tanza`
        : `Atracción ${Math.round(part.appeal * 100)} %`;
      return { piece: slot, name: part.name, detail, isWeak };
    }),
    {
      piece: "bait",
      name: bait.name,
      detail: bait.unlimited ? "Sin límite" : `Tenés ${view.game.baits[bait.id as BaitId] ?? 0}`,
    },
  ];
}

interface RackProps {
  view: View;
  session: FishingSession;
  rack: RackState;
  isShop?: boolean;
}

/** On phones the slots are a row: it starts with the chosen one in sight. Only the row moves. */
function centre(list: HTMLUListElement | null) {
  const picked = list?.querySelector<HTMLElement>("[aria-pressed=true]");
  if (!list || !picked) return;
  list.scrollLeft += picked.getBoundingClientRect().left - list.getBoundingClientRect().left - (list.clientWidth - picked.clientWidth) / 2;
}

/** One kind of equipment at a time, as the slots of an inventory. */
export function Rack({ view, session, rack, isShop = false }: RackProps) {
  const { game } = view;
  const { category, open } = rack;

  useEffect(() => {
    const onKey = ({ code, ctrlKey, metaKey, altKey }: KeyboardEvent) => {
      const index = Number(/^(?:Digit|Numpad)([1-7])$/.exec(code)?.[1]);
      if (index && !ctrlKey && !metaKey && !altKey) open(CATEGORIES[index - 1]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const hasLure = isLure(game.baitId);
  const weak = weakestParts(game.tackle, findBait(game.baitId)!);
  const pictures: Record<Category, string> = {
    ...game.tackle,
    baits: hasLure ? "pan" : game.baitId,
    lures: hasLure ? game.baitId : "senuelo",
  };
  const isIdle = (kind: Category) => (hasLure ? ["float", "hook", "baits"].includes(kind) : kind === "lures");

  return (
    <>
      <div role="group" aria-label="Partes del equipo" className={styles.rail}>
        {CATEGORIES.map((kind, i) => (
          <button
            key={kind}
            type="button"
            aria-pressed={category === kind}
            aria-keyshortcuts={String(i + 1)}
            data-idle={isIdle(kind) || undefined}
            data-weak={(isSlot(kind) && weak.length === 1 && weak[0] === kind) || undefined}
            onClick={() => open(kind)}
          >
            <Image src={pictureOf(pictures[kind])} alt="" width={96} height={56} />
            {NAMES[kind].one}
          </button>
        ))}
      </div>
      {isSlot(category) ? (
        <Parts key={category} view={view} session={session} rack={rack} slot={category} canBuy={isShop || ANYWHERE.includes(category)} />
      ) : (
        <Baits key={category} view={view} session={session} rack={rack} canBuy={isShop || ANYWHERE.includes(category)} />
      )}
    </>
  );
}

function Parts({ view, session, rack, slot, canBuy }: RackProps & { slot: Slot; canBuy: boolean }) {
  const { game, busy } = view;
  const current = partOf(game.tackle, slot);
  const part = listGear(slot).find(({ id }) => id === rack.id) ?? current;
  const isUsed = part.id === current.id;
  const isMine = isOwned(part, game.gear);
  const change = equip(game.tackle, slot, part.id, game.gear);
  const problem = !isUsed && "problem" in change ? change.problem : null;
  // Another part may have to change with it.
  const lost = "tackle" in change
    ? (["reel", "line"] as const).filter((other) => other !== slot && change.tackle[other] !== game.tackle[other])
    : [];
  const isOff = isLure(game.baitId) && (slot === "float" || slot === "hook");
  return (
    <>
      <ul ref={centre} aria-label={NAMES[slot].many} className={styles.tiles}>
        {listGear(slot).map((other) => (
          <Tile
            key={other.id}
            id={other.id}
            name={other.name}
            badge={"strength" in other ? `${kilosHeld(other.strength)} kg` : "capacity" in other ? `${other.capacity} m` : undefined}
            price={isOwned(other, game.gear) ? undefined : other.price}
            note={other.id === current.id ? "En uso" : "En la mochila"}
            isUsed={other.id === current.id}
            isPicked={other.id === part.id}
            onPick={rack.pick}
          />
        ))}
      </ul>
      <section aria-label={part.name} className={styles.detail}>
        <h3>{part.name}</h3>
        <p>
          {part.description}
          {"weight" in part && ` Equipo ${CLASS_NAMES[part.weight].toLowerCase()}.`}
        </p>
        <Stats stats={STATS[slot] as Stat<typeof part>[]} part={part} current={isUsed ? undefined : current} />
        {problem && <p className={styles.problem}>{problem}</p>}
        {!isUsed && lost.map((other) => (
          <p key={other} className={styles.problem}>
            También cambia {other === "reel" ? "el reel" : "la tanza"}: {partOf(game.tackle, other).name} no va con {part.name}.
          </p>
        ))}
        {isOff && <p className={styles.problem}>Con señuelo va sin boya ni anzuelo. Volvé a una carnada para usarlos.</p>}
        <div className={styles.actions}>
          {isUsed ? (
            <span className={styles.used}>En uso</span>
          ) : isMine ? (
            <button type="button" className={buttons.button} disabled={busy || problem !== null} onClick={() => session.equipGear(slot, part.id)}>
              Usar
            </button>
          ) : canBuy ? (
            <Buy label="Comprar" cost={part.price} coins={game.coins} busy={busy} onBuy={() => session.buyGear(slot, part.id)} />
          ) : (
            <p className={styles.elsewhere}>{formatCoins(part.price)}, en la tienda de pesca</p>
          )}
        </div>
      </section>
    </>
  );
}

function Baits({ view, session, rack, canBuy }: RackProps & { canBuy: boolean }) {
  const { game, busy } = view;
  const areLures = rack.category === "lures";
  const baits = BAITS.filter((bait) => "isLure" in bait === areLures);
  const bait = baits.find(({ id }) => id === rack.id) ?? baits[0];
  const current = findBait(game.baitId)!;
  const isUsed = bait.id === game.baitId;
  const isEndless = "unlimited" in bait;
  const count = game.baits[bait.id] ?? 0;
  const cost = bait.price * bait.pack;
  const attracts = SPECIES.filter((species) => species.baits[bait.id] >= 1).map(({ name }) => name.toLowerCase());
  return (
    <>
      <ul ref={centre} aria-label={NAMES[rack.category].many} className={styles.tiles}>
        {baits.map((other) => {
          const owned = game.baits[other.id] ?? 0;
          const isFree = "unlimited" in other;
          return (
            <Tile
              key={other.id}
              id={other.id}
              name={other.name}
              badge={isFree ? "∞" : owned > 0 ? `× ${owned}` : undefined}
              price={isFree || owned > 0 ? undefined : other.price * other.pack}
              note={other.id === game.baitId ? "En uso" : "En la mochila"}
              isUsed={other.id === game.baitId}
              isPicked={other.id === bait.id}
              onPick={rack.pick}
            />
          );
        })}
      </ul>
      <section aria-label={bait.name} className={styles.detail}>
        <h3>{bait.name}</h3>
        <p>{bait.description}</p>
        <p>
          La buscan: <b>{attracts.join(", ")}</b>.
        </p>
        <Stats stats={BAIT_STATS} part={bait} current={isUsed ? undefined : current} />
        <div className={styles.actions}>
          {isUsed && <span className={styles.used}>{isEndless ? "En uso" : `En uso. Te quedan ${count}`}</span>}
          {!isUsed && (isEndless || count > 0) && (
            <button type="button" className={canBuy && !isEndless ? buttons.quiet : buttons.button} disabled={busy} onClick={() => session.equipBait(bait.id)}>
              Usar
            </button>
          )}
          {!isEndless && canBuy && (
            <Buy label={bait.pack > 1 ? `${bait.pack} por` : "Comprar"} cost={cost} coins={game.coins} busy={busy} onBuy={() => session.buyBait(bait.id)} />
          )}
          {!isEndless && !canBuy && count === 0 && (
            <p className={styles.elsewhere}>{formatCoins(cost)}, en la tienda de pesca</p>
          )}
        </div>
      </section>
    </>
  );
}

function Buy({ label, cost, coins, busy, onBuy }: { label: string; cost: number; coins: number; busy: boolean; onBuy: () => void }) {
  const missing = cost - coins;
  return (
    <button type="button" className={buttons.button} disabled={busy || missing > 0} onClick={onBuy}>
      {missing > 0 ? `Te faltan ${formatCoins(missing)}` : (
        <>
          {label}
          <span className={styles.price}>
            <CoinIcon />
            {cost}
          </span>
        </>
      )}
    </button>
  );
}

interface TileProps {
  id: string;
  name: string;
  picture?: string;
  badge?: string;
  /** Of what the player does not have yet. */
  price?: number;
  note: string;
  isUsed?: boolean;
  isPicked: boolean;
  onPick: (id: string) => void;
}

export function Tile({ id, name, picture = pictureOf(id), badge, price, note, isUsed, isPicked, onPick }: TileProps) {
  return (
    <li>
      <button type="button" className={styles.tile} aria-pressed={isPicked} data-used={isUsed || undefined} data-new={price !== undefined || undefined} onClick={() => onPick(id)}>
        <span className={styles.picture}>
          <Image src={picture} alt="" width={144} height={84} />
          {badge && <b>{badge}</b>}
        </span>
        <span className={styles.name}>{name}</span>
        {price === undefined ? (
          <span className={styles.note}>{note}</span>
        ) : (
          <span className={styles.price}>
            <CoinIcon />
            {price}
          </span>
        )}
      </button>
    </li>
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

/** What the equipment on the stage can land, species by species. */
export function Catchable({ rack: { tackle, baitId } }: { rack: RackState }) {
  const bait = findBait(baitId)!;
  const setup = assemble(tackle, bait);
  const [held, reach, , appeal] = SETUP_STATS.map(({ read, unit = "" }) => `${read(setup)}${unit}`);
  const entries = SPECIES.map((species) => {
    const [, most] = species.weight;
    const heaviest = Math.min(most, heaviestCatch(setup.strength, species.difficulty));
    const isFar = species.distance > setup.reach;
    const isTempted = species.baits[bait.id as BaitId] >= TEMPTED;
    return {
      species,
      share: Math.sqrt(heaviest / most),
      isLikely: isTempted && !isFar,
      note: !isTempted ? "Pide otra carnada" : isFar ? "Está más lejos" : heaviest === most ? "De cualquier peso" : `Hasta ${shortWeight(heaviest)}`,
    };
  });
  entries.sort((a, b) => Number(b.isLikely) - Number(a.isLikely));
  return (
    <>
      <p>
        Aguanta <b>{held}</b>, llega a <b>{reach}</b> y atrae <b>{appeal}</b>
      </p>
      <ul aria-label="Qué podés sacar con este equipo" className={styles.catchable}>
        {entries.map(({ species, share, isLikely, note }) => (
          <li key={species.id} data-off={!isLikely || undefined}>
            <b>{species.name}</b>
            <span className={styles.track}>
              <span style={{ width: `${isLikely ? share * 100 : 0}%` }} />
            </span>
            {note}
          </li>
        ))}
      </ul>
    </>
  );
}
