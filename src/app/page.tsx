import Link from "next/link";
import { GAME_TAGLINE, GAME_TITLE } from "@/config";
import { signOut } from "@/features/auth/actions";
import { requirePlayer } from "@/features/players/session";
import { SCENES } from "@/features/scenes/registry";
import styles from "./page.module.css";

export default async function MenuPage() {
  const player = await requirePlayer();

  return (
    <div className={styles.page}>
      <header className={styles.player}>
        <p className={styles.username}>{player.username}</p>
        <p>
          {player.points.toLocaleString("es-UY")}{" "}
          {player.points === 1 ? "punto" : "puntos"}
        </p>
        <form action={signOut} className={styles.signOut}>
          <button type="submit">Cerrar sesión</button>
        </form>
      </header>
      <main className={styles.main}>
        <div>
          <h1 className={styles.title}>{GAME_TITLE}</h1>
          <p className={styles.tagline}>{GAME_TAGLINE}</p>
        </div>
        <nav aria-labelledby="scenes-heading">
          <h2 id="scenes-heading" className={styles.heading}>
            Elegí un escenario
          </h2>
          <ul className={styles.scenes}>
            {SCENES.map((scene) => (
              <li key={scene.id}>
                {scene.available ? (
                  <Link href={`/escenarios/${scene.id}`} className={styles.scene}>
                    {scene.name}
                  </Link>
                ) : (
                  <p className={`${styles.scene} ${styles.pending}`}>
                    {scene.name}
                    <span className={styles.status}>Pendiente</span>
                  </p>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </main>
    </div>
  );
}
