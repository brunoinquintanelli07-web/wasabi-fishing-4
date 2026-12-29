import Link from "next/link";
import styles from "./MenuRows.module.css";

interface MenuRow {
  label: string;
  /** Without a link the row is shown as pending. */
  href?: string;
}

/** Full-width options, one per line. */
export function MenuRows({ rows }: { rows: MenuRow[] }) {
  return (
    <ul className={styles.rows}>
      {rows.map(({ label, href }) => (
        <li key={label}>
          {href ? (
            <Link href={href} className={styles.row}>
              {label}
            </Link>
          ) : (
            <p className={`${styles.row} ${styles.pending}`}>
              {label}
              <span className={styles.status}>Pendiente</span>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}
