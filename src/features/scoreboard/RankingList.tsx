import { formatPoints } from "./format";
import styles from "./lists.module.css";
import type { RankedPlayer } from "./types";

interface RankingListProps {
  ranking: RankedPlayer[];
  /** Highlights the signed-in player. */
  playerId: string;
}

export function RankingList({ ranking, playerId }: RankingListProps) {
  const started = ranking.some((player) => player.points > 0);

  return (
    <>
      {!started && (
        <p className={styles.note}>
          Todavía nadie sumó puntos. La primera captura abre el ranking.
        </p>
      )}
      <ol className={styles.list}>
        {ranking.map((player) => (
          <li
            key={player.id}
            className={styles.player}
            aria-current={player.id === playerId || undefined}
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
