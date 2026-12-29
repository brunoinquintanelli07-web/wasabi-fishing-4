import { signOut } from "@/features/auth/actions";
import { formatCoins, formatPoints } from "@/features/scoreboard/format";
import styles from "./PlayerBar.module.css";
import type { Player } from "./session";

export function PlayerBar({ player }: { player: Player }) {
  return (
    <header className={styles.bar}>
      <p className={styles.username}>{player.username}</p>
      <p>{formatPoints(player.points)}</p>
      <p>{formatCoins(player.coins)}</p>
      <form action={signOut} className={styles.signOut}>
        <button type="submit">Cerrar sesión</button>
      </form>
    </header>
  );
}
