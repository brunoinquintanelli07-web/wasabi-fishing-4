import { FishIllustration } from "./FishIllustration";
import { formatDate, formatPoints, formatWeight } from "./format";
import styles from "./lists.module.css";
import type { Catch } from "./types";

const LABELS = { kept: "Sin vender", lost: "Perdido en el casino" };

export function CatchList({ catches }: { catches: Catch[] }) {
  if (catches.length === 0) {
    return (
      <p className={styles.note}>
        Todavía no hay capturas. Van a aparecer acá, de todos los jugadores.
      </p>
    );
  }

  return (
    <ul className={styles.list}>
      {catches.map((entry) => (
        <li key={entry.id} className={styles.catch}>
          <FishIllustration src={entry.illustration} />
          <div className={styles.what}>
            <p className={styles.species}>{entry.species}</p>
            <p>
              {entry.player}, <time dateTime={entry.caughtAt}>{formatDate(entry.caughtAt)}</time>
            </p>
          </div>
          <div className={styles.result}>
            <p className={styles.points}>{entry.status === "sold" ? formatPoints(entry.value) : LABELS[entry.status]}</p>
            <p>{formatWeight(entry.weightGrams)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
