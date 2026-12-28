/** Creates the players that do not exist yet. Safe to run more than once. */
import { createClient } from "@supabase/supabase-js";
import { hash } from "bcryptjs";
import { usernameToEmail } from "../src/features/auth/username.ts";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in .env.local`);
  return value;
}

const supabase = createClient(
  required("SUPABASE_URL"),
  required("SUPABASE_SECRET_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);
// Imported as a bcrypt hash: plain passwords must meet Supabase's length rule,
// and the shared initial password does not have to.
const password = required("SEED_USER_PASSWORD");
const usernames = required("SEED_USERNAMES")
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);

const { data: existing, error: listError } =
  await supabase.auth.admin.listUsers({ perPage: 1000 });
if (listError) throw listError;
const idByEmail = new Map(existing.users.map((user) => [user.email, user.id]));

for (const username of usernames) {
  const email = usernameToEmail(username);
  let id = idByEmail.get(email);
  const isNew = !id;

  if (!id) {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password_hash: await hash(password, 10),
      email_confirm: true,
    });
    if (error) throw new Error(`${username}: ${error.message}`);
    id = data.user.id;
  }

  // ignoreDuplicates keeps the points of players that already have a profile.
  const { error } = await supabase
    .from("profiles")
    .upsert({ id, username }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(`${username}: ${error.message}`);

  console.log(`${username}: ${isNew ? "created" : "already exists"}`);
}
