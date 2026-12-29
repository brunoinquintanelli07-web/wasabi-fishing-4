import { StarIcon } from "@/components/icons";
import buttons from "@/components/button.module.css";
import { formatPoints } from "@/features/scoreboard/format";
import { MAX_PRIZE, SYMBOLS, type SlotSymbol } from "../casino";
import styles from "./Casino.module.css";
import { Frame } from "./items";
import type { BetMemory, Stake, View } from "./session";
import { StakePicker, useStake } from "./Stakes";
import { SymbolIcon } from "./SymbolIcon";

const decimal = new Intl.NumberFormat("es-UY");

interface Props {
  view: View;
  memory: BetMemory;
  onBet: (stake: Stake) => void;
}

/** What each line of the reels pays, and what to put in. */
export function Slots({ view, memory, onBet }: Props) {
  const stake = useStake(view, memory);

  const pull = () => {
    const bet = stake.toStake("slots");
    if (bet) onBet(bet);
  };

  return (
    <Frame title="Tragamonedas" view={view} purse={<><StarIcon />Tenés <strong>{formatPoints(view.game.points)}</strong></>}>
      <div className={styles.slots}>
        <table className={styles.pays}>
          <caption>Cuánto paga</caption>
          <thead>
            <tr>
              <th scope="col">Símbolo</th>
              <th scope="col">Tres iguales</th>
              <th scope="col">Dos iguales</th>
            </tr>
          </thead>
          <tbody>
            {(Object.entries(SYMBOLS) as [SlotSymbol, (typeof SYMBOLS)[SlotSymbol]][]).map(([symbol, { name, three, pair }]) => (
              <tr key={symbol}>
                <th scope="row">
                  <SymbolIcon symbol={symbol} />
                  {name}
                </th>
                <td>{decimal.format(three)}x</td>
                <td>{pair ? `${decimal.format(pair)}x` : "Nada"}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div>
          <StakePicker view={view} stake={stake} />
          <button type="button" className={`${buttons.button} ${styles.spin}`} disabled={view.busy || stake.value === null} onClick={pull}>
            Tirar de la palanca
          </button>
          <p className={styles.fine}>
            Premio máximo por tirada: {formatPoints(MAX_PRIZE)}. Se juega solo con puntos y peces del juego, sin dinero real.
          </p>
        </div>
      </div>
    </Frame>
  );
}
