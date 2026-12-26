import assert from "node:assert/strict";
import { test } from "node:test";
import {
  TYCOON_BOARD,
  TYCOON_STARTING_COINS,
  TycoonError,
  applyTycoonAction,
  createTycoonGame,
  forfeitTycoonPlayer,
} from "./tycoon-engine.ts";

const players = [
  { id: "p1", name: "Mai" },
  { id: "p2", name: "Lan" },
];

test("creates a 2–6 player game with server-owned match points", () => {
  const game = createTycoonGame(players);
  assert.equal(TYCOON_BOARD.length, 24);
  assert.equal(game.players[0].coins, TYCOON_STARTING_COINS);
  assert.equal(game.phase, "roll");
  assert.throws(() => createTycoonGame([players[0]]), (error) =>
    error instanceof TycoonError && error.code === "invalid_players");
});

test("only the current player can roll, buy a property, and end a turn", () => {
  const start = createTycoonGame(players);
  assert.throws(() => applyTycoonAction(start, "p2", { type: "roll" }, () => 0), (error) =>
    error instanceof TycoonError && error.code === "not_your_turn");

  const purchase = applyTycoonAction(start, "p1", { type: "roll" }, () => 0);
  assert.equal(purchase.lastRoll?.[0], 1);
  assert.equal(purchase.players[0].position, 2);
  assert.equal(purchase.phase, "buy");

  const bought = applyTycoonAction(purchase, "p1", { type: "buy" });
  assert.equal(bought.players[0].properties[2], 0);
  assert.equal(bought.players[0].coins, TYCOON_STARTING_COINS - 200);
  assert.equal(bought.phase, "manage");

  const next = applyTycoonAction(bought, "p1", { type: "end_turn" });
  assert.equal(next.players[next.turnIndex].id, "p2");
  assert.equal(next.phase, "roll");
});

test("collects property rent and pays the player who owns the location", () => {
  const state = createTycoonGame(players);
  state.players[0].properties[2] = 0;
  state.turnIndex = 1;
  const rented = applyTycoonAction(state, "p2", { type: "roll" }, () => 0);

  assert.equal(rented.players[1].position, 2);
  assert.equal(rented.players[1].coins, TYCOON_STARTING_COINS - 40);
  assert.equal(rented.players[0].coins, TYCOON_STARTING_COINS + 40);
  assert.equal(rented.phase, "manage");
});

test("resolves city events and ends the match when a player cannot pay", () => {
  const eventGame = createTycoonGame(players);
  eventGame.players[0].position = 1;
  const event = applyTycoonAction(eventGame, "p1", { type: "roll" }, () => 0);
  assert.equal(event.players[0].position, 3);
  assert.equal(event.players[0].coins, TYCOON_STARTING_COINS + 120);
  assert.match(event.logs.at(-1)?.text ?? "", /nhặt được lộc/u);

  const taxGame = createTycoonGame(players);
  taxGame.players[0].position = 3;
  taxGame.players[0].coins = 20;
  const bankrupt = applyTycoonAction(taxGame, "p1", { type: "roll" }, () => 0);
  assert.equal(bankrupt.players[0].status, "bankrupt");
  assert.equal(bankrupt.phase, "finished");
  assert.equal(bankrupt.winnerId, "p2");
});

test("allows even development only after buying a complete color group", () => {
  const state = createTycoonGame(players);
  state.players[0].properties = { 1: 0, 2: 0 };
  assert.throws(() => applyTycoonAction(state, "p1", { type: "build", tileId: 1 }), (error) =>
    error instanceof TycoonError && error.code === "invalid_action");

  state.phase = "manage";
  const firstBuild = applyTycoonAction(state, "p1", { type: "build", tileId: 1 });
  assert.equal(firstBuild.players[0].properties[1], 1);
  assert.throws(() => applyTycoonAction(firstBuild, "p1", { type: "build", tileId: 1 }), (error) =>
    error instanceof TycoonError && error.code === "build_order");
  const evenBuild = applyTycoonAction(firstBuild, "p1", { type: "build", tileId: 2 });
  assert.equal(evenBuild.players[0].properties[2], 1);
});

test("awards the start bonus and skips a turn after visiting detention", () => {
  const state = createTycoonGame(players);
  state.players[0].position = 23;
  const crossedStart = applyTycoonAction(state, "p1", { type: "roll" }, () => 0);
  assert.equal(crossedStart.players[0].position, 1);
  assert.equal(crossedStart.players[0].coins, TYCOON_STARTING_COINS + 200);

  const jailGame = createTycoonGame(players);
  jailGame.players[0].position = 16;
  const jailed = applyTycoonAction(jailGame, "p1", { type: "roll" }, () => 0);
  assert.equal(jailed.players[0].position, 6);
  assert.equal(jailed.players[0].jailedTurns, 1);
  const pass = applyTycoonAction(jailed, "p1", { type: "end_turn" });
  const otherTurn = applyTycoonAction(pass, "p2", { type: "roll" }, () => 0);
  const otherPass = applyTycoonAction(otherTurn, "p2", { type: "pass" });
  const backToJailed = applyTycoonAction(otherPass, "p2", { type: "end_turn" });
  const skipped = applyTycoonAction(backToJailed, "p1", { type: "roll" }, () => 0);
  assert.equal(skipped.players[0].jailedTurns, 0);
  assert.equal(skipped.players[0].position, 6);
  assert.equal(skipped.phase, "manage");
});

test("finishes a game when the last other player leaves", () => {
  const state = createTycoonGame(players);
  const ended = forfeitTycoonPlayer(state, "p2");
  assert.equal(ended.phase, "finished");
  assert.equal(ended.winnerId, "p1");
  assert.throws(() => applyTycoonAction(ended, "p1", { type: "roll" }), (error) =>
    error instanceof TycoonError && error.code === "game_not_active");
});
