import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { GAME_TAGLINE, GAME_TITLE } from "@/config";
import { LoginForm } from "@/features/auth/LoginForm";
import { getPlayer } from "@/features/players/session";
import styles from "./page.module.css";

export const metadata: Metadata = { title: `Entrar | ${GAME_TITLE}` };

export default async function LoginPage() {
  if (await getPlayer()) redirect("/");

  return (
    <main className={styles.page}>
      <div>
        <h1 className={styles.title}>{GAME_TITLE}</h1>
        <p className={styles.tagline}>{GAME_TAGLINE}</p>
      </div>
      <LoginForm />
    </main>
  );
}
