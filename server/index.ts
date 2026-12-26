import Fastify from "fastify";
import cors from "@fastify/cors";
import { Server as SocketServer, type Socket } from "socket.io";
import { RoomEngine, RoomError, publicRoom } from "./room-engine.ts";
import type { TycoonAction } from "./tycoon-engine.ts";

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? "0.0.0.0";
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim())
  : process.env.NODE_ENV === "production" ? [] : true;
const app = Fastify({ logger: true, bodyLimit: 16 * 1024 });
const engine = new RoomEngine();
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

function broadcastRoom(code: string, selfId: string | null = null) {
  const room = engine.getRoom(code);
  if (!room) return;
  io.to(code).emit("room:state", {
    room: publicRoom(room),
    messages: room.messages,
    game: room.game,
    selfId,
  });
}

function leaveRoom(socket: RoomSocket) {
  const { roomCode, playerId } = socket.data;
  if (!roomCode || !playerId) return;
  const room = engine.removePlayer(roomCode, playerId);
  void socket.leave(roomCode);
  delete socket.data.roomCode;
  delete socket.data.playerId;
  if (room) broadcastRoom(roomCode);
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
      socket.emit("room:state", {
        room: publicRoom(room),
        messages: room.messages,
        game: room.game,
        selfId: player.id,
      });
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
      broadcastRoom(room.code);
      socket.emit("room:state", {
        room: publicRoom(room),
        messages: room.messages,
        game: room.game,
        selfId: player.id,
      });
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
      io.to(roomCode).emit("chat:message", message);
    } catch (error) {
      sendError(socket, error);
    }
  });

  socket.on("game:start", (ack?: (result: { ok: boolean; code?: string }) => void) => {
    try {
      const { roomCode, playerId } = socket.data;
      if (!roomCode || !playerId) throw new RoomError("room_not_found");
      engine.startTycoonGame(roomCode, playerId);
      broadcastRoom(roomCode);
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

  socket.on("room:leave", () => leaveRoom(socket));
  socket.on("disconnect", () => leaveRoom(socket));
});

await app.listen({ port, host });
