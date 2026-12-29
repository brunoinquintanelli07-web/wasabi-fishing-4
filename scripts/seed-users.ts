/**
 * Creates the players that do not exist yet and gives all of them the shared
 * password. Points and progress are kept. Safe to run more than once.
 */
import { createClient } from "@supabase/supabase-js";
import { usernameToEmail } from "../src/features/auth/username.ts";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name} in .env.local`);
  return value;
}

const supabase = createClient(
  required("SUPABASE_URL"),
  process.env.SUPABASE_SERVICE_ROLE_KEY || required("SUPABASE_SECRET_KEY"),
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const password = required("SEED_USER_PASSWORD");
const usernames = required("SEED_USERNAMES")
  .split(",")
  .map((name) => name.trim())
  .filter(Boolean);

const { data: existing, error: listError } =
  await supabase.auth.admin.listUsers({ perPage: 1000 });
if (listError) throw listError;
const { data: profiles, error: profilesError } = await supabase
  .from("profiles")
  .select("id, username");
if (profilesError) throw profilesError;

/**
 * Finds the account of a player, also when it was created by hand with another
 * email, so that nobody ends up with two accounts.
 */
function findAccount(username: string): string | undefined {
  const email = usernameToEmail(username);
  const exact = existing.users.find((user) => user.email === email);
  if (exact) return exact.id;

  const profile = profiles!.find(
    (row) => usernameToEmail(row.username) === email,
  );
  if (profile) return profile.id;

  const sameName = existing.users.filter(
    (user) => usernameToEmail(user.email?.split("@")[0] ?? "") === email,
  );
  if (sameName.length > 1) {
    throw new Error(`${username}: more than one account has this name`);
  }
  return sameName[0]?.id;
}

for (const username of usernames) {
  const email = usernameToEmail(username);
  let id = findAccount(username);
  const isNew = !id;

  if (!id) {
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (error) throw new Error(`${username}: ${error.message}`);
    id = data.user.id;
  } else {
    const { error } = await supabase.auth.admin.updateUserById(id, {
      email,
      password,
      email_confirm: true,
    });
    if (error) throw new Error(`${username}: ${error.message}`);
  }

  // ignoreDuplicates keeps the points of players that already have a profile.
  const { error } = await supabase
    .from("profiles")
    .upsert({ id, username }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(`${username}: ${error.message}`);

  console.log(`${username}: ${isNew ? "created" : "already there, password set"}`);
}
