import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GAME_TITLE } from "@/config";
import { requirePlayer } from "@/features/players/session";
import { SCENES } from "@/features/scenes/registry";
import { SceneView } from "@/features/scenes/SceneView";
import styles from "./page.module.css";

type Props = PageProps<"/escenarios/[sceneId]">;

async function findScene(params: Props["params"]) {
  const { sceneId } = await params;
  return SCENES.find((scene) => scene.id === sceneId);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const scene = await findScene(params);
  return { title: scene ? `${scene.name} | ${GAME_TITLE}` : GAME_TITLE };
}

export default async function ScenePage({ params }: Props) {
  await requirePlayer();
  const scene = await findScene(params);
  if (!scene) notFound();

  return (
    <main className={styles.page}>
      <div className={styles.canvas} aria-hidden="true">
        <SceneView />
      </div>
      <Link href="/" className={styles.back}>
        Volver al menú
      </Link>
      <div className={styles.caption}>
        <h1>{scene.name}</h1>
        <p>Escenario en construcción</p>
      </div>
    </main>
  );
}
