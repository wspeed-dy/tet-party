import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LOTO_CALL_INTERVAL_MS,
  LOTO_MAX_PLAYERS,
  LotoError,
  advanceLotoGame,
  claimLotoWin,
  createLotoCard,
  createLotoGame,
  forfeitLotoPlayer,
  lotoViewFor,
} from "./loto-engine.ts";

const players = [{ id: "p1", name: "Mai" }, { id: "p2", name: "Lan" }];
function seededRandom() {
  let state = 0x12345678;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 0x1_0000_0000;
  };
}

test("creates personal valid 3-by-9 cards with fifteen unique in-range numbers", () => {
  const game = createLotoGame(players, 1000, seededRandom());
  for (const player of game.players) {
    assert.equal(player.card.length, 3);
    assert.equal(player.card.every((row) => row.length === 9 && row.filter((number) => number !== null).length === 5), true);
    const numbers = player.card.flat().filter((number): number is number => number !== null);
    assert.equal(numbers.length, 15);
    assert.equal(new Set(numbers).size, 15);
    for (let column = 0; column < 9; column += 1) {
      const values = player.card.map((row) => row[column]).filter((number): number is number => number !== null);
      assert.equal(values.every((number) => number >= (column === 0 ? 1 : column * 10)
        && number <= (column === 0 ? 9 : column === 8 ? 90 : column * 10 + 9)), true);
      assert.equal(values.every((number, index) => index === 0 || values[index - 1] < number), true);
    }
  }
  assert.notDeepEqual(game.players[0].card, game.players[1].card);
  assert.equal(createLotoCard(seededRandom()).flat().filter((number) => number !== null).length, 15);
});

test("calls one server-selected number only when due and never repeats a call", () => {
  let state = createLotoGame(players, 1000, seededRandom());
  assert.equal(advanceLotoGame(state, state.deadline - 1, () => 0), state);
  state = advanceLotoGame(state, state.deadline, () => 0);
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0], 1);
  assert.equal(state.deadline, 1000 + LOTO_CALL_INTERVAL_MS * 2);
  state = advanceLotoGame(state, state.deadline, () => 0);
  assert.equal(state.calls[1], 2);
  assert.equal(new Set(state.calls).size, state.calls.length);
});

test("validates a full-card claim on the server and hides other players' boards", () => {
  let state = createLotoGame(players, 1000, seededRandom());
  const view = lotoViewFor(state, "p1");
  assert.equal(view.myCard.length, 3);
  assert.equal("card" in view.players[0], false);
  assert.deepEqual(lotoViewFor(state, "unknown").myCard, []);
  assert.throws(() => claimLotoWin(state, "p1"), (error) =>
    error instanceof LotoError && error.code === "card_incomplete");

  for (let index = 0; index < 90; index += 1) {
    state = advanceLotoGame(state, state.deadline, () => 0);
  }
  const won = claimLotoWin(state, "p1");
  assert.equal(won.phase, "finished");
  assert.equal(won.winnerId, "p1");
  assert.throws(() => claimLotoWin(won, "p2"), (error) =>
    error instanceof LotoError && error.code === "wrong_phase");
});

test("supports up to twenty players and finishes when everybody leaves", () => {
  const crowd = Array.from({ length: LOTO_MAX_PLAYERS }, (_, index) => ({ id: `p${index}`, name: `Player ${index}` }));
  let state = createLotoGame(crowd, 1000, seededRandom());
  assert.equal(state.players.length, LOTO_MAX_PLAYERS);
  state = forfeitLotoPlayer(state, "p0");
  assert.equal(state.phase, "calling");
  for (const player of crowd.slice(1)) state = forfeitLotoPlayer(state, player.id);
  assert.equal(state.phase, "finished");
  assert.equal(state.players.every(({ active }) => !active), true);
  assert.throws(() => createLotoGame(crowd.slice(0, 1)), (error) =>
    error instanceof LotoError && error.code === "invalid_players");
});
