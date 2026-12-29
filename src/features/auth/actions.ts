"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { usernameToEmail } from "./username";

export interface SignInState {
  error: string | null;
  username: string;
}

export async function signIn(
  _previous: SignInState,
  formData: FormData,
): Promise<SignInState> {
  const username = String(formData.get("username") ?? "").slice(0, 50);
  const password = String(formData.get("password") ?? "");
  if (!username.trim() || !password) {
    return { error: "Completá usuario y contraseña.", username };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  });

  if (error) {
    if (error.code === "invalid_credentials") {
      return { error: "Usuario o contraseña incorrectos.", username };
    }
    if (error.status === 429) {
      return { error: "Demasiados intentos. Esperá unos minutos.", username };
    }
    console.error("Sign-in failed", error.status, error.code);
    return { error: "No se pudo conectar. Probá de nuevo.", username };
  }

  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  // "local" ends this session only; other devices stay signed in.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}
