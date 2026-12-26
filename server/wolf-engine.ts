import { randomInt, randomUUID } from "node:crypto";

export const WOLF_MIN_PLAYERS = 5;
export const WOLF_MAX_PLAYERS = 16;
export const WOLF_NIGHT_MS = 30_000;
export const WOLF_DISCUSSION_MS = 120_000;
export const WOLF_VOTE_MS = 30_000;

export type WolfRole = "villager" | "seer" | "guard" | "witch" | "hunter" | "wolf";
export type WolfPhase = "night" | "discussion" | "vote" | "finished";

export type WolfPlayer = {
  id: string;
  name: string;
  role: WolfRole;
  alive: boolean;
};

export type WolfChatMessage = {
  id: string;
  playerId: string;
  playerName: string;
  channel: "public" | "wolves";
  text: string;
  sentAt: number;
};

export type WolfGame = {
  version: 1;
  players: WolfPlayer[];
  phase: WolfPhase;
  day: number;
  deadline: number;
  nightActions: Partial<Record<WolfRole | "vote" | "witch_heal" | "witch_poison", string | null>>;
  votes: Record<string, string | null>;
  seerChecks: Record<string, boolean>;
  witchHealAvailable: boolean;
  witchPoisonAvailable: boolean;
  lastGuardTarget: string | null;
  winner: "village" | "wolves" | null;
  log: string[];
  chat: WolfChatMessage[];
};

export type WolfAction =
  | { type: "wolf_kill" | "seer_check" | "guard_protect" | "witch_heal" | "witch_poison" | "vote"; targetId: string | null };

export type WolfErrorCode =
  | "invalid_players"
  | "game_not_active"
  | "player_dead"
  | "wrong_phase"
  | "wrong_role"
  | "invalid_target"
  | "ability_used"
  | "self_target_forbidden"
  | "invalid_random_source";

export class WolfError extends Error {
  constructor(public readonly code: WolfErrorCode) {
    super(code);
  }
}

const fixedRoles: Partial<Record<number, WolfRole[]>> = {
  5: ["wolf", "seer", "villager", "villager", "villager"],
  6: ["wolf", "seer", "guard", "villager", "villager", "villager"],
  7: ["wolf", "wolf", "seer", "guard", "villager", "villager", "villager"],
  8: ["wolf", "wolf", "seer", "guard", "witch", "villager", "villager", "villager"],
  9: ["wolf", "wolf", "seer", "guard", "witch", "villager", "villager", "villager", "villager"],
  10: ["wolf", "wolf", "wolf", "seer", "guard", "witch", "villager", "villager", "villager", "villager"],
  11: ["wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter", "villager", "villager", "villager", "villager"],
  12: ["wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter", "villager", "villager", "villager", "villager", "villager"],
  13: ["wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter", "villager", "villager", "villager", "villager", "villager", "villager"],
  14: ["wolf", "wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter", "villager", "villager", "villager", "villager", "villager", "villager"],
  15: ["wolf", "wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter", "villager", "villager", "villager", "villager", "villager", "villager", "villager"],
  16: ["wolf", "wolf", "wolf", "wolf", "seer", "guard", "witch", "hunter", "villager", "villager", "villager", "villager", "villager", "villager", "villager", "villager"],
};

type WolfOptions = {
  now?: () => number;
  random?: () => number;
};

export function createWolfGame(
  players: Array<{ id: string; name: string }>,
  options: WolfOptions = {},
): WolfGame {
  const now = options.now ?? Date.now;
  const random = options.random ?? (() => randomInt(1_000_000) / 1_000_000);
  if (
    players.length < WOLF_MIN_PLAYERS
    || players.length > WOLF_MAX_PLAYERS
    || new Set(players.map(({ id }) => id)).size !== players.length
  ) throw new WolfError("invalid_players");

  const roles = [...(fixedRoles[players.length] ?? [])];
  for (let index = roles.length - 1; index > 0; index -= 1) {
    const swap = randomIndex(random, index + 1);
    [roles[index], roles[swap]] = [roles[swap], roles[index]];
  }
  const time = now();
  return {
    version: 1,
    players: players.map((player, index) => ({ ...player, role: roles[index], alive: true })),
    phase: "night",
    day: 1,
    deadline: time + WOLF_NIGHT_MS,
    nightActions: {},
    votes: {},
    seerChecks: {},
    witchHealAvailable: true,
    witchPoisonAvailable: true,
    lastGuardTarget: null,
    winner: null,
    log: ["Đêm xuống. Mỗi vai trò thực hiện hành động bí mật."],
    chat: [],
  };
}

