import { beforeEach, expect, test } from "bun:test";
import { addDays, today } from "@shared/dates";
import type { GameAction } from "@shared/schemas";
import { createMeal } from "@server/services/catalog/meals";
import { act, startGame } from "@server/services/game/rules";
import { currentGame, setGame } from "@server/services/game/store";
import { drawNotice, snapshot } from "@server/services/push/draw";

// DB_PATH=:memory:: one fresh database for this file.
for (let i = 1; i <= 12; i++) createMeal({ name: `Plat ${i}`, kind: "plat", status: "regular", notes: null });
let offset = 600;
beforeEach(() => setGame(null));

/** Plays `action` as `player` and returns what the others would be told. */
function move(player: string, action: GameAction) {
  const before = snapshot(currentGame());
  return drawNotice(before, act(player, action), player, action.type, player.toUpperCase());
}

function begin(player = "a") {
  const before = snapshot(currentGame());
  const game = startGame({ player, mode: "plan", options: { from: addDays(today(), (offset += 10)), days: 2, moments: ["soir"] } });
  return { game, notice: drawNotice(before, game, player, "start", player.toUpperCase()) };
}

test("a new game is told to every other device, a join to the starter", () => {
  const { notice } = begin();
  expect(notice).toEqual({ to: null, body: "A a lancé un tirage : rejoignez la partie !" });
  expect(move("b", { type: "join" })).toEqual({ to: ["a"], body: "B a rejoint le tirage." });
  // starting again while it runs is joining (here: already in it, nothing to tell)
  const before = snapshot(currentGame());
  const again = startGame({ player: "a", mode: "plan" });
  expect(drawNotice(before, again, "a", "start", "A")).toBeNull();
});

test("a player done with their turn tells the one still playing, not the reverse once the round moves on", () => {
  const { game } = begin();
  move("b", { type: "join" });
  const [c1, c2] = game.hand.map((c) => c.id) as [string, string];
  expect(move("a", { type: "pick", card: c1 })).toBeNull();
  expect(move("a", { type: "ready", ready: true })).toEqual({ to: ["b"], body: "A a fait ses choix : à vous !" });
  move("b", { type: "pick", card: c2 });
  // both ready: the game moves to catch-up, both are in it already
  expect(move("b", { type: "ready", ready: true })).toBeNull();
  expect(game.phase).toBe("catchup");
  expect(move("a", { type: "answer", card: c2, yes: false })).toEqual({ to: ["b"], body: "A a répondu : à vous !" });
});

test("validating or abandoning is told to the other player only; a solo game tells nobody", () => {
  const { game } = begin();
  move("a", { type: "pick", card: game.hand[0]!.id });
  move("a", { type: "pick", card: game.hand[1]!.id });
  expect(move("a", { type: "ready", ready: true })).toBeNull();
  expect(game.phase).toBe("placing");
  expect(move("a", { type: "abandon" })).toBeNull();

  begin();
  move("b", { type: "join" });
  expect(move("b", { type: "abandon" })).toEqual({ to: ["a"], body: "B a abandonné le tirage." });
});
