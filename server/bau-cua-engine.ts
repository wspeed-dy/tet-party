export const BAU_CUA_MIN_PLAYERS = 2;
export const BAU_CUA_MAX_PLAYERS = 10;
export const BAU_CUA_ROUND_COUNT = 6;
export const BAU_CUA_CHOOSE_MS = 22_000;
export const BAU_CUA_REVEAL_MS = 5_000;
export const BAU_CUA_POINTS_PER_HIT = 100;

export const BAU_CUA_SYMBOLS = ["bầu", "cua", "tôm", "cá", "gà", "nai"] as const;
export type BauCuaSymbol = typeof BAU_CUA_SYMBOLS[number];
export type BauCuaPhase = "choose" | "reveal" | "finished";

export type BauCuaPlayer = {
  id: string;
  name: string;
  points: number;
  predictions: BauCuaSymbol[];
  active: boolean;
};

export type BauCuaRound = {
  round: number;
  results: [BauCuaSymbol, BauCuaSymbol, BauCuaSymbol];
  pointsByPlayer: Record<string, number>;
};

export type BauCuaState = {
  version: 1;
  phase: BauCuaPhase;
  round: number;
  deadline: number;
  players: BauCuaPlayer[];
  results: [BauCuaSymbol, BauCuaSymbol, BauCuaSymbol] | null;
  history: BauCuaRound[];
  log: string[];
};

export type BauCuaErrorCode =
  | "invalid_players"
  | "invalid_prediction"
  | "game_not_active"
  | "player_inactive"
  | "wrong_phase"
  | "invalid_random_source";

export class BauCuaError extends Error {
  constructor(public readonly code: BauCuaErrorCode) {
    super(code);
  }
}

type Options = { now?: () => number };
type RandomSource = () => number;

export function createBauCuaGame(
  players: Array<{ id: string; name: string }>,
  options: Options = {},
): BauCuaState {
  if (
    players.length < BAU_CUA_MIN_PLAYERS
    || players.length > BAU_CUA_MAX_PLAYERS
    || new Set(players.map(({ id }) => id)).size !== players.length
  ) throw new BauCuaError("invalid_players");
  return {
    version: 1,
    phase: "choose",
    round: 1,
    deadline: (options.now ?? Date.now)() + BAU_CUA_CHOOSE_MS,
    players: players.map((player) => ({ ...player, points: 0, predictions: [], active: true })),
    results: null,
    history: [],
    log: ["Ván Bầu Cua bắt đầu. Hãy chọn linh vật dự đoán, không cần đặt cược."],
  };
}

export function predictBauCua(
  current: BauCuaState,
  playerId: string,
  symbols: BauCuaSymbol[],
  now = Date.now(),
): BauCuaState {
  if (current.phase !== "choose" || now >= current.deadline) throw new BauCuaError("wrong_phase");
  const state = structuredClone(current);
  const player = state.players.find(({ id, active }) => id === playerId && active);
  if (!player) throw new BauCuaError("player_inactive");
  if (
    !Array.isArray(symbols)
    || symbols.length < 1
    || symbols.length > BAU_CUA_SYMBOLS.length
    || symbols.some((symbol) => !BAU_CUA_SYMBOLS.includes(symbol))
  ) throw new BauCuaError("invalid_prediction");
  player.predictions = [...new Set(symbols)];
  return state;
}

export function advanceBauCua(
  current: BauCuaState,
  now = Date.now(),
  random: RandomSource = Math.random,
): BauCuaState {
  if (current.phase === "finished" || now < current.deadline) return current;
  const state = structuredClone(current);
  if (state.phase === "choose") {
    const results = [rollSymbol(random), rollSymbol(random), rollSymbol(random)] as const;
    const pointsByPlayer: Record<string, number> = {};
    for (const player of state.players) {
      if (!player.active) continue;
      const hits = results.filter((symbol) => player.predictions.includes(symbol)).length;
      const score = hits * BAU_CUA_POINTS_PER_HIT;
      pointsByPlayer[player.id] = score;
      player.points += score;
    }
    state.results = [results[0], results[1], results[2]];
    state.history.push({ round: state.round, results: state.results, pointsByPlayer });
    state.phase = "reveal";
    state.deadline = now + BAU_CUA_REVEAL_MS;
    const count = Object.values(pointsByPlayer).reduce((sum, score) => sum + score, 0);
    state.log.push(`Vòng ${state.round}: ${results.join(" · ")}. Cộng tổng ${count} điểm Đồng ảo.`);
  } else {
    if (state.round >= BAU_CUA_ROUND_COUNT) {
      state.phase = "finished";
      state.deadline = 0;
      state.log.push("Ván kết thúc. Người dự đoán chính xác nhiều nhất thắng.");
    } else {
      state.round += 1;
      state.phase = "choose";
      state.results = null;
      state.deadline = now + BAU_CUA_CHOOSE_MS;
      for (const player of state.players) player.predictions = [];
      state.log.push(`Vòng ${state.round}: chọn linh vật dự đoán.`);
    }
  }
  if (state.log.length > 30) state.log.splice(0, state.log.length - 30);
  return state;
}

export function forfeitBauCuaPlayer(current: BauCuaState, playerId: string): BauCuaState {
  const state = structuredClone(current);
  const player = state.players.find(({ id }) => id === playerId);
  if (player) {
    player.active = false;
    player.predictions = [];
    state.log.push(`${player.name} rời phòng.`);
  }
  if (!state.players.some(({ active }) => active)) {
    state.phase = "finished";
    state.deadline = 0;
  }
  return state;
}

export function bauCuaViewFor(state: BauCuaState, viewerId: string) {
  const viewer = state.players.find(({ id }) => id === viewerId);
  return {
    version: state.version,
    phase: state.phase,
    round: state.round,
    deadline: state.deadline,
    players: state.players.map(({ id, name, points, active }) => ({ id, name, points, active })),
    myPredictions: viewer?.predictions ?? [],
    results: state.phase === "choose" ? null : state.results,
    history: [...state.history],
    log: [...state.log],
  };
}

function rollSymbol(random: RandomSource): BauCuaSymbol {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new BauCuaError("invalid_random_source");
  return BAU_CUA_SYMBOLS[Math.floor(value * BAU_CUA_SYMBOLS.length)];
}
