import type { CSSProperties } from "react";
import { formatPoints } from "./format";
import styles from "./lists.module.css";
import type { RankedPlayer } from "./types";

interface RankingListProps {
  ranking: RankedPlayer[];
  /** Highlights the signed-in player. */
  playerId: string;
}

export function RankingList({ ranking, playerId }: RankingListProps) {
  const best = Math.max(0, ...ranking.map((player) => player.points));

  return (
    <>
      {best === 0 && (
        <p className={styles.note}>
          Todavía nadie sumó puntos. La primera venta abre el ranking.
        </p>
      )}
      <ol className={styles.ranking}>
        {ranking.map((player) => (
          <li
            key={player.id}
            className={styles.player}
            aria-current={player.id === playerId || undefined}
            // The bar behind each name compares it with the leader.
            style={{ "--share": best ? player.points / best : 0 } as CSSProperties}
          >
            <span className={styles.position}>
              {player.position ?? <span aria-label="Sin posición">–</span>}
            </span>
            <span className={styles.username}>
              {player.username}
              {player.id === playerId && " (vos)"}
            </span>
            <span className={styles.points}>{formatPoints(player.points)}</span>
          </li>
        ))}
      </ol>
    </>
  );
}
