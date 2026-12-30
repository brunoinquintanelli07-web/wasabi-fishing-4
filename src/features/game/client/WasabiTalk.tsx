import styles from "./WasabiTalk.module.css";

/** Wasabi offers his flask: the player takes it or not. */
export function WasabiTalk({ onAccept, onRefuse }: { onAccept: () => void; onRefuse: () => void }) {
  return (
    <div className={styles.talk}>
      <h2>Wasabi</h2>
      <p>Te estira un frasquito sin ninguna etiqueta.</p>
      <blockquote>«No tiene nombre. Dura poquito. ¿Querés probar?»</blockquote>
      <div className={styles.answers}>
        <button type="button" className={styles.accept} onClick={onAccept}>
          Aceptar el frasquito
        </button>
        <button type="button" className={styles.refuse} onClick={onRefuse}>
          No, gracias
        </button>
      </div>
    </div>
  );
}
