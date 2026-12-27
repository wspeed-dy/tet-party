import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BAU_CUA_CHOOSE_MS,
  BAU_CUA_POINTS_PER_HIT,
  BAU_CUA_REVEAL_MS,
  BAU_CUA_ROUND_COUNT,
  BauCuaError,
  advanceBauCua,
  bauCuaViewFor,
  createBauCuaGame,
  forfeitBauCuaPlayer,
  predictBauCua,
} from "./bau-cua-engine.ts";

const players = [{ id: "p1", name: "Mai" }, { id: "p2", name: "Lan" }];

test("creates a 2–10 player no-wager match with server-managed round deadlines", () => {
  const game = createBauCuaGame(players, { now: () => 10_000 });
  assert.equal(game.phase, "choose");
  assert.equal(game.deadline, 10_000 + BAU_CUA_CHOOSE_MS);
  assert.equal(game.players.every(({ points }) => points === 0), true);
  assert.throws(() => createBauCuaGame(players.slice(0, 1)), (error) =>
    error instanceof BauCuaError && error.code === "invalid_players");
});

test("predictions are private, changeable, and accept only valid symbols", () => {
  const game = createBauCuaGame(players, { now: () => 1000 });
  const selected = predictBauCua(game, "p1", ["bầu", "cua"], 1001);
  const changed = predictBauCua(selected, "p1", ["cá"], 1002);
  assert.deepEqual(bauCuaViewFor(changed, "p1").myPredictions, ["cá"]);
  assert.deepEqual(bauCuaViewFor(changed, "p2").myPredictions, []);
  assert.throws(() => predictBauCua(game, "p1", [], 1001), (error) =>
    error instanceof BauCuaError && error.code === "invalid_prediction");
});

test("reveals server rolls and awards positive points only for matching predictions", () => {
  let state = createBauCuaGame(players, { now: () => 1000 });
  state = predictBauCua(state, "p1", ["bầu"], 1001);
  state = predictBauCua(state, "p2", ["cua"], 1001);
  const notDue = advanceBauCua(state, state.deadline - 1, () => 0);
  assert.equal(notDue, state);
  const result = advanceBauCua(state, state.deadline, () => 0);
  assert.equal(result.phase, "reveal");
  assert.deepEqual(result.results, ["bầu", "bầu", "bầu"]);
  assert.equal(result.players[0].points, BAU_CUA_POINTS_PER_HIT * 3);
  assert.equal(result.players[1].points, 0);
  assert.equal(result.history[0].pointsByPlayer.p1, BAU_CUA_POINTS_PER_HIT * 3);
  assert.equal(bauCuaViewFor(result, "p1").results?.length, 3);
});

test("auto-starts following rounds and ends after the configured round count", () => {
  let state = createBauCuaGame(players, { now: () => 1000 });
  for (let round = 1; round <= BAU_CUA_ROUND_COUNT; round += 1) {
    state = advanceBauCua(state, state.deadline, () => 0.2);
    assert.equal(state.phase, "reveal");
    assert.equal(state.round, round);
    state = advanceBauCua(state, state.deadline + BAU_CUA_REVEAL_MS, () => 0.2);
  }
  assert.equal(state.phase, "finished");
  assert.equal(state.history.length, BAU_CUA_ROUND_COUNT);
});

test("marks a departing player inactive without stopping other players", () => {
  const game = createBauCuaGame(players, { now: () => 1000 });
  const oneLeft = forfeitBauCuaPlayer(game, "p2");
  assert.equal(oneLeft.phase, "choose");
  assert.equal(oneLeft.players[1].active, false);
  const empty = forfeitBauCuaPlayer(oneLeft, "p1");
  assert.equal(empty.phase, "finished");
});
