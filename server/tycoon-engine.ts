export const TYCOON_MAX_PLAYERS = 6;
export const TYCOON_MIN_PLAYERS = 2;
export const TYCOON_STARTING_COINS = 1800;
export const TYCOON_START_BONUS = 200;
export const TYCOON_MAX_HOUSES = 4;

export type TycoonTile =
  | { id: number; name: string; kind: "start" | "jail" | "parking" | "go_to_jail" }
  | { id: number; name: string; kind: "event" }
  | { id: number; name: string; kind: "tax"; amount: number }
  | {
      id: number;
      name: string;
      kind: "property";
      group: string;
      price: number;
      rent: number;
      buildCost: number;
    };

export const TYCOON_BOARD: TycoonTile[] = [
  { id: 0, name: "Bến Thành", kind: "start" },
  { id: 1, name: "Chợ Bến Thành", kind: "property", group: "old-town", price: 180, rent: 35, buildCost: 100 },
  { id: 2, name: "Đường Hàm Nghi", kind: "property", group: "old-town", price: 200, rent: 40, buildCost: 100 },
  { id: 3, name: "Tin phố phường", kind: "event" },
  { id: 4, name: "Phố Nguyễn Huệ", kind: "property", group: "boulevard", price: 240, rent: 48, buildCost: 130 },
  { id: 5, name: "Quỹ chỉnh trang", kind: "tax", amount: 100 },
  { id: 6, name: "Ghé thăm / Tạm giữ", kind: "jail" },
  { id: 7, name: "Nhà hát Thành phố", kind: "property", group: "boulevard", price: 250, rent: 50, buildCost: 130 },
  { id: 8, name: "Tin phố phường", kind: "event" },
  { id: 9, name: "Bưu điện Thành phố", kind: "property", group: "heritage", price: 280, rent: 55, buildCost: 150 },
  { id: 10, name: "Dinh Độc Lập", kind: "property", group: "heritage", price: 300, rent: 60, buildCost: 150 },
  { id: 11, name: "Công viên Tao Đàn", kind: "parking" },
  { id: 12, name: "Chợ Lớn", kind: "property", group: "west-side", price: 320, rent: 65, buildCost: 170 },
  { id: 13, name: "Bến Nhà Rồng", kind: "property", group: "west-side", price: 340, rent: 70, buildCost: 170 },
  { id: 14, name: "Tin phố phường", kind: "event" },
  { id: 15, name: "Đường Đồng Khởi", kind: "property", group: "riverfront", price: 380, rent: 80, buildCost: 200 },
  { id: 16, name: "Thuế đô thị", kind: "tax", amount: 150 },
  { id: 17, name: "Phố đi bộ Nguyễn Huệ", kind: "property", group: "riverfront", price: 400, rent: 85, buildCost: 200 },
  { id: 18, name: "Chuyển đến Tạm giữ", kind: "go_to_jail" },
  { id: 19, name: "Landmark ven sông", kind: "property", group: "new-city", price: 440, rent: 95, buildCost: 230 },
  { id: 20, name: "Ga Metro trung tâm", kind: "property", group: "new-city", price: 460, rent: 100, buildCost: 230 },
  { id: 21, name: "Tin phố phường", kind: "event" },
  { id: 22, name: "Thảo Cầm Viên", kind: "property", group: "green-city", price: 500, rent: 110, buildCost: 260 },
  { id: 23, name: "Bình Tây", kind: "property", group: "green-city", price: 520, rent: 115, buildCost: 260 },
];

export type TycoonPlayer = {
  id: string;
  name: string;
  color: string;
  coins: number;
  position: number;
  properties: Record<number, number>;
  jailedTurns: number;
  status: "active" | "bankrupt";
};

export type TycoonPhase = "roll" | "buy" | "manage" | "finished";

export type TycoonLog = {
  id: number;
  text: string;
};

export type TycoonState = {
  version: 1;
  phase: TycoonPhase;
  players: TycoonPlayer[];
  turnIndex: number;
  round: number;
  pendingTileId: number | null;
  lastRoll: [number, number] | null;
  winnerId: string | null;
  logs: TycoonLog[];
};

