import { HomeBackdropLoader } from "@/components/three/HomeBackdropLoader";
import { GAME_TAGLINE, GAME_TITLE } from "@/config";
import { SCENES } from "@/features/scenes/registry";
import styles from "./page.module.css";

export default function HomePage() {
  return (
    <main className={styles.page}>
      <div className={styles.backdrop} aria-hidden="true">
        <HomeBackdropLoader />
      </div>
      <div className={styles.content}>
        <h1 className={styles.title}>{GAME_TITLE}</h1>
        <p className={styles.tagline}>{GAME_TAGLINE}</p>
        <h2 className={styles.heading}>Escenarios en construcción</h2>
        <ul className={styles.scenes}>
          {SCENES.map((scene) => (
            <li key={scene.id}>{scene.name}</li>
          ))}
        </ul>
      </div>
    </main>
  );
}
