import type { GameAction } from "@shared/schemas";
import { toAnswer } from "../game/rules";
import type { Game } from "../game/store";
import { getSettings } from "../support/settings";
import { sendPush } from "./send";

/** What a notice needs of the game as it was before a move. */
export interface DrawSnapshot {
  id: string;
  phase: Game["phase"];
  round: number;
  players: string[];
  /** players who still had something to do */
  waiting: string[];
}

/** Players who still have something to do before the game moves on (picking: not ready; catch-up: cards to answer). */
function waiting(game: Game): string[] {
  if (game.phase === "picking") return game.players.filter((p) => !game.ready[p]);
  if (game.phase === "catchup")
    return game.players.filter((p) => toAnswer(game, p).some((c) => !(c.id in (game.answers[p] ?? {}))));
  return [];
}

export function snapshot(game: Game | null): DrawSnapshot | null {
  if (!game || game.phase === "done") return null;
  return { id: game.id, phase: game.phase, round: game.round, players: [...game.players], waiting: waiting(game) };
}

export interface DrawNotice {
  /** the members told; `null`: every device but the actor's (a game nobody else has joined yet) */
  to: string[] | null;
  body: string;
}

/**
 * What the others should hear of `player`'s move, from the game before (`before`) and after it (`after`), or null:
 * a new game, someone joining, someone done with their turn while another still has to play, the end of the game.
 */
export function drawNotice(
  before: DrawSnapshot | null,
  after: Game | null,
  player: string,
  action: GameAction["type"] | "start",
  name: string,
): DrawNotice | null {
  const others = (players: string[]) => players.filter((p) => p !== player);
  if (action === "abandon") {
    const to = others(before?.players ?? []);
    return before && to.length ? { to, body: `${name} a abandonné le tirage.` } : null;
  }
  if (!after) return null;
  if (action === "validate") {
    const to = others(after.players);
    return to.length ? { to, body: `${name} a validé le tirage : le planning est à jour.` } : null;
  }
  if (!before || before.id !== after.id) {
    if (action !== "start") return null;
    const what = after.mode === "quick" ? "un repas rapide pour ce soir" : "un tirage";
    return { to: null, body: `${name} a lancé ${what} : rejoignez la partie !` };
  }
  if (!before.players.includes(player) && after.players.includes(player)) {
    const to = others(after.players);
    return to.length ? { to, body: `${name} a rejoint le tirage.` } : null;
  }
  // done with their turn, the game still waiting for the others: tell those
  if (before.phase !== after.phase || before.round !== after.round) return null;
  const now = waiting(after);
  if (!before.waiting.includes(player) || now.includes(player)) return null;
  const to = others(now);
  if (!to.length) return null;
  const done = after.phase === "catchup" ? "a répondu" : "a fait ses choix";
  return { to, body: `${name} ${done} : à vous !` };
}

/** Tells the other players' devices of `player`'s move (see `drawNotice`). Never throws: a failed push is only logged. */
export function notifyDraw(before: DrawSnapshot | null, after: Game | null, player: string, action: GameAction["type"] | "start"): void {
  const name = getSettings().members.find((m) => m.id === player)?.name ?? player;
  const notice = drawNotice(before, after, player, action, name);
  if (!notice) return;
  const to = notice.to;
  void sendPush(
    { title: "Tirage", body: notice.body, url: "/#planning", tag: "draw", skipIfVisible: true },
    // a game left idle ends after 30 minutes: older news is of no use
    { ttl: 15 * 60, urgency: "high" },
    (p) => p !== null && p !== player && (to === null || to.includes(p)),
  ).catch((e) => console.error("draw push failed", e));
}
