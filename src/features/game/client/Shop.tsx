import { useState } from "react";
import { SLOT_NAMES, SLOTS, type Slot } from "../gear";
import { BaitList, FishList, Frame, PartList, Tabs, type ItemsProps } from "./items";

export function FishMarket(props: ItemsProps) {
  return (
    <Frame title="Pescadería" view={props.view}>
      <FishList {...props} canSell />
    </Frame>
  );
}

type Shelf = "baits" | "lures" | Slot;

/** Everything except fish. The backpack uses the same names. */
export const SHELVES = {
  baits: "Carnadas",
  lures: "Señuelos",
  ...Object.fromEntries(SLOTS.map((slot) => [slot, SLOT_NAMES[slot].many])) as Record<Slot, string>,
};

export function ShelfItems({ shelf, ...props }: ItemsProps & { shelf: Shelf; mode: "buy" | "equip" }) {
  if (shelf === "baits" || shelf === "lures") return <BaitList {...props} areLures={shelf === "lures"} />;
  return <PartList {...props} slot={shelf} />;
}

export function TackleShop(props: ItemsProps) {
  const [shelf, setShelf] = useState<Shelf>("baits");
  return (
    <Frame title="Tienda de pesca" view={props.view}>
      <Tabs tabs={SHELVES} tab={shelf} onTab={setShelf} />
      {/* The key starts the list again from the top. */}
      <ShelfItems key={shelf} {...props} shelf={shelf} mode="buy" />
    </Frame>
  );
}
