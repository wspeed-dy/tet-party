import { randomBytes, randomInt, randomUUID } from "node:crypto";
import {
  BAU_CUA_MAX_PLAYERS,
  BAU_CUA_MIN_PLAYERS,
  BauCuaError,
  advanceBauCua,
  createBauCuaGame,
  forfeitBauCuaPlayer,
  predictBauCua,
  type BauCuaErrorCode,
  type BauCuaState,
  type BauCuaSymbol,
} from "./bau-cua-engine.ts";
import {
  TYCOON_MAX_PLAYERS,
  TYCOON_MIN_PLAYERS,
  TycoonError,
  applyTycoonAction,
  createTycoonGame,
  forfeitTycoonPlayer,
  type TycoonAction,
  type TycoonErrorCode,
  type TycoonState,
} from "./tycoon-engine.ts";
import {
  WOLF_MIN_PLAYERS,
  WOLF_MAX_PLAYERS,
  WolfError,
  addWolfMessage,
  applyWolfAction,
  advanceWolfPhase,
  createWolfGame,
  forfeitWolfPlayer,
  type WolfAction,
  type WolfErrorCode,
  type WolfGame,
} from "./wolf-engine.ts";
import {
  LOTO_MAX_PLAYERS,
  LOTO_MIN_PLAYERS,
  LotoError,
  advanceLotoGame,
  claimLotoWin,
  createLotoGame,
  forfeitLotoPlayer,
  type LotoErrorCode,
  type LotoGame,
} from "./loto-engine.ts";

export const MAX_CHAT_LENGTH = 280;
export const MAX_ROOM_MESSAGES = 200;
export const MAX_ROOM_PLAYERS = 20;
export const ROOM_CODE_LENGTH = 6;
const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export type RoomPlayer = {
  id: string;
  name: string;
  joinedAt: number;
};

export type ChatMessage = {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  sentAt: number;
};

export type Room = {
  code: string;
  hostId: string;
  status: "waiting" | "playing" | "finished";
  createdAt: number;
  players: RoomPlayer[];
  messages: ChatMessage[];
  game: TycoonState | null;
  wolfGame: WolfGame | null;
  bauCuaGame: BauCuaState | null;
  lotoGame: LotoGame | null;
};

export type RoomErrorCode =
  | "invalid_name"
  | "invalid_code"
  | "room_not_found"
  | "room_full"
  | "duplicate_player"
  | "invalid_message"
  | "rate_limited"
  | "already_in_room"
  | "room_in_progress"
  | "not_host"
  | "not_enough_players"
  | "wrong_game"
  | BauCuaErrorCode
  | LotoErrorCode
  | WolfErrorCode
  | TycoonErrorCode;

export class RoomError extends Error {
  constructor(public readonly code: RoomErrorCode) {
    super(code);
  }
}

export type RoomEngineOptions = {
  now?: () => number;
  createId?: () => string;
  createCode?: () => string;
  maxPlayers?: number;
};

export class RoomEngine {
  readonly #rooms = new Map<string, Room>();
  readonly #now: () => number;
  readonly #createId: () => string;
  readonly #createCode: () => string;
  readonly #maxPlayers: number;
  readonly #messageTimes = new Map<string, number[]>();
  readonly #wolfMessageTimes = new Map<string, number[]>();

  constructor(options: RoomEngineOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#createId = options.createId ?? randomUUID;
    this.#createCode = options.createCode ?? createRoomCode;
    this.#maxPlayers = options.maxPlayers ?? MAX_ROOM_PLAYERS;
  }

  createRoom(name: string): { room: Room; player: RoomPlayer } {
    const player = this.#newPlayer(name);
    const room: Room = {
      code: this.#uniqueCode(),
      hostId: player.id,
      status: "waiting",
      createdAt: this.#now(),
      players: [player],
      messages: [],
      game: null,
      wolfGame: null,
      bauCuaGame: null,
      lotoGame: null,
    };
    this.#rooms.set(room.code, room);
    return { room, player };
  }

