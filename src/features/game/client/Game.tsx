"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ScoreboardPanel } from "@/features/scoreboard/ScoreboardPanel";
import type { GameState } from "../types";
import { Controls } from "./controls";
import styles from "./Game.module.css";
import { Hud } from "./Hud";
import { Panel } from "./Panel";
import { FishingSession } from "./session";
import { Shop } from "./Shop";
import { Stage, type SceneDefinition } from "./Stage";
import { TouchControls } from "./TouchControls";

export interface GameProps {
  /** Progress loaded by the server with the page. */
  initial: GameState;
}

/** First-person fishing in any scene that provides a definition. */
export function Game({ definition, initial }: GameProps & { definition: SceneDefinition }) {
  const [session] = useState(() => new FishingSession(definition, initial));
  const view = useSyncExternalStore(session.subscribe, session.getView, session.getView);
  const surface = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls | null>(null);
  // High-density screens drop to one pixel per point if frames take too long.
  const [maxDpr, setMaxDpr] = useState(1.5);

  useEffect(() => {
    const current = new Controls(surface.current!, session);
    controls.current = current;
    return () => {
      current.dispose();
      session.dispose();
    };
  }, [session]);

  const toggle = (panel: "ranking" | "shop") => {
    session.openPanel(panel);
    if (session.getView().panel) document.exitPointerLock?.();
    else controls.current?.capture();
  };

  return (
    <div className={styles.game}>
      <div ref={surface} className={styles.surface}>
        <Canvas
          camera={{ fov: 58, near: 0.05, far: 400 }}
          dpr={[1, maxDpr]}
          shadows="percentage"
        >
          <PerformanceMonitor onDecline={() => setMaxDpr(1)} />
          <Stage definition={definition} session={session} controls={controls} />
        </Canvas>
      </div>
      <Hud view={view} session={session} surface={surface} onToggle={toggle} />
      <TouchControls phase={view.phase} session={session} controls={controls} />
      {view.panel === "ranking" && (
        <Panel label="Ranking y últimas capturas" onClose={() => toggle("ranking")}>
          <ScoreboardPanel />
        </Panel>
      )}
      {view.panel === "shop" && (
        <Panel label="Mochila y tienda" onClose={() => toggle("shop")}>
          <Shop view={view} session={session} />
        </Panel>
      )}
    </div>
  );
}
