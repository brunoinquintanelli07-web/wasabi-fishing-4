import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FishMark } from "@/components/icons";
import { Pond } from "@/components/Pond";
import { Screen } from "@/components/Screen";
import { GAME_TAGLINE, GAME_TITLE } from "@/config";
import { LoginForm } from "@/features/auth/LoginForm";
import { getPlayer } from "@/features/players/session";
import styles from "./page.module.css";

export const metadata: Metadata = { title: `Entrar | ${GAME_TITLE}` };

export default async function LoginPage() {
  if (await getPlayer()) redirect("/");

  return (
    <Screen tone="wasabi">
      <Pond />
      <div className={styles.columns}>
        <div>
          <FishMark className={styles.mark} />
          <h1 className={styles.title}>{GAME_TITLE}</h1>
          <p className={styles.tagline}>{GAME_TAGLINE}</p>
        </div>
        <LoginForm />
      </div>
    </Screen>
  );
}