  joinRoom(code: string, name: string): { room: Room; player: RoomPlayer } {
    const room = this.#getRoom(code);
    if (room.status !== "waiting") throw new RoomError("room_in_progress");
    if (room.players.length >= this.#maxPlayers) throw new RoomError("room_full");
    const player = this.#newPlayer(name);
    if (room.players.some(({ name: existing }) => existing.toLocaleLowerCase() === player.name.toLocaleLowerCase())) {
      throw new RoomError("duplicate_player");
    }
    room.players.push(player);
    return { room, player };
  }

  startTycoonGame(code: string, actorId: string): Room {
    const room = this.#getRoom(code);
    if (room.hostId !== actorId) throw new RoomError("not_host");
    if (room.status !== "waiting") throw new RoomError("room_in_progress");
    if (room.players.length < TYCOON_MIN_PLAYERS) throw new RoomError("not_enough_players");
    if (room.players.length > TYCOON_MAX_PLAYERS) throw new RoomError("room_full");
    room.game = createTycoonGame(room.players);
    room.status = "playing";
    return room;
  }

  applyGameAction(code: string, actorId: string, action: TycoonAction): Room {
    const room = this.#getRoom(code);
    if (room.status !== "playing" || !room.game) throw new RoomError("room_in_progress");
    try {
      room.game = applyTycoonAction(room.game, actorId, action);
    } catch (error) {
      if (error instanceof TycoonError) {
        throw new RoomError(error.code);
      }
      throw error;
    }
    if (room.game.phase === "finished") room.status = "finished";
    return room;
  }

  startWolfGame(code: string, actorId: string): Room {
    const room = this.#getRoom(code);
    if (room.hostId !== actorId) throw new RoomError("not_host");
    if (room.status !== "waiting") throw new RoomError("room_in_progress");
    if (room.players.length < WOLF_MIN_PLAYERS) throw new RoomError("not_enough_players");
    if (room.players.length > WOLF_MAX_PLAYERS) throw new RoomError("room_full");
    room.wolfGame = createWolfGame(room.players);
    room.game = null;
    room.status = "playing";
    return room;
  }

  applyWolfAction(code: string, actorId: string, action: WolfAction, now = this.#now()): Room {
    const room = this.#getRoom(code);
    if (room.status !== "playing" || !room.wolfGame) throw new RoomError("wrong_game");
    try {
      room.wolfGame = applyWolfAction(room.wolfGame, actorId, action, now);
    } catch (error) {
      if (error instanceof WolfError) throw new RoomError(error.code);
      throw error;
    }
    return room;
  }

  addWolfMessage(code: string, actorId: string, text: string, now = this.#now()): Room {
    const room = this.#getRoom(code);
    if (!room.wolfGame) throw new RoomError("wrong_game");
    const messageKey = `${room.code}:${actorId}`;
    const recent = (this.#wolfMessageTimes.get(messageKey) ?? []).filter((sentAt) => now - sentAt < 5000);
    if (recent.length >= 8) throw new RoomError("rate_limited");
    try {
      room.wolfGame = addWolfMessage(room.wolfGame, actorId, text, now, () => this.#createId());
      recent.push(now);
      this.#wolfMessageTimes.set(messageKey, recent);
    } catch (error) {
      if (error instanceof WolfError) throw new RoomError(error.code);
      throw error;
    }
    return room;
  }

  advanceWolfGame(code: string, now = this.#now()): Room | undefined {
    const room = this.#rooms.get(this.#normalizeCode(code));
    if (!room?.wolfGame) return room;
    room.wolfGame = advanceWolfPhase(room.wolfGame, now);
    if (room.wolfGame.phase === "finished") room.status = "finished";
    return room;
  }

  startBauCuaGame(code: string, actorId: string): Room {
    const room = this.#getRoom(code);
    if (room.hostId !== actorId) throw new RoomError("not_host");
    if (room.status !== "waiting") throw new RoomError("room_in_progress");
    if (room.players.length < BAU_CUA_MIN_PLAYERS) throw new RoomError("not_enough_players");
    if (room.players.length > BAU_CUA_MAX_PLAYERS) throw new RoomError("room_full");
    room.bauCuaGame = createBauCuaGame(room.players, { now: this.#now });
    room.status = "playing";
    return room;
  }

  predictBauCua(code: string, actorId: string, symbols: BauCuaSymbol[], now = this.#now()): Room {
    const room = this.#getRoom(code);
    if (!room.bauCuaGame) throw new RoomError("wrong_game");
    try {
      room.bauCuaGame = predictBauCua(room.bauCuaGame, actorId, symbols, now);
    } catch (error) {
      if (error instanceof BauCuaError) throw new RoomError(error.code);
      throw error;
    }
    return room;
  }

  advanceBauCuaGame(code: string, now = this.#now()): Room | undefined {
    const room = this.#rooms.get(this.#normalizeCode(code));
    if (!room?.bauCuaGame) return room;
    room.bauCuaGame = advanceBauCua(room.bauCuaGame, now, () => randomInt(1_000_000) / 1_000_000);
    if (room.bauCuaGame.phase === "finished") room.status = "finished";
    return room;
  }

  startLotoGame(code: string, actorId: string): Room {
    const room = this.#getRoom(code);
    if (room.hostId !== actorId) throw new RoomError("not_host");
    if (room.status !== "waiting") throw new RoomError("room_in_progress");
    if (room.players.length < LOTO_MIN_PLAYERS) throw new RoomError("not_enough_players");
    if (room.players.length > LOTO_MAX_PLAYERS) throw new RoomError("room_full");
    room.lotoGame = createLotoGame(
      room.players,
      this.#now(),
      () => randomInt(1_000_000) / 1_000_000,
    );
    room.status = "playing";
    return room;
  }

  claimLotoWin(code: string, actorId: string): Room {
    const room = this.#getRoom(code);
    if (!room.lotoGame) throw new RoomError("wrong_game");
    try {
      room.lotoGame = claimLotoWin(room.lotoGame, actorId);
      room.status = "finished";
    } catch (error) {
      if (error instanceof LotoError) throw new RoomError(error.code);
      throw error;
    }
    return room;
  }

  advanceLotoGame(code: string, now = this.#now()): Room | undefined {
    const room = this.#rooms.get(this.#normalizeCode(code));
    if (!room?.lotoGame) return room;
    room.lotoGame = advanceLotoGame(
      room.lotoGame,
      now,
      () => randomInt(1_000_000) / 1_000_000,
    );
    if (room.lotoGame.phase === "finished") room.status = "finished";
    return room;
  }

  addMessage(code: string, playerId: string, rawText: string): ChatMessage {
    const room = this.#getRoom(code);
    const player = room.players.find((entry) => entry.id === playerId);
    const text = rawText.trim();
    if (!player || !text || text.length > MAX_CHAT_LENGTH) throw new RoomError("invalid_message");

    const now = this.#now();
    const messageKey = `${room.code}:${playerId}`;
    const recent = (this.#messageTimes.get(messageKey) ?? []).filter((sentAt) => now - sentAt < 5000);
    if (recent.length >= 8) throw new RoomError("rate_limited");
    recent.push(now);
    this.#messageTimes.set(messageKey, recent);

    const message: ChatMessage = {
      id: this.#createId(),
      playerId,
      playerName: player.name,
      text,
      sentAt: now,
    };
    room.messages.push(message);
    if (room.messages.length > MAX_ROOM_MESSAGES) room.messages.shift();
    return message;
  }

  removePlayer(code: string, playerId: string): Room | undefined {
    const room = this.#rooms.get(this.#normalizeCode(code));
    if (!room) return undefined;
    if (room.status === "playing" && room.game) {
      room.game = forfeitTycoonPlayer(room.game, playerId);
      if (room.game.phase === "finished") room.status = "finished";
    }
    if (room.status === "playing" && room.wolfGame) {
      room.wolfGame = forfeitWolfPlayer(room.wolfGame, playerId);
      if (room.wolfGame.phase === "finished") room.status = "finished";
    }
    if (room.status === "playing" && room.bauCuaGame) {
      room.bauCuaGame = forfeitBauCuaPlayer(room.bauCuaGame, playerId);
      if (room.bauCuaGame.phase === "finished") room.status = "finished";
    }
    if (room.status === "playing" && room.lotoGame) {
      room.lotoGame = forfeitLotoPlayer(room.lotoGame, playerId);
      if (room.lotoGame.phase === "finished") room.status = "finished";
    }
    room.players = room.players.filter(({ id }) => id !== playerId);
    this.#messageTimes.delete(`${room.code}:${playerId}`);
    this.#wolfMessageTimes.delete(`${room.code}:${playerId}`);
    if (room.players.length === 0) {
      this.#rooms.delete(room.code);
      return undefined;
    }
    if (room.hostId === playerId) room.hostId = room.players[0].id;
    return room;
  }

  getRoom(code: string): Room | undefined {
    return this.#rooms.get(this.#normalizeCode(code));
  }

  #getRoom(code: string): Room {
    const room = this.getRoom(code);
    if (!room) throw new RoomError("room_not_found");
    return room;
  }

  #newPlayer(rawName: string): RoomPlayer {
    const name = rawName.trim();
    if (!name || name.length > 24 || /[\u0000-\u001f\u007f]/u.test(name)) {
      throw new RoomError("invalid_name");
    }
    return { id: this.#createId(), name, joinedAt: this.#now() };
  }

  #normalizeCode(code: string): string {
    const normalizedCode = code.trim().toUpperCase();
    if (!new RegExp(`^[A-Z0-9]{${ROOM_CODE_LENGTH}}$`, "u").test(normalizedCode)) {
      throw new RoomError("invalid_code");
    }
    return normalizedCode;
  }

  #uniqueCode(): string {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = this.#createCode();
      if (!this.#rooms.has(code)) return code;
    }
    throw new Error("Unable to allocate a unique room code");
  }
}

function createRoomCode() {
  let code = "";
  while (code.length < ROOM_CODE_LENGTH) {
    for (const byte of randomBytes(12)) {
      if (byte < 224) code += ROOM_CODE_ALPHABET[byte % ROOM_CODE_ALPHABET.length];
      if (code.length === ROOM_CODE_LENGTH) break;
    }
  }
  return code;
}

export function publicRoom(room: Room): Omit<Room, "messages" | "wolfGame" | "bauCuaGame" | "lotoGame"> {
  const { messages: _messages, wolfGame: _wolfGame, bauCuaGame: _bauCuaGame, lotoGame: _lotoGame, ...visibleRoom } = room;
  return {
    ...visibleRoom,
    players: room.players.map((player) => ({ ...player })),
  };
}
