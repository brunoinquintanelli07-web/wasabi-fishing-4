import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ViewTransition } from "react";
import { GAME_TITLE } from "@/config";
import { getGameState } from "@/features/game/service";
import { requirePlayer } from "@/features/players/session";
import { ScenePhoto } from "@/features/scenes/ScenePhoto";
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
  const player = await requirePlayer();
  const scene = await findScene(params);
  if (!scene?.available) notFound();
  const initial = await getGameState(player.id);

  return (
    <ViewTransition enter="splash" exit="hold" default="none">
      <main className={styles.page}>
        <h1 className={styles.name}>{scene.name}</h1>
        {/* Stays behind the scene, which fades in over it once it is ready. */}
        <ScenePhoto sceneId={scene.id} src={scene.photo} sizes="100vw" />
        <SceneView sceneId={scene.id} initial={initial} />
      </main>
    </ViewTransition>
  );
}
