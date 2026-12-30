import { CoinIcon } from "@/components/icons";
import buttons from "@/components/button.module.css";
import { formatCoins } from "@/features/scoreboard/format";
import { CAKES, type Cake } from "../cakes";
import { Frame, type ItemsProps } from "./items";
import styles from "./items.module.css";

/** A slice of cake seen from the front, in the colours of its kind. */
function CakeIcon({ cake }: { cake: Cake }) {
  const [sponge, frosting, topping] = cake.colors;
  return (
    <svg viewBox="0 0 64 56" aria-hidden="true">
      <ellipse cx="32" cy="50" rx="30" ry="5" fill="#d9d2c3" />
      <path d="M8 24v22c0 3 11 5 24 5s24-2 24-5V24z" fill={sponge} />
      <path d="M8 34c8 4 40 4 48 0v5c-8 4-40 4-48 0z" fill={frosting} />
      <ellipse cx="32" cy="24" rx="24" ry="7" fill={frosting} />
      {[17, 32, 47].map((x) => (
        <circle key={x} cx={x} cy={x === 32 ? 16 : 20} r="5" fill={topping} />
      ))}
    </svg>
  );
}

/** The counter of the pastry shop. */
export function PastryCounter({ view, session }: ItemsProps) {
  const { coins, cakes } = view.game;
  return (
    <Frame title="GORDA GAMARRA" view={view}>
      <p className={styles.note}>Las tortas van a la mochila. Con una se calma a una banda de enanos.</p>
      <ul className={styles.list}>
        {CAKES.map((cake) => (
          <li key={cake.id} className={styles.fish}>
            <CakeIcon cake={cake} />
            <div>
              <p className={styles.name}>{cake.name}</p>
              <p>{cake.description}</p>
              <p>Tenés {cakes[cake.id] ?? 0}</p>
            </div>
            <button
              type="button"
              className={`${buttons.button} ${styles.small}`}
              aria-label={`Comprar ${cake.name} por ${formatCoins(cake.price)}`}
              disabled={view.busy || coins < cake.price}
              onClick={() => session.buyCake(cake.id)}
            >
              <CoinIcon /> {cake.price}
            </button>
          </li>
        ))}
      </ul>
    </Frame>
  );
}

/** The cakes that are in the backpack. */
export function CakeBag({ cakes }: { cakes: ItemsProps["view"]["game"]["cakes"] }) {
  const owned = CAKES.filter(({ id }) => (cakes[id] ?? 0) > 0);
  if (owned.length === 0) return <p className={styles.note}>No hay tortas. Se compran en la pastelería, bajando la escalera del café.</p>;
  return (
    <ul aria-label="Tortas" className={styles.list}>
      {owned.map((cake) => (
        <li key={cake.id} className={styles.fish}>
          <CakeIcon cake={cake} />
          <div>
            <p className={styles.name}>{cake.name}</p>
            <p>{cake.description}</p>
          </div>
          <p className={styles.name}>× {cakes[cake.id]}</p>
        </li>
      ))}
    </ul>
  );
}
