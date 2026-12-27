import Fastify from "fastify";
import cors from "@fastify/cors";
import { Server as SocketServer, type Socket } from "socket.io";
import { RoomEngine, RoomError, publicRoom } from "./room-engine.ts";
import type { TycoonAction } from "./tycoon-engine.ts";
import { wolfViewFor, type WolfAction } from "./wolf-engine.ts";
import { bauCuaViewFor, type BauCuaSymbol } from "./bau-cua-engine.ts";
import { lotoViewFor } from "./loto-engine.ts";

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim())
  : process.env.NODE_ENV === "production" ? [] : true;
const app = Fastify({ logger: true, bodyLimit: 16 * 1024 });
const engine = new RoomEngine();
const wolfTimers = new Map<string, NodeJS.Timeout>();
const bauCuaTimers = new Map<string, NodeJS.Timeout>();
const lotoTimers = new Map<string, NodeJS.Timeout>();
const io = new SocketServer(app.server, {
  cors: { origin: allowedOrigins, methods: ["GET", "POST"] },
  maxHttpBufferSize: 16 * 1024,
});

await app.register(cors, { origin: allowedOrigins });

app.get("/api/health", async () => ({ status: "ok" }));
type RoomSocketData = { roomCode?: string; playerId?: string };
type RoomSocket = Socket & { data: RoomSocketData };

function sendError(socket: RoomSocket, error: unknown) {
  if (error instanceof RoomError) {
    socket.emit("room:error", { code: error.code });
    return;
  }
  app.log.error(error);
  socket.emit("room:error", { code: "internal_error" });
}

function failureCode(error: unknown) {
  return error instanceof RoomError ? error.code : "internal_error";
}

function parseGameAction(value: unknown): TycoonAction {
  if (!value || typeof value !== "object" || !("type" in value)) {
    throw new RoomError("invalid_action");
  }
  const action = value as { type?: unknown; tileId?: unknown };
  switch (action.type) {
    case "roll":
    case "buy":
    case "pass":
    case "end_turn":
      return { type: action.type };
    case "build":
      if (typeof action.tileId === "number" && Number.isInteger(action.tileId)) {
        return { type: "build", tileId: action.tileId };
      }
      throw new RoomError("invalid_action");
    default:
      throw new RoomError("invalid_action");
  }
}

async function broadcastRoom(code: string) {
  const room = engine.getRoom(code);
  if (!room) return;
  const sockets = await io.in(code).fetchSockets();
  for (const socket of sockets) {
    const playerId = (socket.data as RoomSocketData).playerId ?? null;
    socket.emit("room:state", roomPayload(room, playerId));
  }
}

function roomPayload(room: NonNullable<ReturnType<RoomEngine["getRoom"]>>, playerId: string | null) {
  return {
    room: publicRoom(room),
    messages: room.messages,
    game: room.game,
    wolfGame: room.wolfGame && playerId ? wolfViewFor(room.wolfGame, playerId) : null,
    bauCuaGame: room.bauCuaGame && playerId ? bauCuaViewFor(room.bauCuaGame, playerId) : null,
    lotoGame: room.lotoGame && playerId ? lotoViewFor(room.lotoGame, playerId) : null,
    selfId: playerId,
  };
}

function scheduleWolfAdvance(code: string) {
  const previous = wolfTimers.get(code);
  if (previous) clearTimeout(previous);
  const room = engine.getRoom(code);
  if (!room?.wolfGame || room.wolfGame.phase === "finished") {
    wolfTimers.delete(code);
    return;
  }
  const timer = setTimeout(() => {
    wolfTimers.delete(code);
    const advanced = engine.advanceWolfGame(code, Date.now());
    if (advanced) {
      if (advanced.wolfGame?.phase === "finished") advanced.status = "finished";
      void broadcastRoom(code);
      scheduleWolfAdvance(code);
    }
  }, Math.max(0, room.wolfGame.deadline - Date.now()));
  timer.unref();
  wolfTimers.set(code, timer);
}

function scheduleBauCuaAdvance(code: string) {
  const previous = bauCuaTimers.get(code);
  if (previous) clearTimeout(previous);
  const room = engine.getRoom(code);
  if (!room?.bauCuaGame || room.bauCuaGame.phase === "finished") {
    bauCuaTimers.delete(code);
    return;
  }
  const timer = setTimeout(() => {
    bauCuaTimers.delete(code);
    const advanced = engine.advanceBauCuaGame(code, Date.now());
    if (advanced) {
      void broadcastRoom(code);
      scheduleBauCuaAdvance(code);
    }
  }, Math.max(0, room.bauCuaGame.deadline - Date.now()));
  timer.unref();
  bauCuaTimers.set(code, timer);
}

