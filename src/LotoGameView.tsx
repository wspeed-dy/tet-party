import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ChatMessage } from "../server/room-engine";
import type { LotoView } from "./loto-types";
import "./loto.css";

type Props = {
  code: string;
  game: LotoView;
  selfId: string | null;
  messages: ChatMessage[];
  error: string;
  onClaim: () => void;
  onMessage: (text: string) => void;
  onLeave: () => void;
};

function useSeconds(deadline: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export default function LotoGameView({ code, game, selfId, messages, error, onClaim, onMessage, onLeave }: Props) {
  const [chatText, setChatText] = useState("");
  const seconds = useSeconds(game.deadline);
  const called = useMemo(() => new Set(game.calls), [game.calls]);
  const complete = game.myCard.length === 3 && game.myCard.flat().every((number) => number === null || called.has(number));
  const winner = game.players.find(({ id }) => id === game.winnerId);
  const activePlayers = game.players.filter(({ active }) => active);

  function submitChat(event: FormEvent) {
    event.preventDefault();
    const text = chatText.trim();
    if (!text) return;
    onMessage(text);
    setChatText("");
  }

  return (
    <main className="loto-game">
      <header className="loto-header">
        <button className="loto-back" onClick={onLeave}>← <span>Phòng</span></button>
        <div className="loto-title"><span>TẾT PARTY · LÔ TÔ VUI BẠN BÈ</span><h1>Lô Tô</h1></div>
        <div className="loto-room"><small>MÃ PHÒNG</small><b>{code}</b></div>
      </header>
      <div className="loto-layout">
        <section className="loto-stage" aria-label="Máy gọi số lô tô">
          <div className="loto-stage-heading">
            <span>{game.phase === "finished" ? "VÁN ĐÃ KẾT THÚC" : "MÁY GỌI SỐ · TỰ ĐỘNG"}</span>
            <h2>{game.phase === "finished" ? (winner ? `${winner.name} thắng!` : "Cảm ơn đã chơi") : "Cùng dò số nào!"}</h2>
          </div>
          <div key={game.latestCall ?? "ready"} className={`loto-ball ${game.latestCall ? "has-number" : ""}`} aria-live="polite">
            <span>{game.latestCall ? `SỐ ${game.latestCall}` : "SẴN SÀNG"}</span>
            <b>{game.latestCall ?? "90"}</b>
          </div>
          <div className="loto-call-info">
            <span>{game.phase === "calling" ? `GỌI ${game.calls.length}/90` : `${game.calls.length} số đã gọi`}</span>
            {game.phase === "calling" ? <b>Số tiếp theo sau {seconds}s</b> : <b>Không cược · Không mất Đồng</b>}
          </div>
          {game.phase === "calling" && complete ? (
            <button className="loto-claim" onClick={onClaim}>Hô LÔ TÔ! <span>Kiểm tra bảng thắng</span></button>
          ) : game.phase === "calling" ? (
            <p className="loto-hint">Dò bảng của bạn. Hoàn thành đủ 15 số rồi bấm “Hô Lô Tô”.</p>
          ) : null}
          {error ? <p className="loto-error" role="alert">{error}</p> : null}
          <section className="loto-calls">
            <div className="loto-section-heading"><b>CÁC SỐ ĐÃ GỌI</b><span>{game.calls.length} số</span></div>
            <div className="loto-call-list" aria-label="Danh sách số đã gọi">
              {game.calls.slice(-18).reverse().map((number, index) => (
                <span className={index === 0 ? "latest" : ""} key={number}>{number}</span>
              ))}
              {game.calls.length === 0 ? <p>Máy sẽ gọi số đầu tiên sau ít giây.</p> : null}
            </div>
          </section>
        </section>

        <aside className="loto-sidebar">
          <section className="loto-card-panel">
            <div className="loto-section-heading"><b>BẢNG SỐ CỦA BẠN</b><span>15 số · riêng tư</span></div>
            <div className="loto-board" role="grid" aria-label="Bảng lô tô cá nhân 3 hàng 9 cột">
              {game.myCard.flatMap((row, rowIndex) => row.map((number, columnIndex) => (
                <div
                  className={`loto-cell ${number === null ? "empty" : ""} ${number !== null && called.has(number) ? "marked" : ""}`}
                  role="gridcell"
                  aria-label={number === null ? "Ô trống" : `${number}${called.has(number) ? ", đã gọi" : ""}`}
                  key={`${rowIndex}-${columnIndex}`}
                >
                  {number === null ? "" : number}
                </div>
              )))}
            </div>
            <p className="loto-card-note">{complete ? "Đã đủ số! Hãy hô Lô Tô để máy chủ xác nhận." : "Ô sáng là số máy chủ đã gọi."}</p>
          </section>
          <section className="loto-players">
            <div className="loto-section-heading"><b>NGƯỜI CHƠI</b><span>{activePlayers.length} đang chơi</span></div>
            <ul>{game.players.map((player) => (
              <li key={player.id} className={`${player.id === selfId ? "self" : ""} ${player.active ? "" : "inactive"}`}>
                <span>{player.name.slice(0, 1).toLocaleUpperCase()}</span>
                <b>{player.name}{player.id === selfId ? " · BẠN" : ""}</b>
                {!player.active ? <small>ĐÃ RỜI</small> : null}
              </li>
            ))}</ul>
          </section>
          <section className="loto-chat">
            <div className="loto-section-heading"><b>TRÒ CHUYỆN</b><span>{messages.length}</span></div>
            <ol>
              {messages.slice(-10).map((message) => <li key={message.id}><b>{message.playerName}</b><span>{message.text}</span></li>)}
              {messages.length === 0 ? <li className="loto-empty">Cổ vũ bạn bè khi dò số nhé!</li> : null}
            </ol>
            <form onSubmit={submitChat}>
              <label className="sr-only" htmlFor="loto-chat-input">Tin nhắn</label>
              <input id="loto-chat-input" maxLength={280} value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Nhắn trong phòng..." />
              <button type="submit" disabled={!chatText.trim()}>Gửi</button>
            </form>
          </section>
        </aside>
      </div>
    </main>
  );
}
