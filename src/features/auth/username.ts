/**
 * Supabase Auth identifies people by email. Players only know their username, so
 * each one maps to an internal address that never receives mail.
 * "Guzmán", "guzman" and " GUZMAN " all map to the same account.
 */
export function usernameToEmail(username: string): string {
  const slug = username
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase();
  return `${slug}@players.wasabi-fishing.invalid`;
}
