import { MenuRows } from "@/components/MenuRows";
import { GAME_TAGLINE, GAME_TITLE } from "@/config";
import { PlayerBar } from "@/features/players/PlayerBar";
import { requirePlayer } from "@/features/players/session";
import styles from "./page.module.css";

export default async function MenuPage() {
  const player = await requirePlayer();

  return (
    <div className={styles.page}>
      <PlayerBar player={player} />
      <main className={styles.main}>
        <div>
          <h1 className={styles.title}>{GAME_TITLE}</h1>
          <p className={styles.tagline}>{GAME_TAGLINE}</p>
        </div>
        <nav aria-label="Menú principal">
          <MenuRows
            rows={[
              { label: "Jugar", href: "/jugar" },
              { label: "Ranking", href: "/ranking" },
              { label: "Historial de capturas", href: "/historial" },
            ]}
          />
        </nav>
      </main>
    </div>
  );
}
