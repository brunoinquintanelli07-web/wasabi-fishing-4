"use client";

import styles from "./error.module.css";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className={styles.page}>
      <h1>No se pudo cargar el juego</h1>
      <p>Revisá tu conexión y probá de nuevo.</p>
      <button type="button" onClick={retry}>
        Reintentar
      </button>
    </main>
  );
}
