"use client";

import { useActionState, useState } from "react";
import buttons from "@/components/button.module.css";
import { signIn } from "./actions";
import styles from "./LoginForm.module.css";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, {
    error: null,
    username: "",
  });
  const [isVisible, setIsVisible] = useState(false);

  return (
    <form action={action} className={styles.form} data-failed={(state.error && !pending) || undefined}>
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
      <div className={styles.field}>
        <label htmlFor="password">Contraseña</label>
        <input
          id="password"
          name="password"
          type={isVisible ? "text" : "password"}
          autoComplete="current-password"
          required
        />
        <button type="button" className={styles.reveal} onClick={() => setIsVisible(!isVisible)}>
          {isVisible ? "Ocultar" : "Mostrar"}
        </button>
      </div>
      <p role="alert" className={styles.error}>
        {state.error}
      </p>
      <button type="submit" disabled={pending} className={`${buttons.button} ${styles.submit}`}>
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