function scheduleLotoAdvance(code: string) {
  const previous = lotoTimers.get(code);
  if (previous) clearTimeout(previous);
  const room = engine.getRoom(code);
  if (!room?.lotoGame || room.lotoGame.phase === "finished") {
    lotoTimers.delete(code);
    return;
  }
  const timer = setTimeout(() => {
    lotoTimers.delete(code);
    const advanced = engine.advanceLotoGame(code, Date.now());
    if (advanced) {
      if (advanced.lotoGame?.phase === "finished") advanced.status = "finished";
      void broadcastRoom(code);
      scheduleLotoAdvance(code);
    }
  }, Math.max(0, room.lotoGame.deadline - Date.now()));
  timer.unref();
  lotoTimers.set(code, timer);
}

function leaveRoom(socket: RoomSocket) {
  const { roomCode, playerId } = socket.data;
  if (!roomCode || !playerId) return;
  const room = engine.removePlayer(roomCode, playerId);
  void socket.leave(roomCode);
  delete socket.data.roomCode;
  delete socket.data.playerId;
  if (room) {
    void broadcastRoom(roomCode);
    scheduleWolfAdvance(roomCode);
    scheduleLotoAdvance(roomCode);
  } else {
    const timer = wolfTimers.get(roomCode);
    if (timer) clearTimeout(timer);
    wolfTimers.delete(roomCode);
    const bauCuaTimer = bauCuaTimers.get(roomCode);
    if (bauCuaTimer) clearTimeout(bauCuaTimer);
    bauCuaTimers.delete(roomCode);
    const lotoTimer = lotoTimers.get(roomCode);
    if (lotoTimer) clearTimeout(lotoTimer);
    lotoTimers.delete(roomCode);
  }
}

