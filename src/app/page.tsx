import Image from "next/image";
import Link from "next/link";
import { Bobber, FishMark } from "@/components/icons";
import { Pond } from "@/components/Pond";
import { Screen } from "@/components/Screen";
import { GAME_TAGLINE, GAME_TITLE } from "@/config";
import { getDiary } from "@/features/diary/queries";
import { requirePlayer } from "@/features/players/session";
import { SCENES } from "@/features/scenes/registry";
import { ScenePhoto } from "@/features/scenes/ScenePhoto";
import { getCatches, getRanking } from "@/features/scoreboard/queries";
import styles from "./page.module.css";

export default async function MenuPage() {
  const player = await requirePlayer();
  const [diary, ranking, [latest]] = await Promise.all([
    getDiary(player.id),
    getRanking(),
    getCatches(1),
  ]);
  const found = diary.flatMap((entry) => entry.found ?? []);
  const position = ranking.find(({ id }) => id === player.id)?.position;

  return (
    <Screen tone="wasabi" player={player}>
      <Pond />
      <div className={styles.heading}>
        <h1 className={styles.title}>{GAME_TITLE}</h1>
        <p className={styles.tagline}>{GAME_TAGLINE}</p>
      </div>
      <nav aria-label="Menú principal" className={styles.menu}>
        <Link href="/jugar" className={styles.play}>
          <ScenePhoto sceneId={SCENES[0].id} src={SCENES[0].photo} sizes="(max-width: 56rem) 100vw, 62vw" />
          <Bobber className={styles.bobber} />
          <span className={styles.playLabel}>Jugar</span>
        </Link>
        <Link href="/diario" className={`${styles.tile} ${styles.diary}`}>
          <span className={styles.label}>Diario</span>
          <span>
            {found.length} de {diary.length} peces
          </span>
          {found.length > 0 ? (
            <Image src={found[found.length - 1].illustration} alt="" width={240} height={140} className={styles.fish} />
          ) : (
            <span className={styles.unknown} aria-hidden="true">?</span>
          )}
        </Link>
        <Link href="/ranking" className={`${styles.tile} ${styles.ranking}`}>
          <span className={styles.label}>Ranking</span>
          <span>{position ? `Vas ${position}.º` : "Vendé un pez para entrar"}</span>
          <span className={styles.podium} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </Link>
        <Link href="/historial" className={`${styles.tile} ${styles.catches}`}>
          <span className={styles.label}>Capturas</span>
          <span>{latest ? `La última: ${latest.species}, de ${latest.player}` : "Todavía no hay ninguna"}</span>
          <FishMark className={styles.mark} />
        </Link>
      </nav>
    </Screen>
  );
}
