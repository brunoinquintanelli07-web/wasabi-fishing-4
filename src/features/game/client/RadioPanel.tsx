import { useState, useSyncExternalStore } from "react";
import buttons from "@/components/button.module.css";
import { addOwnSong, removeOwnSong } from "@/features/audio/library";
import type { SoundSystem } from "@/features/audio/SoundSystem";
import { LOBO_SONG } from "@/features/audio/songs";
import { formatClock } from "./session";
import styles from "./RadioPanel.module.css";

/** Songs of Radio Wasabi, plus those that the player adds from their computer. */
export function RadioPanel({ sounds }: { sounds: SoundSystem }) {
  const { isOn, current, tracks, volume, isMuted, lock, locked } = useSyncExternalStore(sounds.subscribe, sounds.getView, sounds.getView);
  const isLocked = lock !== null;
  const sounding = isLocked ? locked : current;
  const [error, setError] = useState("");

  const add = async (files: File[]) => {
    setError("");
    const songs = files.filter((file) => file.type.startsWith("audio/"));
    try {
      for (const file of songs) await addOwnSong(file);
      if (songs.length < files.length) setError("Algunos archivos no son de audio y no se agregaron.");
    } catch {
      setError("Este navegador no dejó guardar las canciones.");
    }
    await sounds.refresh();
  };

  return (
    <>
      <h2 className={styles.title}>Radio Wasabi</h2>
      {isLocked && (
        <p className={styles.lock} role="status">
          El Lobo tiene la radio: suena {tracks.find(({ id }) => id === locked)?.title ?? LOBO_SONG.title}.
          <strong>{formatClock(lock)}</strong>
        </p>
      )}
      <div className={styles.switches}>
        <button type="button" className={buttons.button} aria-pressed={isOn} disabled={isLocked} onClick={() => sounds.toggleRadio()}>
          {isOn ? "Apagar" : "Encender"}
        </button>
        <button type="button" className={buttons.quiet} aria-pressed={isMuted} onClick={() => sounds.toggleMute()}>
          {isMuted ? "Activar el sonido" : "Silenciar"}
        </button>
      </div>
      <label className={styles.volume}>
        Volumen
        <input
          type="range" min={0} max={1} step={0.05} value={isMuted ? 0 : volume}
          onChange={(event) => sounds.setVolume(Number(event.target.value))}
        />
      </label>
      <ul className={styles.list}>
        {tracks.map(({ id, title, isOwn }) => (
          <li key={id} aria-current={(isOn && id === sounding) || undefined}>
            <button type="button" className={styles.song} disabled={isLocked} onClick={() => sounds.choose(id)}>
              <span className={styles.bars} aria-hidden="true"><i /><i /><i /></span>
              {title}
            </button>
            {isOwn && (
              <button
                type="button"
                className={styles.remove}
                aria-label={`Quitar ${title}`}
                onClick={() => removeOwnSong(Number(id.slice(4))).then(() => sounds.refresh())}
              >
                Quitar
              </button>
            )}
          </li>
        ))}
      </ul>
      <label className={`${buttons.quiet} ${styles.add}`}>
        Agregar canciones de tu compu
        <input
          type="file"
          accept="audio/*"
          multiple
          onChange={(event) => {
            void add([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
        />
      </label>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <p className={styles.note}>Quedan guardadas solo en este navegador. No se suben y nadie más las escucha.</p>
      <p className={styles.note}>
        El Lobo pone la canción que se llame «número cuatro». Si no la agregaste, pone {LOBO_SONG.title}.
      </p>
    </>
  );
}
