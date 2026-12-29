/**
 * Records the songs of composer.ts to public/musica. Run it only after changing
 * one. It needs ffmpeg, Chrome and `npm install --no-save playwright-core`:
 *
 *   node scripts/songs/render.ts [id...]
 *
 * With ids, only those songs are recorded again.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";

// Not a dependency of the project, so its types may be missing.
const library: string = process.env.PLAYWRIGHT ?? "playwright-core";
const { chromium } = await import(library);
const code = stripTypeScriptTypes(readFileSync(new URL("composer.ts", import.meta.url), "utf8"));
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
const url = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
const all: string[] = await page.evaluate(`import("${url}").then(({ SONGS }) => SONGS.map(({ id }) => id))`);
const asked = process.argv.slice(2);
const ids = asked.length ? all.filter((id) => asked.includes(id)) : all;
for (const id of ids) {
  const samples: string = await page.evaluate(`import("${url}").then(async ({ SONGS, renderSong }) => {
    const bytes = new Uint8Array((await renderSong(SONGS.find((song) => song.id === "${id}"))).buffer);
    let text = "";
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
    return btoa(text);
  })`);
  const file = `public/musica/${id}.mp3`;
  const { status, stderr } = spawnSync("ffmpeg", [
    "-y", "-f", "f32le", "-ar", "44100", "-ac", "1", "-i", "-",
    "-af", "acompressor=threshold=-18dB:ratio=3:attack=5:release=150,loudnorm=I=-14:TP=-1.5:LRA=9",
    "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "96k", file,
  ], { input: Buffer.from(samples, "base64") });
  if (status !== 0) throw new Error(String(stderr));
  console.log(file, Math.round(statSync(file).size / 1024), "KB");
}
await browser.close();
