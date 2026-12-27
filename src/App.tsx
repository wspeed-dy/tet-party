import { useEffect, useMemo, useState, type FormEvent } from "react";
import { io, type Socket } from "socket.io-client";
import TycoonGame from "./TycoonGame";
import type { TycoonAction, TycoonState } from "../server/tycoon-engine";
import WolfGameView from "./WolfGameView";
import type { WolfView } from "./wolf-types";
import BauCuaGameView from "./BauCuaGameView";
import type { BauCuaSymbol } from "../server/bau-cua-engine";
import type { BauCuaView } from "./bau-cua-types";
import LotoGameView from "./LotoGameView";
import type { LotoView } from "./loto-types";

type Player = { id: string; name: string; joinedAt: number };
type Message = { id: string; playerId: string; playerName: string; text: string; sentAt: number };
type Room = {
  code: string;
  hostId: string;
  status: "waiting" | "playing" | "finished";
  players: Player[];
  game: TycoonState | null;
  wolfGame: WolfView | null;
  bauCuaGame: BauCuaView | null;
  lotoGame: LotoView | null;
};
type RoomError = { code: string };

const errorText: Record<string, string> = {
  invalid_name: "Tên cần từ 1 đến 24 ký tự.",
  invalid_code: "Mã phòng gồm 6 chữ cái hoặc số.",
  room_not_found: "Không tìm thấy phòng này.",
  room_full: "Phòng đã đủ người.",
  duplicate_player: "Tên này đang được dùng trong phòng.",
  invalid_message: "Tin nhắn trống hoặc dài quá 280 ký tự.",
  rate_limited: "Bạn nhắn hơi nhanh. Chờ một chút rồi thử lại.",
  already_in_room: "Bạn đang ở trong một phòng.",
  room_in_progress: "Ván đã bắt đầu; phòng không nhận thêm người.",
  not_host: "Chỉ chủ phòng mới có thể bắt đầu ván.",
  not_enough_players: "Cần ít nhất 2 người để bắt đầu ván.",
  game_not_active: "Ván này đã kết thúc.",
  not_your_turn: "Chưa đến lượt của bạn.",
  invalid_action: "Thao tác này không hợp lệ ở giai đoạn hiện tại.",
  not_a_property: "Không tìm thấy ô đất hợp lệ.",
  not_for_sale: "Ô đất này đã có chủ.",
  not_enough_coins: "Bạn chưa đủ điểm Đồng trong ván.",
  property_not_owned: "Bạn không sở hữu ô đất này.",
  set_incomplete: "Cần sở hữu đủ khu phố trước khi nâng cấp.",
  build_order: "Hãy xây đồng đều giữa các ô trong cùng khu phố.",
  max_houses: "Ô đất đã đạt giới hạn nâng cấp.",
  wrong_game: "Không tìm thấy ván phù hợp trong phòng.",
  invalid_target: "Mục tiêu không hợp lệ.",
  wrong_role: "Vai trò của bạn không thể thực hiện hành động này.",
  wrong_phase: "Hành động không hợp lệ trong giai đoạn này.",
  player_dead: "Người đã bị loại không thể hành động.",
  ability_used: "Bạn đã sử dụng kỹ năng này.",
  invalid_players: "Số người chơi không hợp lệ cho trò này.",
  invalid_random_source: "Không thể tạo kết quả ngẫu nhiên.",
  invalid_prediction: "Hãy chọn từ 1 đến 6 linh vật hợp lệ.",
  card_incomplete: "Bảng của bạn chưa đủ 15 số đã được gọi.",
  player_inactive: "Bạn đã rời khỏi ván này.",
  internal_error: "Có lỗi máy chủ. Hãy thử lại.",
};