export type TycoonAction =
  | { type: "roll" }
  | { type: "buy" }
  | { type: "pass" }
  | { type: "build"; tileId: number }
  | { type: "end_turn" };

export type TycoonErrorCode =
  | "game_not_active"
  | "not_your_turn"
  | "invalid_action"
  | "not_a_property"
  | "not_for_sale"
  | "not_enough_coins"
  | "property_not_owned"
  | "set_incomplete"
  | "build_order"
  | "max_houses"
  | "invalid_random_source"
  | "invalid_players";

export class TycoonError extends Error {
  constructor(public readonly code: TycoonErrorCode) {
    super(code);
  }
}

type RandomSource = () => number;

const COLORS = ["#d8483e", "#459b72", "#5a78b8", "#bd813c", "#9969aa", "#3b9c9b"];
const EVENTS = [
  { text: "Bạn nhặt được lộc đầu năm.", delta: 120 },
  { text: "Được hoàn phí chỉnh trang.", delta: 80 },
  { text: "Góp quỹ sửa đường khu phố.", delta: -90 },
  { text: "Mời cả xóm ly nước mát.", delta: -60 },
  { text: "Bán hàng phiên chợ cuối tuần.", delta: 140 },
  { text: "Nhận thưởng cuộc thi trang trí phố.", delta: 100 },
] as const;

export function createTycoonGame(
  players: Array<{ id: string; name: string }>,
): TycoonState {
  if (
    players.length < TYCOON_MIN_PLAYERS
    || players.length > TYCOON_MAX_PLAYERS
    || new Set(players.map(({ id }) => id)).size !== players.length
  ) {
    throw new TycoonError("invalid_players");
  }

  return {
    version: 1,
    phase: "roll",
    players: players.map((player, index) => ({
      ...player,
      color: COLORS[index % COLORS.length],
      coins: TYCOON_STARTING_COINS,
      position: 0,
      properties: {},
      jailedTurns: 0,
      status: "active",
    })),
    turnIndex: 0,
    round: 1,
    pendingTileId: null,
    lastRoll: null,
    winnerId: null,
    logs: [{ id: 0, text: "Ván mới bắt đầu. Mỗi người có 1.800 điểm Đồng trong ván." }],
  };
}

export function applyTycoonAction(
  current: TycoonState,
  actorId: string,
  action: TycoonAction,
  random: RandomSource = Math.random,
): TycoonState {
  const state = structuredClone(current);
  const player = state.players[state.turnIndex];
  if (state.phase === "finished") throw new TycoonError("game_not_active");
  if (!player || player.status !== "active" || player.id !== actorId) {
    throw new TycoonError("not_your_turn");
  }

  switch (action.type) {
    case "roll":
      requirePhase(state, "roll");
      if (player.jailedTurns > 0) {
        player.jailedTurns -= 1;
        state.lastRoll = null;
        state.phase = "manage";
        addLog(state, `${player.name} nghỉ một lượt tại khu Tạm giữ.`);
        return state;
      }
      movePlayer(state, player, random);
      return state;
    case "buy":
      requirePhase(state, "buy");
      purchaseProperty(state, player);
      state.phase = "manage";
      return state;
    case "pass":
      requirePhase(state, "buy");
      addLog(state, `${player.name} bỏ qua ${tileName(state.pendingTileId)}.`);
      state.pendingTileId = null;
      state.phase = "manage";
      return state;
    case "build":
      requirePhase(state, "manage");
      buildHouse(state, player, action.tileId);
      return state;
    case "end_turn":
      requirePhase(state, "manage");
      advanceTurn(state);
      return state;
    default:
      throw new TycoonError("invalid_action");
  }
}

