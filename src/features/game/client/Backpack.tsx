import { useState } from "react";
import { formatCoins, formatWeight } from "@/features/scoreboard/format";
import { findSpecies, illustrationOf } from "../catalog";
import type { StoredFish } from "../types";
import { Bench } from "./Bench";
import { CakeBag } from "./Cakes";
import styles from "./Bench.module.css";
import { Tabs, type ItemsProps } from "./items";
import { Catchable, labelsOf, Rack, Stats, Tile, useRack } from "./Rack";

type Pocket = "gear" | "fish" | "cakes";

/** What the player carries: the equipment, to change it, and the fish, to look at them. */
export function Backpack({ view, session }: ItemsProps) {
  const { fish } = view.game;
  const [pocket, setPocket] = useState<Pocket>("gear");
  const [pickedId, setPickedId] = useState<number | null>(null);
  const rack = useRack(view);
  const isFish = pocket === "fish";
  const isGear = pocket === "gear";
  const cakes = Object.values(view.game.cakes).reduce((sum, count) => sum + count, 0);
  const picked = fish.find(({ id }) => id === pickedId) ?? fish[0];
  const total = fish.reduce((sum, { value }) => sum + value, 0);
  const tabs = {
    gear: "Equipo",
    fish: fish.length > 0 ? `Peces (${fish.length})` : "Peces",
    cakes: cakes > 0 ? `Tortas (${cakes})` : "Tortas",
  };
  return (
    <Bench
      title="Mochila"
      view={view}
      session={session}
      tabs={<Tabs tabs={tabs} tab={pocket} onTab={setPocket} />}
      exhibit={{ ...rack, focus: isGear ? rack.focus : null, fish: isFish ? (picked ?? null) : null }}
      labels={isGear ? labelsOf(rack, view) : []}
      onPiece={rack.look}
      strip={
        isGear ? <Catchable rack={rack} />
        : isFish && fish.length > 0 ? <p>Todo junto vale <b>{formatCoins(total)}</b>. Se vende en la pescadería del café.</p>
        : null
      }
    >
      {isGear ? <Rack view={view} session={session} rack={rack} />
        : !isFish ? <CakeBag cakes={view.game.cakes} />
        : picked ? <Creel fish={fish} picked={picked} onPick={setPickedId} />
        : <p className={styles.empty}>Todavía no hay peces. Lo que saques aparece acá.</p>}
    </Bench>
  );
}

function Creel({ fish, picked, onPick }: { fish: StoredFish[]; picked: StoredFish; onPick: (id: number) => void }) {
  const species = findSpecies(picked.speciesId)!;
  const [, most] = species.weight;
  const size = { name: "Tamaño", read: ({ grams }: StoredFish) => Math.round((grams / most) * 100), unit: " %", most: 100 };
  return (
    <>
      <ul aria-label="Peces" className={styles.tiles}>
        {fish.map(({ id, speciesId, grams, value }) => (
          <Tile
            key={id}
            id={String(id)}
            name={findSpecies(speciesId)!.name}
            picture={illustrationOf(speciesId)}
            badge={formatWeight(grams)}
            note={`Vale ${value}`}
            isPicked={id === picked.id}
            onPick={(next) => onPick(Number(next))}
          />
        ))}
      </ul>
      <section aria-label={species.name} className={styles.detail}>
        <h3>{species.name}</h3>
        <p>
          <i>{species.scientificName}</i>, {species.rarity}
        </p>
        <p>
          Pesa <b>{formatWeight(picked.grams)}</b> y vale <b>{formatCoins(picked.value)}</b>. Los más grandes llegan a {formatWeight(most)}.
        </p>
        <Stats stats={[size]} part={picked} />
      </section>
    </>
  );
}
