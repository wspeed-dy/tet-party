import assert from "node:assert/strict";
import { test } from "node:test";
import {
  WOLF_DISCUSSION_MS,
  WOLF_NIGHT_MS,
  WOLF_VOTE_MS,
  WolfError,
  addWolfMessage,
  advanceWolfPhase,
  applyWolfAction,
  createWolfGame,
  forfeitWolfPlayer,
  wolfViewFor,
} from "./wolf-engine.ts";

const players = Array.from({ length: 5 }, (_, index) => ({ id: `p${index}`, name: `Người ${index}` }));
const fixedRandom = () => 0.1;

function gameWithRoles(roles: Array<"wolf" | "seer" | "guard" | "witch" | "hunter" | "villager">) {
  const game = createWolfGame(players.slice(0, roles.length), { random: fixedRandom, now: () => 1000 });
  game.players.forEach((player, index) => { player.role = roles[index]; });
  return game;
}

test("enforces supported room sizes and creates the configured 5-player setup", () => {
  assert.throws(() => createWolfGame(players.slice(0, 4)), (error) =>
    error instanceof WolfError && error.code === "invalid_players");
  assert.throws(() => createWolfGame([...players, ...players, ...players, ...players]), (error) =>
    error instanceof WolfError && error.code === "invalid_players");
  const game = createWolfGame(players, { random: fixedRandom, now: () => 1000 });
  assert.equal(game.phase, "night");
  assert.equal(game.deadline, 1000 + WOLF_NIGHT_MS);
  assert.equal(game.players.filter(({ role }) => role === "wolf").length, 1);
  assert.equal(game.players.filter(({ role }) => role === "seer").length, 1);
});

test("wolf role/chat and other secret details are only visible to the authorized player", () => {
  const game = gameWithRoles(["wolf", "seer", "villager", "villager", "villager"]);
  const privateMessage = addWolfMessage(game, "p0", "Bầu chọn người số 2", 1001);
  const wolfView = wolfViewFor(privateMessage, "p0");
  const villagerView = wolfViewFor(privateMessage, "p2");
  assert.equal(wolfView.players[0].role, "wolf");
  assert.equal(wolfView.players[1].isWolf, null);
  assert.equal(wolfView.chat.length, 1);
  assert.equal(villagerView.players[0].role, null);
  assert.equal(villagerView.chat.length, 0);
  assert.equal(villagerView.players[2].isWolf, null);
});

test("checks seer results privately and rejects invalid role actions", () => {
  const game = gameWithRoles(["wolf", "seer", "villager", "villager", "villager"]);
  const checked = applyWolfAction(game, "p1", { type: "seer_check", targetId: "p0" }, 1001);
  assert.equal(wolfViewFor(checked, "p1").seerChecks.p1, true);
  assert.equal(wolfViewFor(checked, "p2").seerChecks.p1, undefined);
  assert.throws(() => applyWolfAction(game, "p2", { type: "wolf_kill", targetId: "p1" }, 1001), (error) =>
    error instanceof WolfError && error.code === "wrong_role");
  assert.throws(() => applyWolfAction(game, "p1", { type: "seer_check", targetId: "p1" }, 1001), (error) =>
    error instanceof WolfError && error.code === "self_target_forbidden");
});

test("guard blocks a wolf attack and vote ties eliminate nobody", () => {
  const game = gameWithRoles(["wolf", "seer", "guard", "villager", "villager"]);
  let state = applyWolfAction(game, "p0", { type: "wolf_kill", targetId: "p3" }, 1001);
  state = applyWolfAction(state, "p2", { type: "guard_protect", targetId: "p3" }, 1001);
  state = advanceWolfPhase(state, state.deadline);
  assert.equal(state.players[3].alive, true);
  assert.equal(state.phase, "discussion");
  state = advanceWolfPhase(state, state.deadline + WOLF_DISCUSSION_MS);
  assert.equal(state.phase, "vote");
  state = applyWolfAction(state, "p0", { type: "vote", targetId: "p1" }, state.deadline - 1);
  assert.deepEqual(wolfViewFor(state, "p0").votes, {});
  assert.equal(wolfViewFor(state, "p0").myVote, "p1");
  assert.equal(wolfViewFor(state, "p1").myVote, null);
  state = applyWolfAction(state, "p1", { type: "vote", targetId: "p3" }, state.deadline - 1);
  state = advanceWolfPhase(state, state.deadline + WOLF_VOTE_MS);
  assert.equal(state.players.every(({ alive }) => alive), true);
  assert.equal(state.phase, "night");
});

test("witch potions are each one-use and wolf parity ends the game", () => {
  const game = gameWithRoles(["wolf", "seer", "guard", "witch", "villager"]);
  const attack = applyWolfAction(game, "p0", { type: "wolf_kill", targetId: "p4" }, 1001);
  const saved = applyWolfAction(attack, "p3", { type: "witch_heal", targetId: "p4" }, 1001);
  assert.equal(saved.witchHealAvailable, false);
  assert.throws(() => applyWolfAction(saved, "p3", { type: "witch_heal", targetId: "p4" }, 1001), (error) =>
    error instanceof WolfError && error.code === "ability_used");
  const parity = structuredClone(game);
  parity.players[1].alive = false;
  parity.players[2].alive = false;
  const loss = forfeitWolfPlayer(parity, "p4");
  assert.equal(loss.winner, "wolves");
  assert.equal(loss.phase, "finished");
});

test("rejects night chat from villagers and accepts public daytime chat", () => {
  const game = gameWithRoles(["wolf", "seer", "guard", "witch", "villager"]);
  assert.throws(() => addWolfMessage(game, "p4", "tin bí mật", 1001), (error) =>
    error instanceof WolfError && error.code === "wrong_role");
  const day = advanceWolfPhase(game, game.deadline);
  const discussion = addWolfMessage(day, "p4", "Chúng ta cần thảo luận.", day.deadline - 1);
  assert.equal(wolfViewFor(discussion, "p4").chat.length, 1);
  assert.throws(() => applyWolfAction(discussion, "p0", { type: "wolf_kill", targetId: "p4" }, discussion.deadline - 1), (error) =>
    error instanceof WolfError && error.code === "wrong_phase");
});