export function forfeitTycoonPlayer(current: TycoonState, playerId: string): TycoonState {
  const state = structuredClone(current);
  const playerIndex = state.players.findIndex(({ id, status }) => id === playerId && status === "active");
  if (playerIndex < 0 || state.phase === "finished") return state;

  const player = state.players[playerIndex];
  player.status = "bankrupt";
  player.coins = 0;
  player.properties = {};
  addLog(state, `${player.name} rời ván.`);

  const active = state.players.filter(({ status }) => status === "active");
  if (active.length <= 1) {
    finishGame(state, active[0]?.id ?? null);
    return state;
  }
  if (playerIndex === state.turnIndex) {
    state.pendingTileId = null;
    state.phase = "manage";
    advanceTurn(state);
  } else if (playerIndex < state.turnIndex) {
    state.turnIndex -= 1;
  }
  return state;
}

function movePlayer(state: TycoonState, player: TycoonPlayer, random: RandomSource) {
  const dieOne = rollDie(random);
  const dieTwo = rollDie(random);
  const oldPosition = player.position;
  const newPosition = (oldPosition + dieOne + dieTwo) % TYCOON_BOARD.length;
  if (newPosition < oldPosition) {
    player.coins += TYCOON_START_BONUS;
    addLog(state, `${player.name} đi qua Bến Thành và nhận ${TYCOON_START_BONUS} điểm Đồng.`);
  }
  player.position = newPosition;
  state.lastRoll = [dieOne, dieTwo];
  addLog(state, `${player.name} tung ${dieOne} và ${dieTwo}, đến ${tileName(newPosition)}.`);
  resolveTile(state, player, TYCOON_BOARD[newPosition], random);
  if (state.phase !== "finished" && player.status !== "active") advanceTurn(state);
}

function resolveTile(
  state: TycoonState,
  player: TycoonPlayer,
  tile: TycoonTile,
  random: RandomSource,
) {
  switch (tile.kind) {
    case "start":
    case "jail":
    case "parking":
      state.phase = "manage";
      return;
    case "go_to_jail":
      player.position = 6;
      player.jailedTurns = 1;
      addLog(state, `${player.name} đến khu Tạm giữ và nghỉ lượt kế tiếp.`);
      state.phase = "manage";
      return;
    case "tax":
      collectPayment(state, player, tile.amount, null, `${tile.name}.`);
      if (state.phase !== "finished") state.phase = "manage";
      return;
    case "event": {
      const card = EVENTS[Math.floor(rollValue(random) * EVENTS.length)];
      if (card.delta >= 0) player.coins += card.delta;
      else collectPayment(state, player, -card.delta, null, card.text);
      if (player.status === "active" && card.delta >= 0) addLog(state, `${player.name}: ${card.text} +${card.delta} điểm Đồng.`);
      if (state.phase !== "finished") state.phase = "manage";
      return;
    }
    case "property": {
      const owner = state.players.find((candidate) =>
        candidate.status === "active" && candidate.id !== player.id
        && Object.hasOwn(candidate.properties, tile.id));
      if (owner) {
        const level = owner.properties[tile.id] ?? 0;
        const rent = tile.rent * (1 + level * 2);
        collectPayment(state, player, rent, owner, `trả phí ghé thăm ${tile.name}.`);
        if (state.phase !== "finished") state.phase = "manage";
      } else if (!Object.hasOwn(player.properties, tile.id) && player.coins >= tile.price) {
        state.pendingTileId = tile.id;
        state.phase = "buy";
      } else {
        state.phase = "manage";
        if (!Object.hasOwn(player.properties, tile.id)) {
          addLog(state, `${player.name} chưa đủ điểm Đồng để nhận quyền sở hữu ${tile.name}.`);
        }
      }
    }
  }
}

function purchaseProperty(state: TycoonState, player: TycoonPlayer) {
  const tile = propertyAt(state.pendingTileId);
  if (!tile) throw new TycoonError("not_a_property");
  if (state.players.some(({ id, status, properties }) =>
    status === "active" && id !== player.id && Object.hasOwn(properties, tile.id))
  ) {
    throw new TycoonError("not_for_sale");
  }
  if (player.coins < tile.price) throw new TycoonError("not_enough_coins");
  player.coins -= tile.price;
  player.properties[tile.id] = 0;
  addLog(state, `${player.name} nhận quyền sở hữu ${tile.name} với ${tile.price} điểm Đồng.`);
  state.pendingTileId = null;
}

