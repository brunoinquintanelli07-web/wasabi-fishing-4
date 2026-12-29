import type { Metadata } from "next";
import { Screen } from "@/components/Screen";
import { GAME_TITLE } from "@/config";
import { requirePlayer } from "@/features/players/session";
import { getRanking } from "@/features/scoreboard/queries";
import { RankingList } from "@/features/scoreboard/RankingList";

export const metadata: Metadata = { title: `Ranking | ${GAME_TITLE}` };

export default async function RankingPage() {
  const player = await requirePlayer();
  const ranking = await getRanking();

  return (
    <Screen tone="ginger" player={player} title="Ranking">
      <RankingList ranking={ranking} playerId={player.id} />
    </Screen>
  );
}
