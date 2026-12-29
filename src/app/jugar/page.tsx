import type { Metadata } from "next";
import { Screen } from "@/components/Screen";
import { GAME_TITLE } from "@/config";
import { requirePlayer } from "@/features/players/session";
import { MapPicker } from "@/features/scenes/MapPicker";

export const metadata: Metadata = { title: `Jugar | ${GAME_TITLE}` };

export default async function PlayPage() {
  const player = await requirePlayer();

  return (
    <Screen tone="nori" player={player} title="¿Dónde pescamos?">
      <MapPicker />
    </Screen>
  );
}
