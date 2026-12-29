import { NextResponse } from "next/server";
import { getPlayer } from "@/features/players/session";
import { getCatches, getRanking } from "@/features/scoreboard/queries";
import type { Scoreboard } from "@/features/scoreboard/types";

const LATEST_CATCHES = 10;

/** Data for the in-game panel. */
export async function GET() {
  const player = await getPlayer();
  if (!player) {
    return NextResponse.json({ error: "signed-out" }, { status: 401 });
  }

  const [ranking, catches] = await Promise.all([
    getRanking(),
    getCatches(LATEST_CATCHES),
  ]);
  const body: Scoreboard = { playerId: player.id, ranking, catches };
  return NextResponse.json(body, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