export default function App() {
  const socket = useMemo<Socket>(() => io(import.meta.env.VITE_SERVER_URL || undefined, { autoConnect: false }), []);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [room, setRoom] = useState<Room | null>(null);
  const [selfId, setSelfId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [connected, setConnected] = useState(socket.connected);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => {
      setConnected(false);
      setRoom(null);
      setSelfId(null);
      setMessages([]);
      setError("Mất kết nối. Phòng tạm thời không được khôi phục; hãy nhập lại mã phòng nếu phòng còn mở.");
    };
    const onState = (payload: { room: Room; messages: Message[]; selfId: string | null }) => {
      setRoom(payload.room);
      setMessages(payload.messages);
      if (payload.selfId) setSelfId(payload.selfId);
    };
    const onMessage = (message: Message) => setMessages((current) => [...current, message]);
    const onError = ({ code: errorCode }: RoomError) => setError(errorText[errorCode] ?? "Không thể thực hiện thao tác.");

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("room:state", onState);
    socket.on("chat:message", onMessage);
    socket.on("room:error", onError);
    socket.connect();
    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("room:state", onState);
      socket.off("chat:message", onMessage);
      socket.off("room:error", onError);
      socket.disconnect();
    };
  }, [socket]);

  function enterRoom(event: FormEvent, action: "room:create" | "room:join") {
    event.preventDefault();
    setError("");
    setBusy(true);
    socket.timeout(5000).emit(action, {
      name,
      ...(action === "room:join" ? { code } : {}),
    }, (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      setBusy(false);
      if (timeoutError) setError("Máy chủ chưa phản hồi. Kiểm tra kết nối rồi thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Không thể vào phòng. Hãy thử lại.");
    });
  }

  function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim()) return;
    socket.emit("chat:send", { text: draft });
    setDraft("");
  }

  function startGame() {
    setError("");
    socket.timeout(5000).emit("game:start", (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      if (timeoutError) setError("Máy chủ chưa phản hồi. Hãy thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Không thể bắt đầu ván.");
    });
  }

  function sendGameAction(action: TycoonAction) {
    setError("");
    socket.timeout(5000).emit("game:action", { action }, (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      if (timeoutError) setError("Máy chủ chưa phản hồi. Hãy thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Thao tác không thành công.");
    });
  }

  function sendRoomMessage(text: string) {
    socket.emit("chat:send", { text });
  }

  function startWolfGame() {
    setError("");
    socket.timeout(5000).emit("wolf:start", (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      if (timeoutError) setError("Máy chủ chưa phản hồi. Hãy thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Không thể bắt đầu Ma Sói.");
    });
  }

  function sendWolfAction(action: { type: string; targetId: string | null }) {
    setError("");
    socket.timeout(5000).emit("wolf:action", { action }, (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      if (timeoutError) setError("Máy chủ chưa phản hồi. Hãy thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Hành động không thành công.");
    });
  }

  function sendWolfMessage(text: string) {
    socket.emit("wolf:chat", { text });
  }

  function startBauCuaGame() {
    setError("");
    socket.timeout(5000).emit("bau-cua:start", (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      if (timeoutError) setError("Máy chủ chưa phản hồi. Hãy thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Không thể bắt đầu Bầu Cua.");
    });
  }

  function submitBauCuaPrediction(symbols: BauCuaSymbol[]) {
    setError("");
    socket.timeout(5000).emit("bau-cua:predict", { symbols }, (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      if (timeoutError) setError("Máy chủ chưa phản hồi. Hãy thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Không thể cập nhật dự đoán.");
    });
  }

  function startLotoGame() {
    setError("");
    socket.timeout(5000).emit("loto:start", (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      if (timeoutError) setError("Máy chủ chưa phản hồi. Hãy thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Không thể bắt đầu Lô Tô.");
    });
  }

  function claimLotoWin() {
    setError("");
    socket.timeout(5000).emit("loto:claim", (timeoutError: Error | null, result?: { ok: boolean; code?: string }) => {
      if (timeoutError) setError("Máy chủ chưa phản hồi. Hãy thử lại.");
      else if (!result?.ok) setError(errorText[result?.code ?? ""] ?? "Máy chủ chưa xác nhận bảng thắng.");
    });
  }

  function leaveRoom() {
    socket.emit("room:leave");
    setRoom(null);
    setSelfId(null);
    setMessages([]);
    setError("");
  }

  return (
    <main className={`shell ${room?.status === "playing" || room?.status === "finished" ? "gameplay-shell" : ""}`}>
      <header className="topbar">
        <a className="brand" href="/" aria-label="Tết Party, sảnh chính">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /><i /><i /></span>
          <span>TẾT <b>PARTY</b></span>
        </a>
        <div className={`connection ${connected ? "online" : ""}`} aria-live="polite">
          <span className="connection-dot" />
          {connected ? "Đã kết nối" : "Đang kết nối"}
        </div>
      </header>

      {room?.game && room.status !== "waiting" ? (
        <TycoonGame
          code={room.code}
          game={room.game}
          selfId={selfId}
          messages={messages}
          error={error}
          onAction={sendGameAction}
          onMessage={sendRoomMessage}
          onLeave={leaveRoom}
        />
      ) : room?.wolfGame ? (
        <WolfGameView
          code={room.code}
          game={room.wolfGame}
          selfId={selfId}
          error={error}
          onAction={sendWolfAction}
          onMessage={sendWolfMessage}
          onLeave={leaveRoom}
        />
      ) : room?.bauCuaGame ? (
        <BauCuaGameView
          code={room.code}
          game={room.bauCuaGame}
          selfId={selfId}
          messages={messages}
          error={error}
          onPredict={submitBauCuaPrediction}
          onMessage={sendRoomMessage}
          onLeave={leaveRoom}
        />
      ) : room?.lotoGame ? (
        <LotoGameView
          code={room.code}
          game={room.lotoGame}
          selfId={selfId}
          messages={messages}
          error={error}
          onClaim={claimLotoWin}
          onMessage={sendRoomMessage}
          onLeave={leaveRoom}
        />
      ) : room ? (
        <section className="room-view" aria-labelledby="room-heading">
          <div className="room-head">
            <button className="back-button" onClick={leaveRoom}>← <span>Rời phòng</span></button>
            <div className="room-code"><small>MÃ PHÒNG</small><strong>{room.code}</strong></div>
          </div>
          <div className="room-content">
            <section className="players-panel panel">
              <p className="eyebrow">PHÒNG CHỜ</p>
              <h1 id="room-heading">Bạn bè đã đến</h1>
              <p className="muted">{room.players.length} người trong phòng · tối đa 20</p>
              <ul className="player-list">
                {room.players.map((player, index) => (
                  <li key={player.id}>
                    <span className={`avatar avatar-${index % 4}`} aria-hidden="true">{player.name.slice(0, 1).toLocaleUpperCase()}</span>
                    <span className="player-name">{player.name}{player.id === selfId ? <small> BẠN</small> : null}</span>
                    {player.id === room.hostId ? <span className="host-label">CHỦ PHÒNG</span> : null}
                  </li>
                ))}
              </ul>
              <div className="waiting-note">
                <span className="waiting-ring" aria-hidden="true" />
                <p>Chọn một trò chơi rồi mời bạn bè cùng chơi.<br /><b>Mọi người đã sẵn sàng thì bắt đầu ván.</b></p>
              </div>
              {room.hostId === selfId ? (
                <div className="start-game-options">
                  <button className="start-game-button" disabled={room.players.length < 2 || room.players.length > 6 || !connected} onClick={startGame}>
                    Cờ Tỷ Phú · {room.players.length < 2 ? "chờ thêm người" : room.players.length > 6 ? "tối đa 6 người" : "Bắt đầu"}
                    <span aria-hidden="true">→</span>
                  </button>
                  <button className="start-game-button wolf-start" disabled={room.players.length < 5 || room.players.length > 16 || !connected} onClick={startWolfGame}>
                    Ma Sói Standard · {room.players.length < 5 ? "cần ít nhất 5 người" : "Bắt đầu"}
                    <span aria-hidden="true">→</span>
                  </button>
                  <button className="start-game-button bau-start" disabled={room.players.length < 2 || room.players.length > 10 || !connected} onClick={startBauCuaGame}>
                    Bầu Cua · {room.players.length > 10 ? "tối đa 10 người" : "Bắt đầu"}
                    <span aria-hidden="true">→</span>
                  </button>
                  <button className="start-game-button loto-start" disabled={room.players.length < 2 || room.players.length > 20 || !connected} onClick={startLotoGame}>
                    Lô Tô · {room.players.length < 2 ? "chờ thêm người" : "Bắt đầu"}
                    <span aria-hidden="true">→</span>
                  </button>
                </div>
              ) : <p className="host-wait">Chờ chủ phòng bắt đầu ván.</p>}
            </section>
            <section className="chat-panel panel" aria-label="Chat trong phòng">
              <div className="chat-head"><h2>Trò chuyện</h2><span>{messages.length} tin</span></div>
              <ol className="messages" aria-live="polite">
                {messages.length === 0 ? <li className="empty-chat">Gửi lời chào đầu tiên cho cả phòng.</li> : null}
                {messages.map((message) => (
                  <li key={message.id} className={message.playerId === selfId ? "message mine" : "message"}>
                    <b>{message.playerName}</b><span>{message.text}</span>
                  </li>
                ))}
              </ol>
              <form className="chat-form" onSubmit={sendMessage}>
                <label className="sr-only" htmlFor="chat-message">Tin nhắn</label>
                <input id="chat-message" maxLength={280} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Nhắn gì đó..." />
                <button className="send-button" type="submit" disabled={!draft.trim() || !connected} aria-label="Gửi tin nhắn">Gửi</button>
              </form>
            </section>
          </div>
        </section>
      ) : (
        <section className="lobby" aria-labelledby="welcome-heading">
          <div className="hero">
            <div className="hero-copy">
              <p className="eyebrow">SẢNH BẠN BÈ</p>
              <h1 id="welcome-heading">Tết vui,<br /><em>chơi cùng nhau.</em></h1>
              <p className="hero-lead">Tạo phòng riêng, gửi mã cho bạn bè. Chọn Cờ Tỷ Phú, Ma Sói, Bầu Cua hoặc Lô Tô để chơi cùng nhau.</p>
              <div className="coin-note"><span className="coin" aria-hidden="true">Đ</span><span>Đồng chỉ là điểm ảo.<br /><b>Không cược, không nạp, không rút.</b></span></div>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="lantern lantern-one"><i /></div><div className="lantern lantern-two"><i /></div>
              <div className="fan"><i /><i /><i /><i /><i /><i /><span /></div>
              <div className="art-glow" />
              <div className="art-title">TẾT<br /><b>PARTY</b></div>
            </div>
          </div>
          <div className="room-tools">
            <form className="create-card" onSubmit={(event) => enterRoom(event, "room:create")}>
              <p className="eyebrow">BẮT ĐẦU</p>
              <h2>Tạo phòng mới</h2>
              <p className="muted">Tạo một mã phòng để gửi riêng cho bạn bè.</p>
              <label htmlFor="create-name">Tên hiển thị</label>
              <input id="create-name" maxLength={24} required value={name} onChange={(event) => setName(event.target.value)} placeholder="Ví dụ: Mai" autoComplete="nickname" />
              <button className="primary-button" disabled={!connected || busy}>{busy ? "Đang tạo..." : "Tạo phòng riêng"} <span aria-hidden="true">→</span></button>
            </form>
            <form className="join-card" onSubmit={(event) => enterRoom(event, "room:join")}>
              <p className="eyebrow">ĐÃ ĐƯỢC MỜI?</p>
              <h2>Vào phòng bạn bè</h2>
              <p className="muted">Nhập mã 6 ký tự được chia sẻ với bạn.</p>
              <label htmlFor="join-name">Tên hiển thị</label>
              <input id="join-name" maxLength={24} required value={name} onChange={(event) => setName(event.target.value)} placeholder="Tên của bạn" autoComplete="nickname" />
              <label htmlFor="room-code">Mã phòng</label>
              <input id="room-code" className="code-input" maxLength={6} minLength={6} required value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/gu, ""))} placeholder="ABC234" autoCapitalize="characters" />
              <button className="secondary-button" disabled={!connected || busy}>{busy ? "Đang vào..." : "Tham gia phòng"} <span aria-hidden="true">→</span></button>
            </form>
          </div>
          {error ? <p className="error-banner" role="alert">{error}</p> : null}
          <footer className="lobby-footer"><span>Đang xây dựng nền tảng chơi cùng bạn bè</span><span>Không có tiền thật · Không đặt cược</span></footer>
        </section>
      )}
      {error && room ? <p className="error-banner room-error" role="alert">{error}</p> : null}
    </main>
  );
}