export function applyWolfAction(
  current: WolfGame,
  actorId: string,
  action: WolfAction,
  now = Date.now(),
): WolfGame {
  const game = structuredClone(current);
  const actor = game.players.find(({ id }) => id === actorId);
  if (game.phase === "finished" || now >= game.deadline) throw new WolfError("game_not_active");
  if (!actor?.alive) throw new WolfError("player_dead");
  const target = action.targetId === null ? null : game.players.find(({ id, alive }) => id === action.targetId && alive);
  if (action.targetId !== null && !target) throw new WolfError("invalid_target");
  if (target?.id === actorId && action.type !== "witch_heal") throw new WolfError("self_target_forbidden");

  if (action.type === "vote") {
    if (game.phase !== "vote") throw new WolfError("wrong_phase");
    game.votes[actorId] = target?.id ?? null;
    return game;
  }
  if (game.phase !== "night") throw new WolfError("wrong_phase");

  switch (action.type) {
    case "wolf_kill":
      if (actor.role !== "wolf") throw new WolfError("wrong_role");
      if (target?.role === "wolf") throw new WolfError("invalid_target");
      game.nightActions.wolf = target?.id ?? null;
      return game;
    case "seer_check":
      if (actor.role !== "seer") throw new WolfError("wrong_role");
      if (!target) throw new WolfError("invalid_target");
      game.seerChecks[actorId] = target.role === "wolf";
      game.nightActions.seer = target.id;
      return game;
    case "guard_protect":
      if (actor.role !== "guard") throw new WolfError("wrong_role");
      if (!target || target.id === game.lastGuardTarget) throw new WolfError("invalid_target");
      game.lastGuardTarget = target.id;
      game.nightActions.guard = target.id;
      return game;
    case "witch_heal":
      if (actor.role !== "witch") throw new WolfError("wrong_role");
      if (!game.witchHealAvailable) throw new WolfError("ability_used");
      if (!target || target.id !== game.nightActions.wolf) throw new WolfError("invalid_target");
      game.witchHealAvailable = false;
      game.nightActions.witch_heal = target.id;
      return game;
    case "witch_poison":
      if (actor.role !== "witch") throw new WolfError("wrong_role");
      if (!game.witchPoisonAvailable) throw new WolfError("ability_used");
      if (!target) throw new WolfError("invalid_target");
      game.witchPoisonAvailable = false;
      game.nightActions.witch_poison = target.id;
      return game;
  }
}

export function addWolfMessage(
  current: WolfGame,
  actorId: string,
  rawText: string,
  now = Date.now(),
  createId: () => string = () => randomUUID(),
): WolfGame {
  const game = structuredClone(current);
  const actor = game.players.find(({ id }) => id === actorId && aliveInGame(game, id));
  const text = rawText.trim();
  if (!actor || !text || text.length > 280 || game.phase === "finished" || now >= game.deadline) {
    throw new WolfError("game_not_active");
  }
  const channel = game.phase === "night" ? "wolves" : "public";
  if (channel === "wolves" && actor.role !== "wolf") throw new WolfError("wrong_role");
  game.chat.push({
    id: createId(),
    playerId: actor.id,
    playerName: actor.name,
    channel,
    text,
    sentAt: now,
  });
  if (game.chat.length > 200) game.chat.shift();
  return game;
}

export function advanceWolfPhase(current: WolfGame, now = Date.now()): WolfGame {
  if (current.phase === "finished" || now < current.deadline) return current;
  const game = structuredClone(current);
  if (game.phase === "night") {
    resolveNight(game);
    if (!isFinished(game)) {
      game.phase = "discussion";
      game.deadline = now + WOLF_DISCUSSION_MS;
      game.log.push(`Bình minh ngày ${game.day}. Dân làng thảo luận.`);
    }
  } else if (game.phase === "discussion") {
    game.phase = "vote";
    game.votes = {};
    game.deadline = now + WOLF_VOTE_MS;
    game.log.push("Bắt đầu bỏ phiếu.");
  } else if (game.phase === "vote") {
    resolveVote(game);
    if (!isFinished(game)) {
      game.day += 1;
      game.phase = "night";
      game.nightActions = {};
      game.deadline = now + WOLF_NIGHT_MS;
      game.log.push(`Đêm ngày ${game.day} bắt đầu.`);
    }
  }
  if (game.log.length > 40) game.log.splice(0, game.log.length - 40);
  return game;
}

export function forfeitWolfPlayer(current: WolfGame, playerId: string): WolfGame {
  const game = structuredClone(current);
  if (game.phase === "finished" || !aliveInGame(game, playerId)) return game;
  const player = game.players.find(({ id }) => id === playerId);
  if (!player) return game;
  player.alive = false;
  game.log.push(`${player.name} rời ván. Vai trò: ${roleName(player.role)}.`);
  game.winner = winningFaction(game);
  if (game.winner) finish(game);
  return game;
}

