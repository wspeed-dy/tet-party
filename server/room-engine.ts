import { randomBytes, randomUUID } from "node:crypto";

export const MAX_CHAT_LENGTH = 280;
export const MAX_ROOM_MESSAGES = 200;
export const MAX_ROOM_PLAYERS = 16;
export const ROOM_CODE_LENGTH = 6;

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
  status: "waiting";
  createdAt: number;
  players: RoomPlayer[];
  messages: ChatMessage[];
};

export type RoomErrorCode =
  | "invalid_name"
  | "invalid_code"
  | "room_not_found"
  | "room_full"
  | "duplicate_player"
  | "invalid_message"
  | "rate_limited"
  | "already_in_room";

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

  constructor(options: RoomEngineOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#createId = options.createId ?? randomUUID;
    this.#createCode = options.createCode ?? (() =>
      randomBytes(4).toString("hex").slice(0, ROOM_CODE_LENGTH).toUpperCase());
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
    };
    this.#rooms.set(room.code, room);
    return { room, player };
  }

  joinRoom(code: string, name: string): { room: Room; player: RoomPlayer } {
    const room = this.#getRoom(code);
    if (room.players.length >= this.#maxPlayers) throw new RoomError("room_full");
    const player = this.#newPlayer(name);
    if (room.players.some(({ name: existing }) => existing.toLocaleLowerCase() === player.name.toLocaleLowerCase())) {
      throw new RoomError("duplicate_player");
    }
    room.players.push(player);
    return { room, player };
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
    room.players = room.players.filter(({ id }) => id !== playerId);
    this.#messageTimes.delete(`${room.code}:${playerId}`);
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

  listRooms(): Array<Pick<Room, "code" | "createdAt" | "players" | "status">> {
    return [...this.#rooms.values()].map(({ code, createdAt, players, status }) => ({
      code,
      createdAt,
      players: players.map(({ id, name, joinedAt }) => ({ id, name, joinedAt })),
      status,
    }));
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

export function publicRoom(room: Room): Omit<Room, "messages"> {
  const { messages: _messages, ...visibleRoom } = room;
  return {
    ...visibleRoom,
    players: room.players.map((player) => ({ ...player })),
  };
}
