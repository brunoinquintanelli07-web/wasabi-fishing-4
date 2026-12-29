import type { Metadata } from "next";
import { Screen } from "@/components/Screen";
import { GAME_TITLE } from "@/config";
import { Diary } from "@/features/diary/Diary";
import { getDiary } from "@/features/diary/queries";
import { requirePlayer } from "@/features/players/session";

export const metadata: Metadata = { title: `Diario | ${GAME_TITLE}` };

export default async function DiaryPage() {
  const player = await requirePlayer();

  return (
    <Screen tone="rice" player={player} title="Diario">
      <Diary entries={await getDiary(player.id)} />
    </Screen>
  );
}
