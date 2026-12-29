import type { ReactNode } from "react";
import { CoinIcon, StarIcon } from "@/components/icons";
import { signOut } from "@/features/auth/actions";
import { formatCoins, formatPoints } from "@/features/scoreboard/format";
import styles from "./PlayerBar.module.css";
import type { Player } from "./session";

interface PlayerBarProps {
  player: Player;
  /** Navigation shown before the name. */
  children?: ReactNode;
}

export function PlayerBar({ player, children }: PlayerBarProps) {
  return (
    <header className={styles.bar}>
      {children}
      <p className={styles.username}>{player.username}</p>
      <p className={styles.amount}>
        <CoinIcon />
        <Amount text={formatCoins(player.coins)} />
      </p>
      <p className={styles.amount}>
        <StarIcon />
        <Amount text={formatPoints(player.points)} />
      </p>
      <form action={signOut} className={styles.signOut} data-below-menu={children ? true : undefined}>
        <button type="submit">Cerrar sesión</button>
      </form>
    </header>
  );
}

/** Phones show the number alone: the icon already tells what it is. */
function Amount({ text }: { text: string }) {
  const [number, unit] = text.split(" ");
  return (
    <span>
      {number} <span className={styles.unit}>{unit}</span>
    </span>
  );
}
