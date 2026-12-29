import { NextResponse } from "next/server";
import { GameError, handlers } from "@/features/game/service";
import type { GameAction } from "@/features/game/types";
import { getPlayer } from "@/features/players/session";

/** The only way to change a player's progress. */
export async function POST(
  request: Request,
  { params }: RouteContext<"/api/game/[action]">,
) {
  const { action } = await params;
  if (!Object.hasOwn(handlers, action)) {
    return NextResponse.json({ error: "Acción desconocida." }, { status: 404 });
  }
  const player = await getPlayer();
  if (!player) {
    return NextResponse.json({ error: "Tu sesión terminó." }, { status: 401 });
  }

  const input: unknown = await request.json().catch(() => null);
  if (typeof input !== "object" || input === null) {
    return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
  }
  try {
    return NextResponse.json(await handlers[action as GameAction](player, input));
  } catch (error) {
    if (error instanceof GameError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error(`Game action ${action} failed`, error);
    return NextResponse.json(
      { error: "No se pudo guardar. Probá de nuevo." },
      { status: 500 },
    );
  }
}
