"use client";

import { useActionState } from "react";
import { signIn } from "./actions";
import styles from "./LoginForm.module.css";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, {
    error: null,
    username: "",
  });

  return (
    <form action={action} className={styles.form}>
      <label className={styles.field}>
        Usuario
        <input
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={50}
          required
          defaultValue={state.username}
        />
      </label>
      <label className={styles.field}>
        Contraseña
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      <p role="alert" className={styles.error}>
        {state.error}
      </p>
      <button type="submit" disabled={pending} className={styles.submit}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
