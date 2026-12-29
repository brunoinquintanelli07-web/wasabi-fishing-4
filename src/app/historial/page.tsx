import type { Metadata } from "next";
import Link from "next/link";
import { SubPage } from "@/components/SubPage";
import { GAME_TITLE } from "@/config";
import { requirePlayer } from "@/features/players/session";
import { CatchList } from "@/features/scoreboard/CatchList";
import { getCatches } from "@/features/scoreboard/queries";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: `Historial de capturas | ${GAME_TITLE}`,
};

const PAGE_SIZE = 30;

export default async function HistoryPage({
  searchParams,
}: PageProps<"/historial">) {
  const player = await requirePlayer();
  const { antes } = await searchParams;
  const before = Number(antes);
  // One extra row tells whether there is another page.
  const rows = await getCatches(
    PAGE_SIZE + 1,
    Number.isSafeInteger(before) && before > 0 ? before : undefined,
  );
  const catches = rows.slice(0, PAGE_SIZE);

  return (
    <SubPage player={player} title="Historial de capturas">
      <CatchList catches={catches} />
      {rows.length > PAGE_SIZE && (
        <Link
          href={`/historial?antes=${catches[PAGE_SIZE - 1].id}`}
          className={styles.older}
        >
          Ver capturas anteriores
        </Link>
      )}
    </SubPage>
  );
}