io.on("connection", (rawSocket) => {
  const socket = rawSocket as RoomSocket;

  socket.on("room:create", (input: { name?: unknown }, ack?: (result: { ok: boolean; code?: string }) => void) => {
    try {
      if (socket.data.roomCode) throw new RoomError("already_in_room");
      if (typeof input?.name !== "string") throw new RoomError("invalid_name");
      const { room, player } = engine.createRoom(input.name);
      socket.data.roomCode = room.code;
      socket.data.playerId = player.id;
      void socket.join(room.code);
      socket.emit("room:state", roomPayload(room, player.id));
      ack?.({ ok: true, code: room.code });
    } catch (error) {
      sendError(socket, error);
      ack?.({ ok: false, code: failureCode(error) });
    }
  });

  socket.on("room:join", (input: { code?: unknown; name?: unknown }, ack?: (result: { ok: boolean; code?: string }) => void) => {
    try {
      if (socket.data.roomCode) throw new RoomError("already_in_room");
      if (typeof input?.code !== "string" || typeof input.name !== "string") {
        throw new RoomError("invalid_name");
      }
      const { room, player } = engine.joinRoom(input.code, input.name);
      socket.data.roomCode = room.code;
      socket.data.playerId = player.id;
      void socket.join(room.code);
      void broadcastRoom(room.code);
      socket.emit("room:state", roomPayload(room, player.id));
      ack?.({ ok: true, code: room.code });
    } catch (error) {
      sendError(socket, error);
      ack?.({ ok: false, code: failureCode(error) });
    }
  });

  socket.on("chat:send", (input: { text?: unknown }) => {
    try {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId || typeof input?.text !== "string") {
        throw new RoomError("invalid_message");
      }
      const message = engine.addMessage(roomCode, playerId, input.text);
      if (!engine.getRoom(roomCode)?.wolfGame) io.to(roomCode).emit("chat:message", message);
    } catch (error) {
      sendError(socket, error);
    }
  });

  socket.on("game:start", (ack?: (result: { ok: boolean; code?: string }) => void) => {
    try {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new RoomError("room_not_found");
      engine.startTycoonGame(roomCode, playerId);
      void broadcastRoom(roomCode);
      ack?.({ ok: true });
    } catch (error) {
      sendError(socket, error);
      ack?.({ ok: false, code: failureCode(error) });
    }
  });

  socket.on(
    "game:action",
    (input: { action?: unknown }, ack?: (result: { ok: boolean; code?: string }) => void) => {
      try {
        const { roomCode, playerId } = socket.data;
        if (!roomCode || !playerId) throw new RoomError("room_not_found");
        engine.applyGameAction(roomCode, playerId, parseGameAction(input?.action));
        broadcastRoom(roomCode);
        ack?.({ ok: true });
      } catch (error) {
        sendError(socket, error);
        ack?.({ ok: false, code: failureCode(error) });
      }
    },
  );

  socket.on("wolf:start", (ack?: (result: { ok: boolean; code?: string }) => void) => {
    try {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new RoomError("room_not_found");
      engine.startWolfGame(roomCode, playerId);
      void broadcastRoom(roomCode);
      scheduleWolfAdvance(roomCode);
      ack?.({ ok: true });
    } catch (error) {
      sendError(socket, error);
      ack?.({ ok: false, code: failureCode(error) });
    }
  });

  socket.on(
    "wolf:action",
    (input: { action?: unknown }, ack?: (result: { ok: boolean; code?: string }) => void) => {
      try {
        const { roomCode, playerId } = socket.data;
        if (!roomCode || !playerId) throw new RoomError("room_not_found");
        const action = parseWolfAction(input?.action);
        engine.applyWolfAction(roomCode, playerId, action);
        void broadcastRoom(roomCode);
        ack?.({ ok: true });
      } catch (error) {
        sendError(socket, error);
        ack?.({ ok: false, code: failureCode(error) });
      }
    },
  );

  socket.on("wolf:chat", (input: { text?: unknown }) => {
    try {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId || typeof input?.text !== "string") {
        throw new RoomError("invalid_message");
      }
      engine.addWolfMessage(roomCode, playerId, input.text);
      void broadcastRoom(roomCode);
    } catch (error) {
      sendError(socket, error);
    }
  });

  socket.on("bau-cua:start", (ack?: (result: { ok: boolean; code?: string }) => void) => {
    try {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new RoomError("room_not_found");
      engine.startBauCuaGame(roomCode, playerId);
      void broadcastRoom(roomCode);
      scheduleBauCuaAdvance(roomCode);
      ack?.({ ok: true });
    } catch (error) {
      sendError(socket, error);
      ack?.({ ok: false, code: failureCode(error) });
    }
  });

  socket.on(
    "bau-cua:predict",
    (input: { symbols?: unknown }, ack?: (result: { ok: boolean; code?: string }) => void) => {
      try {
        const { roomCode, playerId } = socket.data;
        if (!roomCode || !playerId || !Array.isArray(input?.symbols)
          || !input.symbols.every((symbol) => typeof symbol === "string")) {
          throw new RoomError("invalid_prediction");
        }
        engine.predictBauCua(roomCode, playerId, input.symbols as BauCuaSymbol[]);
        void broadcastRoom(roomCode);
        ack?.({ ok: true });
      } catch (error) {
        sendError(socket, error);
        ack?.({ ok: false, code: failureCode(error) });
      }
    },
  );

  socket.on("loto:start", (ack?: (result: { ok: boolean; code?: string }) => void) => {
    try {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new RoomError("room_not_found");
      engine.startLotoGame(roomCode, playerId);
      void broadcastRoom(roomCode);
      scheduleLotoAdvance(roomCode);
      ack?.({ ok: true });
    } catch (error) {
      sendError(socket, error);
      ack?.({ ok: false, code: failureCode(error) });
    }
  });

  socket.on("loto:claim", (ack?: (result: { ok: boolean; code?: string }) => void) => {
    try {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new RoomError("room_not_found");
      engine.claimLotoWin(roomCode, playerId);
      void broadcastRoom(roomCode);
      scheduleLotoAdvance(roomCode);
      ack?.({ ok: true });
    } catch (error) {
      sendError(socket, error);
      ack?.({ ok: false, code: failureCode(error) });
    }
  });

  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

function parseWolfAction(value: unknown): WolfAction {
  if (!value || typeof value !== "object" || !("type" in value) || !("targetId" in value)) {
    throw new RoomError("invalid_action");
  }
  const action = value as { type?: unknown; targetId?: unknown };
  const types = ["wolf_kill", "seer_check", "guard_protect", "witch_heal", "witch_poison", "vote"] as const;
  if (!types.includes(action.type as typeof types[number])) throw new RoomError("invalid_action");
  if (action.targetId !== null && typeof action.targetId !== "string") throw new RoomError("invalid_target");
  return { type: action.type as WolfAction["type"], targetId: action.targetId as string | null };
}

await app.listen({ port, host });
