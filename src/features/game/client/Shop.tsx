import { Bench } from "./Bench";
import { FishList, Frame, type ItemsProps } from "./items";
import { Catchable, labelsOf, Rack, useRack } from "./Rack";

export function FishMarket(props: ItemsProps) {
  return (
    <Frame title="Pescadería" view={props.view}>
      <FishList {...props} />
    </Frame>
  );
}

/** Everything can be tried on before buying it. */
export function TackleShop({ view, session }: ItemsProps) {
  const rack = useRack(view);
  return (
    <Bench
      title="Tienda de pesca"
      view={view}
      session={session}
      exhibit={{ ...rack, fish: null }}
      labels={labelsOf(rack, view)}
      onPiece={rack.look}
      strip={<Catchable rack={rack} />}
    >
      <Rack view={view} session={session} rack={rack} isShop />
    </Bench>
  );
}
