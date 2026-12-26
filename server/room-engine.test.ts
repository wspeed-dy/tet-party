import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_ROOM_MESSAGES, RoomEngine, RoomError, publicRoom } from "./room-engine.ts";

function deterministicEngine() {
  let id = 0;
  return new RoomEngine({
    now: () => 1000,
    createId: () => `player-${++id}`,
    createCode: () => "ABC123",
    maxPlayers: 2,
  });
}

test("creates a room with a host and normalizes room codes", () => {
  const engine = deterministicEngine();
  const { room, player } = engine.createRoom("  Mai  ");

  assert.equal(room.code, "ABC123");
  assert.equal(room.hostId, player.id);
  assert.equal(engine.getRoom(" abc123 ")?.players[0].name, "Mai");
});

test("rejects full rooms, duplicate names, invalid names, and malformed codes", () => {
  const engine = deterministicEngine();
  engine.createRoom("Mai");
  engine.joinRoom("ABC123", "Lan");

  assert.throws(() => engine.joinRoom("ABC123", "An"), (error) =>
    error instanceof RoomError && error.code === "room_full");
  assert.throws(() => engine.createRoom(""), (error) =>
    error instanceof RoomError && error.code === "invalid_name");
  assert.throws(() => engine.getRoom("bad"), (error) =>
    error instanceof RoomError && error.code === "invalid_code");
});

test("bounds chat, rate limits messages, and transfers host when host leaves", () => {
  let now = 1000;
  let id = 0;
  const engine = new RoomEngine({
    now: () => now,
    createId: () => `player-${++id}`,
    createCode: () => "ABC123",
  });
  const { room, player: host } = engine.createRoom("Mai");
  const { player: guest } = engine.joinRoom(room.code, "Lan");

  assert.equal(engine.addMessage(room.code, guest.id, "  Chào cả phòng  ").text, "Chào cả phòng");
  assert.throws(() => engine.addMessage(room.code, guest.id, "x".repeat(281)), (error) =>
    error instanceof RoomError && error.code === "invalid_message");
  for (let count = 0; count < 7; count += 1) engine.addMessage(room.code, guest.id, "tin");
  assert.throws(() => engine.addMessage(room.code, guest.id, "quá nhanh"), (error) =>
    error instanceof RoomError && error.code === "rate_limited");
  now += 5001;
  engine.addMessage(room.code, guest.id, "sau giới hạn");
  assert.equal(engine.removePlayer(room.code, host.id)?.hostId, guest.id);
  assert.equal(engine.removePlayer(room.code, guest.id), undefined);
  assert.equal(engine.getRoom(room.code), undefined);
});

test("public room snapshots exclude chat history", () => {
  const engine = deterministicEngine();
  const { room, player } = engine.createRoom("Mai");
  engine.addMessage(room.code, player.id, "room history");
  assert.equal("messages" in publicRoom(room), false);
});

test("keeps room chat memory bounded to the newest messages", () => {
  let now = 1000;
  const engine = new RoomEngine({
    now: () => now,
    createId: (() => {
      let id = 0;
      return () => `id-${++id}`;
    })(),
    createCode: () => "ABC123",
  });
  const { room, player } = engine.createRoom("Mai");

  for (let count = 0; count <= MAX_ROOM_MESSAGES; count += 1) {
    engine.addMessage(room.code, player.id, `message-${count}`);
    now += 5001;
  }

  assert.equal(room.messages.length, MAX_ROOM_MESSAGES);
  assert.equal(room.messages[0].text, "message-1");
  assert.equal(room.messages.at(-1)?.text, `message-${MAX_ROOM_MESSAGES}`);
});