export function wolfViewFor(game: WolfGame, viewerId: string) {
  const viewer = game.players.find(({ id }) => id === viewerId);
  const canSeeWolfChat = viewer?.role === "wolf" && viewer.alive;
  const isNight = game.phase === "night";
  return {
    version: game.version,
    phase: game.phase,
    day: game.day,
    deadline: game.deadline,
    players: game.players.map((player) => ({
      id: player.id,
      name: player.name,
      alive: player.alive,
      role: !player.alive || player.id === viewerId ? player.role : null,
      isWolf: canSeeWolfChat && player.role === "wolf" ? true : null,
    })),
    myRole: viewer?.role ?? null,
    myAbilities: viewer?.role === "witch"
      ? { heal: game.witchHealAvailable, poison: game.witchPoisonAvailable }
      : {},
    witchVictimId: viewer?.role === "witch" && isNight ? game.nightActions.wolf ?? null : null,
    seerChecks: viewer?.role === "seer" ? { ...game.seerChecks } : {},
    myVote: viewer ? game.votes[viewerId] ?? null : null,
    votes: game.phase === "finished" ? { ...game.votes } : {},
    wolfTargets: canSeeWolfChat && isNight ? { targetId: game.nightActions.wolf ?? null } : null,
    winner: game.winner,
    log: [...game.log],
    chat: game.chat.filter(({ channel }) => channel === "public" || canSeeWolfChat),
  };
}

function resolveNight(game: WolfGame) {
  const attackedId = game.nightActions.wolf;
  const protectedId = game.nightActions.guard;
  const healedId = game.nightActions.witch_heal;
  const poisonedId = game.nightActions.witch_poison;
  if (attackedId && attackedId !== protectedId && attackedId !== healedId) eliminate(game, attackedId, "Sói đã tấn công trong đêm.");
  if (poisonedId) eliminate(game, poisonedId, "Phù thủy đã dùng bình độc.");
  game.nightActions = {};
  game.winner = winningFaction(game);
  if (game.winner) finish(game);
}

function resolveVote(game: WolfGame) {
  const counts = new Map<string, number>();
  for (const [voterId, targetId] of Object.entries(game.votes)) {
    if (!aliveInGame(game, voterId) || !targetId || !aliveInGame(game, targetId)) continue;
    counts.set(targetId, (counts.get(targetId) ?? 0) + 1);
  }
  const maxVotes = Math.max(0, ...counts.values());
  const leaders = [...counts.entries()].filter(([, votes]) => votes === maxVotes);
  if (leaders.length === 1 && maxVotes > 0) {
    const target = game.players.find(({ id }) => id === leaders[0][0]);
    if (target) eliminate(game, target.id, `${target.name} bị dân làng treo cổ (${maxVotes} phiếu).`);
  } else {
    game.log.push("Phiếu hòa hoặc không có phiếu. Không ai bị treo cổ.");
  }
  game.winner = winningFaction(game);
  if (game.winner) finish(game);
}

function eliminate(game: WolfGame, playerId: string, reason: string) {
  const player = game.players.find(({ id }) => id === playerId);
  if (!player?.alive) return;
  player.alive = false;
  game.log.push(`${reason} ${player.name} là ${roleName(player.role)}.`);
}

function winningFaction(game: WolfGame): WolfGame["winner"] {
  const alive = game.players.filter(({ alive: isAlive }) => isAlive);
  const wolves = alive.filter(({ role }) => role === "wolf").length;
  const villagers = alive.length - wolves;
  if (wolves === 0) return "village";
  if (wolves >= villagers) return "wolves";
  return null;
}

function finish(game: WolfGame) {
  game.phase = "finished";
  game.deadline = 0;
  game.log.push(game.winner === "village" ? "Phe Dân thắng ván này." : "Phe Sói thắng ván này.");
}

function isFinished(game: WolfGame) {
  return game.phase === "finished";
}

function aliveInGame(game: WolfGame, playerId: string) {
  return game.players.some(({ id, alive }) => id === playerId && alive);
}

function roleName(role: WolfRole) {
  return {
    villager: "Dân làng",
    seer: "Tiên tri",
    guard: "Bảo vệ",
    witch: "Phù thủy",
    hunter: "Thợ săn",
    wolf: "Sói",
  }[role];
}

function randomIndex(random: () => number, max: number) {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new WolfError("invalid_random_source");
  return Math.floor(value * max);
}
