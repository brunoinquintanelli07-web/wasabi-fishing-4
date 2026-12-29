"use client";

import Link from "next/link";
import { useState } from "react";
import { Bobber } from "@/components/icons";
import buttons from "@/components/button.module.css";
import styles from "./MapPicker.module.css";
import { SCENES } from "./registry";
import { ScenePhoto } from "./ScenePhoto";

/** One panel per place. The chosen one opens and the others make room for it. */
export function MapPicker() {
  const [chosen, setChosen] = useState<string>(SCENES[0].id);

  return (
    <ul className={styles.maps}>
      {SCENES.map((scene) => {
        const isOpen = scene.id === chosen;
        return (
          <li key={scene.id} className={styles.map} data-open={isOpen || undefined}>
            {scene.available ? (
              <ScenePhoto sceneId={scene.id} src={scene.photo} sizes="(max-width: 48rem) 100vw, 75vw" />
            ) : (
              <p className={styles.missing}>
                <Bobber />
                Imagen pendiente
              </p>
            )}
            <button
              type="button"
              className={styles.choose}
              aria-pressed={isOpen}
              onClick={() => setChosen(scene.id)}
            >
              <span className={styles.name}>{scene.name}</span>
            </button>
            {isOpen &&
              (scene.available ? (
                <Link href={`/escenarios/${scene.id}`} className={`${buttons.button} ${styles.go}`}>
                  Ir a pescar
                </Link>
              ) : (
                <p className={styles.soon}>Todavía no se puede pescar acá</p>
              ))}
          </li>
        );
      })}
    </ul>
  );
}
