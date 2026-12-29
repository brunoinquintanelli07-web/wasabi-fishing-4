import Link from "next/link";
import { ViewTransition, type ReactNode } from "react";
import { PlayerBar } from "@/features/players/PlayerBar";
import type { Player } from "@/features/players/session";
import { BackIcon } from "./icons";
import styles from "./Screen.module.css";

interface ScreenProps {
  /** Every section has its own colour, the same as its tile in the menu. */
  tone: "wasabi" | "nori" | "rice" | "ginger" | "water";
  player?: Player;
  /** Title of a page below the menu. It also adds the way back. */
  title?: string;
  children: ReactNode;
}

/** Frame of every page. The incoming one floods in over the previous one. */
export function Screen({ tone, player, title, children }: ScreenProps) {
  return (
    <ViewTransition enter="splash" exit="hold" default="none">
      <div className={styles.screen} data-tone={tone}>
        {player && (
          <PlayerBar player={player}>
            {title && (
              <Link href="/" className={styles.back}>
                <BackIcon />
                Menú
              </Link>
            )}
          </PlayerBar>
        )}
        <main className={styles.main}>
          {title && <h1 className={styles.title}>{title}</h1>}
          {children}
        </main>
      </div>
    </ViewTransition>
  );
}
