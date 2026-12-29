import Image from "next/image";
import { useState } from "react";
import { findBait, pictureOf } from "../catalog";
import { assemble, partOf, SLOT_NAMES, type Slot } from "../gear";
import styles from "./Backpack.module.css";
import { SETUP_STATS } from "./gearStats";
import { FishList, Frame, Stats, Tabs, type ItemsProps } from "./items";
import { SHELVES, ShelfItems } from "./Shop";

type Pocket = "fish" | keyof typeof SHELVES;

/** What the player carries, with the equipment in use always in sight. */
export function Backpack(props: ItemsProps) {
  const { game } = props.view;
  const [pocket, setPocket] = useState<Pocket>("fish");
  const count = game.fish.length;
  const tabs = { fish: count > 0 ? `Peces (${count})` : "Peces", ...SHELVES };
  return (
    <Frame title="Mochila" view={props.view}>
      <div className={styles.layout}>
        <Rigged {...props} pocket={pocket} onPocket={setPocket} />
        <div>
          <Tabs tabs={tabs} tab={pocket} onTab={setPocket} />
          {pocket === "fish" ? <FishList {...props} /> : <ShelfItems key={pocket} {...props} shelf={pocket} mode="equip" />}
        </div>
      </div>
    </Frame>
  );
}

/** The parts in the order in which they are tied, and what they add up to. */
function Rigged({ view, pocket, onPocket }: ItemsProps & { pocket: Pocket; onPocket: (pocket: Pocket) => void }) {
  const { tackle, baitId, baits } = view.game;
  const bait = findBait(baitId)!;
  const slots: Slot[] = bait.isLure ? ["rod", "reel", "line"] : ["rod", "reel", "line", "float", "hook"];
  const [rod, line] = [partOf(tackle, "rod"), partOf(tackle, "line")];
  const pieces: { pocket: Pocket; label: string; id: string; name: string }[] = [
    ...slots.map((slot) => ({ pocket: slot, label: SLOT_NAMES[slot].one, ...partOf(tackle, slot) })),
    {
      pocket: bait.isLure ? "lures" : "baits",
      label: bait.isLure ? "Señuelo" : "Carnada",
      id: bait.id,
      name: bait.unlimited ? bait.name : `${bait.name} × ${baits[baitId] ?? 0}`,
    },
  ];
  return (
    <section aria-label="Equipo en uso" className={styles.rigged}>
      <h3>{bait.isLure ? "Pescás con señuelo" : "Pescás con boya"}</h3>
      <ol>
        {pieces.map((piece) => (
          <li key={piece.pocket}>
            <button type="button" aria-pressed={pocket === piece.pocket} onClick={() => onPocket(piece.pocket)}>
              <Image src={pictureOf(piece.id)} alt="" width={96} height={56} />
              <span>
                {piece.label}
                <b>{piece.name}</b>
              </span>
            </button>
          </li>
        ))}
      </ol>
      <Stats stats={SETUP_STATS} part={assemble(tackle, bait)} />
      <p>
        {rod.strength === line.strength
          ? "Caña y tanza aguantan lo mismo."
          : `Lo primero que cede es ${rod.strength < line.strength ? "la caña" : "la tanza"}.`}
        {bait.isLure ? " El señuelo va sin boya ni anzuelo: trae los suyos." : ""}
      </p>
    </section>
  );
}
