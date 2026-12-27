export const LOTO_MIN_PLAYERS = 2;
export const LOTO_MAX_PLAYERS = 20;
export const LOTO_NUMBER_COUNT = 90;
export const LOTO_CALL_INTERVAL_MS = 3_000;

export type LotoPhase = "calling" | "finished";
export type LotoCard = Array<Array<number | null>>;
export type LotoPlayer = {
  id: string;
  name: string;
  card: LotoCard;
  active: boolean;
};
export type LotoGame = {
  version: 1;
  phase: LotoPhase;
  players: LotoPlayer[];
  calls: number[];
  deadline: number;
  winnerId: string | null;
  log: string[];
};
export type LotoErrorCode =
  | "invalid_players"
  | "not_a_player"
  | "wrong_phase"
  | "card_incomplete"
  | "invalid_random_source";

export class LotoError extends Error {
  constructor(public readonly code: LotoErrorCode) {
    super(code);
  }
}

type RandomSource = () => number;

export function createLotoGame(
  players: Array<{ id: string; name: string }>,
  now = Date.now(),
  random: RandomSource = Math.random,
): LotoGame {
  if (
    players.length < LOTO_MIN_PLAYERS
    || players.length > LOTO_MAX_PLAYERS
    || new Set(players.map(({ id }) => id)).size !== players.length
  ) throw new LotoError("invalid_players");
  return {
    version: 1,
    phase: "calling",
    players: players.map((player) => ({ ...player, card: createLotoCard(random), active: true })),
    calls: [],
    deadline: now + LOTO_CALL_INTERVAL_MS,
    winnerId: null,
    log: ["Máy lô tô sẵn sàng. Số được rút và gọi từ máy chủ."],
  };
}

export function advanceLotoGame(
  current: LotoGame,
  now: number,
  random: RandomSource,
): LotoGame {
  if (current.phase !== "calling" || now < current.deadline) return current;
  const game = structuredClone(current);
  const remaining = Array.from({ length: LOTO_NUMBER_COUNT }, (_, index) => index + 1)
    .filter((number) => !game.calls.includes(number));
  if (remaining.length === 0) {
    game.phase = "finished";
    game.deadline = 0;
    game.log.push("Đã gọi hết 90 số.");
    return game;
  }
  const number = remaining[randomIndex(random, remaining.length)];
  game.calls.push(number);
  game.log.push(`Số ${number} được gọi.`);
  game.deadline = now + LOTO_CALL_INTERVAL_MS;
  if (game.log.length > 30) game.log.shift();
  return game;
}

export function claimLotoWin(current: LotoGame, playerId: string): LotoGame {
  if (current.phase !== "calling") throw new LotoError("wrong_phase");
  const game = structuredClone(current);
  const player = game.players.find(({ id, active }) => id === playerId && active);
  if (!player) throw new LotoError("not_a_player");
  const called = new Set(game.calls);
  const complete = player.card.every((row) =>
    row.every((number) => number === null || called.has(number)));
  if (!complete) throw new LotoError("card_incomplete");
  game.phase = "finished";
  game.deadline = 0;
  game.winnerId = player.id;
  game.log.push(`${player.name} đã hoàn thành bảng số và thắng ván!`);
  return game;
}

export function forfeitLotoPlayer(current: LotoGame, playerId: string): LotoGame {
  const game = structuredClone(current);
  const player = game.players.find(({ id }) => id === playerId);
  if (!player || game.phase === "finished") return game;
  player.active = false;
  game.log.push(`${player.name} rời ván.`);
  if (!game.players.some(({ active }) => active)) {
    game.phase = "finished";
    game.deadline = 0;
    game.log.push("Không còn người chơi trong ván.");
  }
  return game;
}

export function lotoViewFor(game: LotoGame, viewerId: string) {
  const viewer = game.players.find(({ id }) => id === viewerId);
  return {
    version: game.version,
    phase: game.phase,
    players: game.players.map(({ id, name, active }) => ({ id, name, active })),
    myCard: viewer?.card ?? [],
    calls: [...game.calls],
    latestCall: game.calls.at(-1) ?? null,
    deadline: game.deadline,
    winnerId: game.winnerId,
    log: [...game.log],
  };
}

export function createLotoCard(random: RandomSource = Math.random): LotoCard {
  let columns: number[][] = [];
  for (let attempt = 0; attempt < 100; attempt += 1) {
    columns = Array.from({ length: 9 }, () => []);
    let rows = Array.from({ length: 3 }, () => [] as number[]);
    let valid = true;
    for (let row = 0; row < 3; row += 1) {
      const available = Array.from({ length: 9 }, (_, index) => index)
        .filter((column) => columns[column].length < 3);
      if (available.length < 5) {
        valid = false;
        break;
      }
      const chosen = sample(available, 5, random).sort((a, b) => a - b);
      rows[row] = chosen;
      chosen.forEach((column) => columns[column].push(row));
    }
    if (valid && columns.every((column) => column.length >= 1 && column.length <= 3)) {
      const card: LotoCard = Array.from({ length: 3 }, () => Array<number | null>(9).fill(null));
      for (let column = 0; column < 9; column += 1) {
        const [min, max] = columnRange(column);
        const numbers = sample(Array.from({ length: max - min + 1 }, (_, index) => min + index), columns[column].length, random)
          .sort((a, b) => a - b);
        columns[column].forEach((row, index) => { card[row][column] = numbers[index]; });
      }
      return card;
    }
  }
  throw new LotoError("invalid_random_source");
}

function columnRange(column: number): [number, number] {
  return column === 0 ? [1, 9] : column === 8 ? [80, 90] : [column * 10, column * 10 + 9];
}

function sample<T>(items: T[], count: number, random: RandomSource): T[] {
  const pool = [...items];
  for (let index = 0; index < count; index += 1) {
    const swap = index + randomIndex(random, pool.length - index);
    [pool[index], pool[swap]] = [pool[swap], pool[index]];
  }
  return pool.slice(0, count);
}

function randomIndex(random: RandomSource, max: number) {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new LotoError("invalid_random_source");
  return Math.floor(value * max);
}
