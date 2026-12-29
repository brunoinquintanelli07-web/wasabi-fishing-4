"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CatchList } from "./CatchList";
import { RankingList } from "./RankingList";
import styles from "./ScoreboardPanel.module.css";
import type { Scoreboard } from "./types";

type Status = "loading" | "ready" | "failed" | "signed-out";

/** Ranking and latest catches over the game. P or the button toggles it. */
export function ScoreboardPanel() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key.toLowerCase() === "p") setOpen((current) => !current);
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <>
      <button
        type="button"
        className={styles.toggle}
        aria-expanded={open}
        aria-controls="scoreboard"
        aria-keyshortcuts="P"
        onClick={() => setOpen((current) => !current)}
      >
        {open ? "Cerrar" : "Ranking"}
        <kbd className={styles.key}>P</kbd>
      </button>
      {open && <Panel />}
    </>
  );
}

/** Mounted on each opening, so it always asks for fresh data. */
function Panel() {
  const panel = useRef<HTMLElement>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    return () => {
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, []);

  useEffect(() => {
    const request = new AbortController();
    fetch("/api/scoreboard", { signal: request.signal })
      .then(async (response) => {
        if (response.status === 401) return setStatus("signed-out");
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        setScoreboard((await response.json()) as Scoreboard);
        setStatus("ready");
      })
      .catch(() => {
        if (!request.signal.aborted) setStatus("failed");
      });
    return () => request.abort();
  }, [attempt]);

  return (
    <section
      ref={panel}
      id="scoreboard"
      tabIndex={-1}
      aria-label="Ranking y últimas capturas"
      aria-busy={status === "loading"}
      className={styles.panel}
    >
      {status === "loading" && <p role="status">Cargando…</p>}
      {status === "failed" && (
        <div role="alert">
          <p>No se pudo cargar el ranking.</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              setStatus("loading");
              setAttempt((current) => current + 1);
            }}
          >
            Reintentar
          </button>
        </div>
      )}
      {status === "signed-out" && (
        <p role="alert">
          Tu sesión terminó.{" "}
          <Link href="/login" className={styles.link}>
            Volvé a entrar
          </Link>
          .
        </p>
      )}
      {status === "ready" && scoreboard && (
        <>
          <h2 className={styles.heading}>Ranking</h2>
          <RankingList
            ranking={scoreboard.ranking}
            playerId={scoreboard.playerId}
          />
          <h2 className={styles.heading}>Últimas capturas</h2>
          <CatchList catches={scoreboard.catches} />
        </>
      )}
    </section>
  );
}
