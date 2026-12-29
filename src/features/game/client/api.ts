import type { GameAction, GameActions } from "../types";

/** Rejected by the server, with a message for the player. */
export class RequestError extends Error {
  readonly signedOut: boolean;
  constructor(message: string, signedOut: boolean) {
    super(message);
    this.signedOut = signedOut;
  }
}

export async function act<A extends GameAction>(
  action: A,
  input: GameActions[A]["input"],
): Promise<GameActions[A]["output"]> {
  let response: Response;
  try {
    response = await fetch(`/api/game/${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  } catch {
    throw new RequestError("Sin conexión. Probá de nuevo.", false);
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new RequestError(
      body.error ?? "Algo falló. Probá de nuevo.",
      response.status === 401,
    );
  }
  return body;
}
