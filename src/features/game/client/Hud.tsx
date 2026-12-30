import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { CoinIcon, SoundIcon, StarIcon } from "@/components/icons";
import { FishIllustration } from "@/features/scoreboard/FishIllustration";
import { formatWeight } from "@/features/scoreboard/format";
import { spareCake } from "../cakes";
import { findBait, findSpecies, illustrationOf, pictureOf } from "../catalog";
import { CROWD } from "../gnomes";
import { partOf } from "../gear";
import styles from "./Hud.module.css";
import { formatClock, type FishingSession, type Panel, type Phase, type View } from "./session";
import type { VenueKind } from "@/features/venues/plans";

const number = new Intl.NumberFormat("es-UY");
const metres = new Intl.NumberFormat("es-UY", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** What to do next, for mouse and for touch. */
const HINTS: Partial<Record<Phase, [mouse: string, touch: string]>> = {
  ready: ["Mantené el clic para cargar el lanzamiento", "Mantené Lanzar para cargar"],
  charging: ["Soltá para lanzar", "Soltá para lanzar"],
  waiting: ["Esperá a que se hunda la boya. Podés caminar", "Esperá a que se hunda la boya. Podés caminar"],
  retrieving: ["Mantené el clic para traer el señuelo", "Mantené Traer para mover el señuelo"],
  bite: ["¡Picó! Hacé clic", "¡Picó! Tocá Clavar"],
  fighting: ["Mantené el clic para recoger. Soltá si llega al rojo", "Mantené Recoger. Soltá si llega al rojo"],
};

interface HudProps {
  view: View;
  session: FishingSession;
  surface: RefObject<HTMLDivElement | null>;
  onToggle: (panel: Panel) => void;
  onUse: () => void;
}

export function Hud({ view, session, surface, onToggle, onUse }: HudProps) {
  const { phase, game, message, caught, panel } = view;
  const isFree = useIsMouseFree(surface);
  const rod = partOf(game.tackle, "rod");
  const bait = findBait(game.baitId)!;
  const isAttack = phase === "hooking" && Boolean(bait.isLure);
  const hint =
    isAttack ? ["¡Te atacó!", "¡Te atacó!"]
    : phase === "ready" && (view.isIndoors || view.near) ? undefined
    : HINTS[phase];

  return (
    <div className={styles.hud}>
      <div className={styles.top}>
        <Link href="/" className={styles.button}>
          Salir
        </Link>
        <dl className={styles.wallet}>
          <div>
            <CoinIcon />
            <dt>Wasabi Coins</dt>
            <dd data-testid="coins">{number.format(game.coins)}</dd>
          </div>
          <div>
            <StarIcon />
            <dt>Puntos</dt>
            <dd data-testid="points">{number.format(game.points)}</dd>
          </div>
        </dl>
        <div className={styles.buttons}>
          <button type="button" className={styles.button} aria-keyshortcuts="E" onClick={() => onToggle("backpack")}>
            Mochila <kbd>E</kbd>
          </button>
          <button type="button" className={styles.button} aria-keyshortcuts="M" onClick={() => onToggle("map")}>
            Mapa <kbd>M</kbd>
          </button>
          <button type="button" className={styles.button} aria-keyshortcuts="P" onClick={() => onToggle("ranking")}>
            Ranking <kbd>P</kbd>
          </button>
          <MuteButton sounds={session.sounds} />
        </div>
      </div>

      <button type="button" className={styles.gear} aria-keyshortcuts="Q" aria-label={`Cambiar carnada. Caña: ${rod.name}. Carnada: ${bait.name}`} onClick={() => session.nextBait()}>
        <Image src={pictureOf(rod.id)} alt="" width={96} height={56} />
        <span className={styles.rod}>{rod.name}</span>
        {/* The key replays the small jump when the bait changes. */}
        <Image key={bait.id} src={pictureOf(bait.id)} alt="" width={96} height={56} className={styles.bait} />
        <span>
          {bait.name}
          {!bait.unlimited && ` × ${game.baits[game.baitId] ?? 0}`} <kbd>Q</kbd>
        </span>
      </button>

      <RadioLock sounds={session.sounds} />

      {view.gnomes > 0 && !panel && <GnomeAlert view={view} session={session} />}

      {view.isInSecret && !panel && (
        <button type="button" className={styles.pocket} aria-keyshortcuts="G" disabled={!view.flowers || view.isSmoking} onClick={() => session.smoke()}>
          Flores: <strong>{view.flowers}</strong>
          <span>
            <kbd>G</kbd> {view.isSmoking ? "Fumando…" : "Armar y fumar"}
          </span>
        </button>
      )}

      {phase !== "caught" && !panel && !view.spin && <span className={styles.sight} aria-hidden="true" />}

      <div className={styles.bottom}>
        {message && (
          <p className={styles.message} data-bad={message.bad || undefined} role="status">
            {message.text}
          </p>
        )}
        {phase === "charging" && <PowerBar session={session} />}
        {phase === "retrieving" && <LureMeter session={session} />}
        {phase === "fighting" && <TensionBar session={session} />}
        {view.near && (phase === "ready" || phase === "waiting") && !panel && !view.spin && (
          <Prompt near={view.near} session={session} isDancing={view.isDancing} onUse={onUse} onSongs={() => onToggle("radio")} />
        )}
        {hint && !message && !panel && (
          <p className={styles.hint} data-urgent={phase === "bite" || isAttack || undefined}>
            <span className={styles.forMouse}>{hint[0]}</span>
            <span className={styles.forTouch}>{hint[1]}</span>
          </p>
        )}
      </div>

      {phase === "caught" && caught && <CaughtCard fish={caught} />}

      {isFree && !panel && phase !== "caught" && (
        <p className={styles.start}>
          <strong>Hacé clic para jugar</strong>
          <span>WASD para caminar, el mouse para mirar y el clic para pescar</span>
          <span>F para usar lo que tengas cerca. Con E abrís la mochila y cambiás tu equipo</span>
          <span>Shift para correr y la barra espaciadora para saltar</span>
          <span>Si aparecen enanos verdes, G para tirar patadas</span>
          <span>Sin mouse: flechas para mirar y Enter para pescar</span>
        </p>
      )}

      {view.signedOut && (
        <p className={styles.start} role="alert">
          <strong>Tu sesión terminó</strong>
          <Link href="/login" className={styles.button}>Volver a entrar</Link>
        </p>
      )}
    </div>
  );
}

const ACTIONS: Record<Exclude<VenueKind, "radio" | "dance">, string> = {
  fishmonger: "Vender peces",
  tackle: "Ver la tienda",
  casino: "Jugar a la ruleta",
  slots: "Jugar a la tragamonedas",
  lobo: "Hablarle a Jere",
  secretDoor: "Revisar la pared",
  wasabi: "Hablar con Wasabi",
  plant: "Recoger una flor",
  dj: "Pedir otro tema",
  pastry: "Ver las tortas",
};

function MuteButton({ sounds }: { sounds: FishingSession["sounds"] }) {
  const { isMuted } = useSyncExternalStore(sounds.subscribe, sounds.getView, sounds.getView);
  return (
    <button type="button" className={styles.button} aria-keyshortcuts="N" aria-pressed={isMuted} aria-label="Silenciar" onClick={() => sounds.toggleMute()}>
      <SoundIcon isMuted={isMuted} /> <kbd>N</kbd>
    </button>
  );
}

/** Green gnomes are after the player: what can be done about it. */
function GnomeAlert({ view, session }: { view: View; session: FishingSession }) {
  const cake = spareCake(view.game.cakes);
  const isCrowd = view.gnomes >= CROWD;
  return (
    <div className={styles.alert} role="alert">
      <p>
        <strong>{view.gnomes === 1 ? "¡Un enano verde!" : `¡${view.gnomes} enanos verdes!`}</strong>
        {isCrowd && !cake && " Con una torta de GORDA GAMARRA se calmarían."}
      </p>
      <button type="button" className={styles.button} aria-keyshortcuts="G" onClick={() => session.kick()}>
        <kbd>G</kbd> Patada
      </button>
      {isCrowd && cake && (
        <button type="button" className={styles.button} aria-keyshortcuts="T" disabled={view.busy} onClick={() => session.giveCake()}>
          <kbd>T</kbd> Darles una torta
        </button>
      )}
    </div>
  );
}

/** While Jere has the radio, how long it lasts is always in sight. */
function RadioLock({ sounds }: { sounds: FishingSession["sounds"] }) {
  const { lock } = useSyncExternalStore(sounds.subscribe, sounds.getView, sounds.getView);
  if (lock === null) return null;
  return (
    <p className={styles.lock}>
      Jere tiene la radio <strong>{formatClock(lock)}</strong>
    </p>
  );
}

/** What the player has in front. It is a button, so it also works by touch. */
function Prompt({ near, session, isDancing, onUse, onSongs }: {
  near: VenueKind; session: FishingSession; isDancing: boolean; onUse: () => void; onSongs: () => void;
}) {
  const { sounds } = session;
  const { isOn, lock } = useSyncExternalStore(sounds.subscribe, sounds.getView, sounds.getView);
  const label =
    near === "radio" ? (lock !== null ? "Radio ocupada" : isOn ? "Apagar la radio" : "Encender la radio")
    : near === "dance" ? (isDancing ? "Dejar de bailar" : "Bailar")
    : ACTIONS[near];
  return (
    <div className={styles.prompts}>
      <button type="button" className={styles.button} aria-keyshortcuts="F" onClick={onUse}>
        <kbd>F</kbd> {label}
      </button>
      {near === "radio" && (
        <button type="button" className={styles.button} aria-keyshortcuts="R" onClick={onSongs}>
          <kbd>R</kbd> Canciones
        </button>
      )}
    </div>
  );
}

/** True while a mouse player still has to click the scene. */
function useIsMouseFree(surface: RefObject<HTMLDivElement | null>) {
  const [isFree, setIsFree] = useState(
    () => !window.matchMedia("(pointer: coarse)").matches,
  );
  useEffect(() => {
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const onLock = () => setIsFree(document.pointerLockElement !== surface.current);
    // Browsers without pointer lock, and keyboard players, dismiss it by playing.
    const onKey = (event: KeyboardEvent) => {
      if (/^(Key[WASD]|Space|Enter|Arrow\w+)$/.test(event.code)) setIsFree(false);
    };
    const onLockError = () => setIsFree(false);
    document.addEventListener("pointerlockchange", onLock);
    document.addEventListener("pointerlockerror", onLockError);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerlockchange", onLock);
      document.removeEventListener("pointerlockerror", onLockError);
      window.removeEventListener("keydown", onKey);
    };
  }, [surface]);
  return isFree;
}

