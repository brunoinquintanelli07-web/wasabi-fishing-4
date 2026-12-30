"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SoundSystem } from "@/features/audio/SoundSystem";
import { ScoreboardPanel } from "@/features/scoreboard/ScoreboardPanel";
import type { GameState } from "../types";
import { Backpack } from "./Backpack";
import { PastryCounter } from "./Cakes";
import { Celebration } from "./Celebration";
import { Controls } from "./controls";
import styles from "./Game.module.css";
import { Hud } from "./Hud";
import { Loading } from "./Loading";
import { MapPanel } from "./MapPanel";
import { Panel } from "./Panel";
import { RadioPanel } from "./RadioPanel";
import { Roulette } from "./Roulette";
import { FishingSession, type Panel as PanelId, type Stake } from "./session";
import { FishMarket, TackleShop } from "./Shop";
import { Slots } from "./Slots";
import { Stage, type SceneDefinition } from "./Stage";
import { TouchControls } from "./TouchControls";
import { WasabiTalk } from "./WasabiTalk";

export interface GameProps {
  /** Progress loaded by the server with the page. */
  initial: GameState;
}

/** First-person fishing in any scene that provides a definition. */
export function Game({ definition, initial }: GameProps & { definition: SceneDefinition }) {
  const [session] = useState(() => new FishingSession(definition, initial, new SoundSystem(definition.sounds)));
  const view = useSyncExternalStore(session.subscribe, session.getView, session.getView);
  const surface = useRef<HTMLDivElement>(null);
  const controls = useRef<Controls | null>(null);
  // High-density screens drop to one pixel per point if frames take too long.
  const [maxDpr, setMaxDpr] = useState(1.5);
  const [isReady, setIsReady] = useState(false);
  const start = useCallback(() => setIsReady(true), []);

  useEffect(() => {
    const current = new Controls(surface.current!, session);
    controls.current = current;
    return () => {
      current.dispose();
      session.dispose();
    };
  }, [session]);

  const toggle = (panel: PanelId) => session.openPanel(panel);
  const close = () => toggle(null);
  const isBench = view.panel === "backpack" || view.panel === "tackle";
  // The panel closes at once, to watch the wheel or the reels.
  const bet = (stake: Stake) => void session.bet(stake);

  return (
    <div className={styles.game}>
      <div ref={surface} className={styles.surface} data-ready={isReady || undefined}>
        <Canvas
          camera={{ fov: 58, near: 0.05, far: 400 }}
          dpr={[1, maxDpr]}
          shadows="percentage"
          frameloop={isReady ? "always" : "never"}
        >
          {isReady && <PerformanceMonitor onDecline={() => setMaxDpr(1)} />}
          <Stage definition={definition} session={session} controls={controls} onReady={start} />
        </Canvas>
      </div>
      {isReady ? (
        // Hidden instead of removed, so it remembers that the player has already started.
        <div hidden={isBench}>
          <Hud view={view} session={session} surface={surface} onToggle={toggle} onUse={() => session.use()} />
          <TouchControls phase={view.phase} isIndoors={view.isIndoors} session={session} controls={controls} />
        </div>
      ) : (
        <Loading />
      )}
      {view.panel === "ranking" && (
        <Panel label="Ranking y últimas capturas" onClose={close}>
          <ScoreboardPanel />
        </Panel>
      )}
      {view.panel === "map" && (
        <Panel label="Mapa" onClose={close} size="wide">
          <MapPanel session={session} chart={definition.chart} />
        </Panel>
      )}
      {view.panel === "backpack" && (
        <Panel label="Mochila" onClose={close} size="full">
          <Backpack view={view} session={session} />
        </Panel>
      )}
      {view.panel === "fishmonger" && (
        <Panel label="Pescadería" onClose={close}>
          <FishMarket view={view} session={session} />
        </Panel>
      )}
      {view.panel === "tackle" && (
        <Panel label="Tienda de pesca" onClose={close} size="full">
          <TackleShop view={view} session={session} />
        </Panel>
      )}
      {view.panel === "casino" && (
        <Panel label="Ruleta" onClose={close} size="wide">
          <Roulette view={view} memory={session.betMemory} onBet={bet} />
        </Panel>
      )}
      {view.panel === "slots" && (
        <Panel label="Tragamonedas" onClose={close} size="wide">
          <Slots view={view} memory={session.betMemory} onBet={bet} />
        </Panel>
      )}
      {view.panel === "pastry" && (
        <Panel label="Pastelería GORDA GAMARRA" onClose={close} size="wide">
          <PastryCounter view={view} session={session} />
        </Panel>
      )}
      {view.panel === "wasabi" && (
        <Panel label="Wasabi" onClose={close}>
          <WasabiTalk onAccept={() => session.drink()} onRefuse={() => session.refuseFlask()} />
        </Panel>
      )}
      {view.panel === "radio" && (
        <Panel label="Radio Wasabi" onClose={close}>
          <RadioPanel sounds={session.sounds} />
        </Panel>
      )}
      {view.prize && <Celebration prize={view.prize} />}
    </div>
  );
}
