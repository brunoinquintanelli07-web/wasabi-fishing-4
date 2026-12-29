import type { Metadata } from "next";
import { MenuRows } from "@/components/MenuRows";
import { SubPage } from "@/components/SubPage";
import { GAME_TITLE } from "@/config";
import { requirePlayer } from "@/features/players/session";
import { SCENES } from "@/features/scenes/registry";

export const metadata: Metadata = { title: `Jugar | ${GAME_TITLE}` };

export default async function PlayPage() {
  const player = await requirePlayer();

  return (
    <SubPage player={player} title="Elegí un mapa" wide>
      <MenuRows
        rows={SCENES.map(({ id, name, available }) => ({
          label: name,
          href: available ? `/escenarios/${id}` : undefined,
        }))}
      />
    </SubPage>
  );
}
