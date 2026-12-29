/**
 * Applies the pending files of supabase/migrations, oldest first, and records
 * them in the same table as the Supabase CLI. Safe to run more than once.
 */
import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const DIRECTORY = new URL("../supabase/", import.meta.url);

/** Tables that prove that a file was already run by hand in the SQL Editor. */
const MANUAL_RUNS: Record<string, string> = {
  "20261228000000": "public.profiles",
  "20261229000000": "public.catches",
  "20261230000000": "public.casts",
};

const connection = process.env.POSTGRES_URL_NON_POOLING;
if (!connection) throw new Error("Missing POSTGRES_URL_NON_POOLING in .env.local");
const url = new URL(connection);
const isLocal = ["127.0.0.1", "localhost"].includes(url.hostname);
// The certificate below replaces whatever the connection string asks for.
url.search = "";
const client = new pg.Client({
  connectionString: url.toString(),
  ssl: isLocal ? false : { ca: await readFile(new URL("ca.crt", DIRECTORY), "utf8") },
});
await client.connect();

try {
  await client.query("begin");
  await client.query(`
    create schema if not exists supabase_migrations;
    create table if not exists supabase_migrations.schema_migrations (
      version text primary key, statements text[], name text
    );
  `);
  const { rows } = await client.query<{ version: string }>(
    "select version from supabase_migrations.schema_migrations",
  );
  const done = new Set(rows.map((row) => row.version));

  const files = (await readdir(new URL("migrations/", DIRECTORY))).sort();
  for (const file of files) {
    const [, version, name] = /^(\d+)_(.+)\.sql$/.exec(file) ?? [];
    if (!version || done.has(version)) continue;
    const sql = await readFile(new URL(`migrations/${file}`, DIRECTORY), "utf8");
    const { rows: found } = await client.query<{ exists: boolean }>(
      "select to_regclass($1) is not null as exists",
      [MANUAL_RUNS[version] ?? null],
    );
    if (!found[0].exists) await client.query(sql);
    await client.query(
      `insert into supabase_migrations.schema_migrations (version, statements, name)
       values ($1, $2, $3)`,
      [version, [sql], name],
    );
    console.log(`${file}: ${found[0].exists ? "already there" : "applied"}`);
  }
  await client.query("commit");
  console.log("Database up to date.");
} catch (error) {
  await client.query("rollback");
  throw error;
} finally {
  await client.end();
}
