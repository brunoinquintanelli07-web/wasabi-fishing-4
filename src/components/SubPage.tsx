import Link from "next/link";
import type { ReactNode } from "react";
import { PlayerBar } from "@/features/players/PlayerBar";
import type { Player } from "@/features/players/session";
import styles from "./SubPage.module.css";

interface SubPageProps {
  player: Player;
  title: string;
  /** Lets the content reach the edges of the screen. */
  wide?: boolean;
  children: ReactNode;
}

/** Frame of the pages one level below the main menu. */
export function SubPage({ player, title, wide = false, children }: SubPageProps) {
  return (
    <>
      <PlayerBar player={player} />
      <main className={styles.main}>
        <Link href="/" className={styles.back}>
          Volver al menú
        </Link>
        <h1 className={styles.title}>{title}</h1>
        <div className={wide ? undefined : styles.content}>{children}</div>
      </main>
    </>
  );
}
