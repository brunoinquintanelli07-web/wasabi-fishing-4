"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import buttons from "@/components/button.module.css";
import { CatchList } from "./CatchList";
import { RankingList } from "./RankingList";
import styles from "./ScoreboardPanel.module.css";
import type { Scoreboard } from "./types";

type Status = "loading" | "ready" | "failed" | "signed-out";

/** Ranking and latest catches. Mounted on each opening, so data is always fresh. */
export function ScoreboardPanel() {
  const [status, setStatus] = useState<Status>("loading");
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [attempt, setAttempt] = useState(0);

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
    <div aria-busy={status === "loading"}>
      {status === "loading" && <p role="status">Cargando…</p>}
      {status === "failed" && (
        <div role="alert">
          <p>No se pudo cargar el ranking.</p>
          <button
            type="button"
            className={`${buttons.button} ${styles.retry}`}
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
    </div>
  );
}
