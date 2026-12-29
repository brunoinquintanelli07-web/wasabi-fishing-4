"use client";

import Image from "next/image";
import { useState } from "react";
import { formatWeight } from "@/features/scoreboard/format";
import styles from "./Diary.module.css";
import type { DiaryEntry } from "./types";

/** Index of species next to the page of the chosen one. */
export function Diary({ entries }: { entries: DiaryEntry[] }) {
  const [chosenId, setChosenId] = useState(
    () => (entries.find((entry) => entry.found) ?? entries[0]).id,
  );
  const chosen = entries.find((entry) => entry.id === chosenId)!;
  const total = entries.filter((entry) => entry.found).length;

  return (
    <div className={styles.diary}>
      <article className={styles.page} aria-live="polite">
        {/* The key restarts the entrance of each fish. */}
        <div key={chosen.id} className={styles.figure}>
          {chosen.found ? (
            <Image src={chosen.found.illustration} alt="" width={480} height={280} preload />
          ) : (
            <span className={styles.unknown} aria-hidden="true">?</span>
          )}
        </div>
        <h2 className={styles.name}>{chosen.name}</h2>
        {chosen.found ? (
          <>
            <p>
              <i>{chosen.found.scientificName}</i>
            </p>
            <dl className={styles.facts}>
              <div>
                <dt>Tu récord</dt>
                <dd>{formatWeight(chosen.found.bestGrams)}</dd>
              </div>
              <div>
                <dt>Pescaste</dt>
                <dd>{chosen.found.count}</dd>
              </div>
              <div>
                <dt>Rareza</dt>
                <dd>{chosen.rarity}</dd>
              </div>
            </dl>
          </>
        ) : (
          <>
            <p>Pescalo para descubrir cómo es.</p>
            <dl className={styles.facts}>
              <div>
                <dt>Rareza</dt>
                <dd>{chosen.rarity}</dd>
              </div>
            </dl>
          </>
        )}
      </article>

      <div>
        <p className={styles.progress}>
          Descubriste {total} de {entries.length}
        </p>
        <div className={styles.meter} aria-hidden="true">
          {entries.map((entry) => (
            <i key={entry.id} data-found={entry.found ? true : undefined} />
          ))}
        </div>
        <ul className={styles.index}>
          {entries.map(({ id, name, found }) => (
            <li key={id}>
              <button type="button" aria-pressed={id === chosenId} onClick={() => setChosenId(id)}>
                {found ? (
                  <Image src={found.illustration} alt="" width={72} height={42} />
                ) : (
                  <span className={styles.missing} aria-hidden="true">?</span>
                )}
                {name}
                {!found && <span className={styles.hidden}>, sin descubrir</span>}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