function buildHouse(state: TycoonState, player: TycoonPlayer, tileId: number) {
  const tile = propertyAt(tileId);
  if (!tile) throw new TycoonError("not_a_property");
  if (!Object.hasOwn(player.properties, tileId)) throw new TycoonError("property_not_owned");
  const group = TYCOON_BOARD.filter((candidate) =>
    candidate.kind === "property" && candidate.group === tile.group);
  const ownsGroup = group.every((candidate) => Object.hasOwn(player.properties, candidate.id));
  if (!ownsGroup) throw new TycoonError("set_incomplete");
  const levels = group.map((candidate) => player.properties[candidate.id] ?? 0);
  const level = player.properties[tileId];
  if (level >= TYCOON_MAX_HOUSES) throw new TycoonError("max_houses");
  if (level !== Math.min(...levels)) throw new TycoonError("build_order");
  if (player.coins < tile.buildCost) throw new TycoonError("not_enough_coins");
  player.coins -= tile.buildCost;
  player.properties[tileId] += 1;
  addLog(state, `${player.name} nâng cấp ${tile.name} lên ${player.properties[tileId]} nhà.`);
}

function collectPayment(
  state: TycoonState,
  payer: TycoonPlayer,
  amount: number,
  creditor: TycoonPlayer | null,
  reason: string,
) {
  if (payer.coins >= amount) {
    payer.coins -= amount;
    if (creditor) creditor.coins += amount;
    addLog(state, `${payer.name} ${reason} −${amount} điểm Đồng.`);
    return;
  }

  const recovered = payer.coins;
  payer.coins = 0;
  payer.status = "bankrupt";
  if (creditor) {
    creditor.coins += recovered;
    for (const [rawTileId, level] of Object.entries(payer.properties)) {
      creditor.properties[Number(rawTileId)] = level;
    }
  }
  payer.properties = {};
  addLog(state, `${payer.name} không đủ điểm Đồng và rời cuộc chơi.`);
  const active = state.players.filter(({ status }) => status === "active");
  if (active.length <= 1) finishGame(state, active[0]?.id ?? null);
}

function advanceTurn(state: TycoonState) {
  if (state.phase === "finished") return;
  const oldIndex = state.turnIndex;
  const count = state.players.length;
  for (let offset = 1; offset <= count; offset += 1) {
    const nextIndex = (oldIndex + offset) % count;
    if (state.players[nextIndex].status === "active") {
      state.turnIndex = nextIndex;
      if (nextIndex <= oldIndex) state.round += 1;
      state.phase = "roll";
      state.pendingTileId = null;
      state.lastRoll = null;
      return;
    }
  }
  finishGame(state, null);
}

function finishGame(state: TycoonState, winnerId: string | null) {
  state.phase = "finished";
  state.winnerId = winnerId;
  state.pendingTileId = null;
  const winner = state.players.find(({ id }) => id === winnerId);
  addLog(state, winner ? `${winner.name} thắng ván Cờ Tỷ Phú Sài Gòn!` : "Ván chơi kết thúc.");
}

function requirePhase(state: TycoonState, phase: TycoonPhase) {
  if (state.phase !== phase) throw new TycoonError("invalid_action");
}

function propertyAt(tileId: number | null): Extract<TycoonTile, { kind: "property" }> | undefined {
  const tile = TYCOON_BOARD[tileId ?? -1];
  return tile?.kind === "property" ? tile : undefined;
}

function tileName(tileId: number | null) {
  return TYCOON_BOARD[tileId ?? -1]?.name ?? "ô đất";
}

function rollDie(random: RandomSource) {
  return 1 + Math.floor(rollValue(random) * 6);
}

function rollValue(random: RandomSource) {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new TycoonError("invalid_random_source");
  }
  return value;
}

function addLog(state: TycoonState, text: string) {
  state.logs.push({ id: (state.logs.at(-1)?.id ?? -1) + 1, text });
  if (state.logs.length > 40) state.logs.shift();
}