/** Writes to the page on every frame without rendering React again. */
function useFrameLoop(draw: () => void) {
  const latest = useRef(draw);
  useEffect(() => {
    latest.current = draw;
  });
  useEffect(() => {
    let frame = 0;
    const loop = () => {
      latest.current();
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, []);
}

function PowerBar({ session }: { session: FishingSession }) {
  const name = useRef<HTMLSpanElement>(null);
  const fill = useRef<HTMLSpanElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  useFrameLoop(() => {
    if (!fill.current || !label.current) return;
    fill.current.style.transform = `scaleX(${session.power})`;
    const { player, target } = session;
    label.current.textContent = `${metres.format(Math.hypot(target.x - player.x, target.z - player.z))} m`;
    name.current!.textContent = session.place.spotAt(target.x, target.z)?.name ?? "Lanzamiento";
  });
  return (
    <div className={styles.meter}>
      <p><span ref={name} /><span ref={label} /></p>
      <div className={styles.track}><span ref={fill} className={styles.power} /></div>
    </div>
  );
}

/** How far the lure is and what it is doing. */
function LureMeter({ session }: { session: FishingSession }) {
  const meter = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const state = useRef<HTMLSpanElement>(null);
  useFrameLoop(() => {
    if (!meter.current || !label.current || !state.current) return;
    const { lure, player, reeling, isChased } = session;
    label.current.textContent = `${metres.format(Math.hypot(lure.x - player.x, lure.z - player.z))} m`;
    meter.current.dataset.chased = String(isChased);
    state.current.textContent =
      isChased ? "¡Algo lo sigue! No pares" : reeling ? "Nadando" : "Se hunde";
  });
  return (
    <div ref={meter} className={styles.meter} data-testid="lure">
      <p><span ref={state} /><span ref={label} /></p>
    </div>
  );
}

function TensionBar({ session }: { session: FishingSession }) {
  const needle = useRef<HTMLSpanElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const state = useRef<HTMLSpanElement>(null);
  useFrameLoop(() => {
    const { fight } = session;
    if (!fight || !needle.current || !label.current || !state.current || !meter.current) return;
    needle.current.style.left = `${Math.min(1, fight.tension / 1.25) * 100}%`;
    label.current.textContent = `${metres.format(Math.max(0, fight.distance))} m`;
    const danger = fight.tension > 1 ? "snap" : fight.slack > 0.25 ? "slack" : "";
    meter.current.dataset.danger = danger;
    state.current.textContent =
      danger === "snap" ? "¡Soltá!"
      : danger === "slack" ? "¡Recogé!"
      : fight.stamina < 0.3 ? "Está cansado"
      : fight.running ? "Tira fuerte" : "Afloja";
  });
  return (
    <div ref={meter} className={styles.meter} data-testid="tension">
      <p><span ref={state} /><span ref={label} /></p>
      <div className={styles.track} data-kind="tension">
        <span ref={needle} className={styles.needle} />
      </div>
    </div>
  );
}

function CaughtCard({ fish }: { fish: NonNullable<View["caught"]> }) {
  const species = findSpecies(fish.speciesId)!;
  return (
    <div className={styles.caught} role="status">
      <FishIllustration src={illustrationOf(fish.speciesId)} />
      <div>
        <p className={styles.name}>{species.name}</p>
        <p><i>{species.scientificName}</i>, {species.rarity}</p>
        <p>
          <strong>{formatWeight(fish.grams)}</strong>. Vale {number.format(fish.value)} Wasabi Coins.
        </p>
        <p className={styles.next}>
          <span className={styles.forMouse}>Va a la mochila. Clic para seguir</span>
          <span className={styles.forTouch}>Va a la mochila. Tocá Seguir</span>
        </p>
      </div>
    </div>
  );
}
