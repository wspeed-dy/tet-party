import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BAU_CUA_CHOOSE_MS,
  BAU_CUA_ROUND_COUNT,
  BAU_CUA_SYMBOLS,
  type BauCuaSymbol,
} from "../server/bau-cua-engine";
import type { ChatMessage } from "../server/room-engine";
import type { BauCuaView } from "./bau-cua-types";
import "./bau-cua.css";

const symbolInfo: Record<BauCuaSymbol, { name: string; mark: string; color: string }> = {
  "bầu": { name: "Bầu", mark: "BẦU", color: "#5b9b64" },
  "cua": { name: "Cua", mark: "CUA", color: "#c64d43" },
  "tôm": { name: "Tôm", mark: "TÔM", color: "#df8452" },
  "cá": { name: "Cá", mark: "CÁ", color: "#4888a6" },
  "gà": { name: "Gà", mark: "GÀ", color: "#d19e42" },
  "nai": { name: "Nai", mark: "NAI", color: "#8e6e9a" },
};

type Props = {
  code: string;
  game: BauCuaView;
  selfId: string | null;
  messages: ChatMessage[];
  error: string;
  onPredict: (symbols: BauCuaSymbol[]) => void;
  onMessage: (text: string) => void;
  onLeave: () => void;
};

function useRemaining(deadline: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

function AnimalSeal({ symbol, large = false }: { symbol: BauCuaSymbol; large?: boolean }) {
  const info = symbolInfo[symbol];
  return (
    <span className={`bau-seal ${large ? "seal-large" : ""}`} style={{ "--seal-color": info.color } as React.CSSProperties} aria-label={info.name}>
      <svg viewBox="0 0 64 64" role="img" aria-hidden="true">
        <circle cx="32" cy="32" r="28" className="seal-ring" />
        {symbol === "bầu" ? <><path d="M32 13c-7 0-11 7-11 14 0 9 5 17 11 22 6-5 11-13 11-22 0-7-4-14-11-14Z" /><path d="M32 14c-3-7 1-10 7-10M31 19c-4-4-8-4-11-2M32 24c4-5 8-5 11-2" /><circle cx="27" cy="29" r="2" /><circle cx="37" cy="29" r="2" /></> : null}
        {symbol === "cua" ? <><path d="M20 31c-7-10-12-7-11-2l8 9M44 31c7-10 12-7 11-2l-8 9M21 36c0-8 5-12 11-12s11 4 11 12c0 8-5 12-11 12s-11-4-11-12Z" /><path d="m23 44-7 7m13-3-3 7m15-11 7 7m-13-3 3 7" /><circle cx="27" cy="34" r="1.8" /><circle cx="37" cy="34" r="1.8" /></> : null}
        {symbol === "tôm" ? <><path d="M17 33c3-10 12-16 22-12 8 3 10 12 4 17-6 6-16 6-23 0" /><path d="m17 33-7-7 1 11-5 7 11-2m24-22 7-6m-2 10 9-5M21 25l-4-7m11 2-1-8m3 32 4 8m5-11 7 6" /><circle cx="40" cy="27" r="1.8" /></> : null}
        {symbol === "cá" ? <><path d="M13 32c7-10 16-14 27-9l11 9-11 9c-11 5-20 1-27-9Z" /><path d="m14 32-7-8v16l7-8Zm14-8 7 8-7 8" /><circle cx="42" cy="29" r="1.8" /></> : null}
        {symbol === "gà" ? <><path d="M24 25c-8 5-9 17-1 22 8 5 19 1 20-8 1-6-3-10-7-14" /><path d="m27 24-2-8 7 5 5-7 2 10m3 6 10-2-8 8m-19 18-2 7m11-7 2 7" /><circle cx="38" cy="29" r="1.8" /></> : null}
        {symbol === "nai" ? <><path d="M24 27c-7 4-8 14-4 20l-4 6m14-25c-4 6-4 14 0 20l-2 7m8-27c7 4 8 14 4 20l4 6m-14-26c4 6 4 14 0 20l2 7" /><path d="M25 25c-5-7-12-7-14-13m14 13c-6-3-7-8-6-14m6 14c-1-6 2-10 6-14m14 14c5-7 12-7 14-13m-14 13c6-3 7-8 6-14m-6 14c1-6-2-10-6-14" /><circle cx="27" cy="35" r="1.8" /><circle cx="37" cy="35" r="1.8" /></> : null}
      </svg>
      <b>{info.mark}</b>
    </span>
  );
}

export default function BauCuaGameView({ code, game, selfId, messages, error, onPredict, onMessage, onLeave }: Props) {
  const [chatText, setChatText] = useState("");
  const remaining = useRemaining(game.deadline);
  const isPicking = game.phase === "choose";
  const canPick = isPicking && game.deadline > Date.now();
  const currentRound = game.history.at(-1);
  const myScore = game.players.find(({ id }) => id === selfId)?.points ?? 0;
  const sortedPlayers = useMemo(() => [...game.players].sort((a, b) => b.points - a.points), [game.players]);
  const hitsBySymbol = useMemo(() => {
    const counts = new Map<BauCuaSymbol, number>();
    for (const symbol of game.results ?? []) counts.set(symbol, (counts.get(symbol) ?? 0) + 1);
    return counts;
  }, [game.results]);

  function togglePrediction(symbol: BauCuaSymbol) {
    const next = game.myPredictions.includes(symbol)
      ? game.myPredictions.filter((item) => item !== symbol)
      : [...game.myPredictions, symbol];
    if (next.length > 0) onPredict(next);
  }

  function submitChat(event: FormEvent) {
    event.preventDefault();
    const text = chatText.trim();
    if (!text) return;
    onMessage(text);
    setChatText("");
  }

  const phaseLabel = game.phase === "choose" ? "CHỌN LINH VẬT" : game.phase === "reveal" ? "MỞ KẾT QUẢ" : "KẾT THÚC VÁN";

  return (
    <main className="bau-game">
      <header className="bau-header">
        <button className="bau-back" onClick={onLeave}>← <span>Phòng</span></button>
        <div className="bau-title"><span>TẾT PARTY · TRÒ CHƠI DÂN GIAN</span><h1>Bầu Cua</h1></div>
        <div className="bau-code"><small>MÃ PHÒNG</small><b>{code}</b></div>
      </header>

      <div className="bau-layout">
        <aside className="bau-score-panel">
          <div className="bau-score-heading"><span>BẢNG ĐIỂM</span><b>VÒNG {Math.min(game.round, BAU_CUA_ROUND_COUNT)}/{BAU_CUA_ROUND_COUNT}</b></div>
          <p className="bau-score-total">Điểm Đồng ảo <strong>{new Intl.NumberFormat("vi-VN").format(myScore)}</strong></p>
          <ol className="bau-player-list">
            {sortedPlayers.map((player, index) => (
              <li key={player.id} className={player.id === selfId ? "is-self" : ""}>
                <i className={`bau-rank rank-${index}`} />
                <span className="bau-player-avatar">{player.name.slice(0, 1).toLocaleUpperCase()}</span>
                <span className="bau-player-name">{player.name}{player.id === selfId ? <small> · BẠN</small> : null}</span>
                <b>{new Intl.NumberFormat("vi-VN").format(player.points)}</b>
              </li>
            ))}
          </ol>
          <p className="bau-no-wager">Dự đoán miễn phí · Không đặt cược</p>
        </aside>

        <section className={`bau-table phase-${game.phase}`} aria-label="Bàn Bầu Cua">
          <div className="bau-table-rim">
            <div className="bau-cloth">
              <span className="cloth-stitch stitch-one" /><span className="cloth-stitch stitch-two" />
              <div className="bau-table-heading"><span>ĐOÁN LINH VẬT · TÍCH LŨY ĐỒNG</span><h2>{phaseLabel}</h2></div>
              <div className="bau-chosen-row">
                {BAU_CUA_SYMBOLS.map((symbol) => {
                  const selected = game.myPredictions.includes(symbol);
                  const hitCount = hitsBySymbol.get(symbol) ?? 0;
                  return (
                    <button
                      className={`bau-choice ${selected ? "is-selected" : ""} ${hitCount > 0 ? "is-hit" : ""}`}
                      key={symbol}
                      disabled={!canPick}
                      onClick={() => togglePrediction(symbol)}
                      aria-pressed={selected}
                    >
                      <AnimalSeal symbol={symbol} />
                      <b>{symbolInfo[symbol].name}</b>
                      {hitCount > 0 ? <small>TRÚNG ×{hitCount}</small> : selected ? <small>ĐÃ CHỌN</small> : <small>CHỌN</small>}
                    </button>
                  );
                })}
              </div>
              <div className={`bau-reveal ${game.phase === "reveal" ? "is-open" : ""}`} aria-live="polite">
                {game.results ? (
                  <>
                    <div className="bau-lid"><span>QUẺ LINH VẬT</span></div>
                    <div className="bau-dice">
                      {game.results.map((symbol, index) => <div className="bau-die" key={`${game.round}-${index}`}><AnimalSeal symbol={symbol} large /></div>)}
                    </div>
                  </>
                ) : (
                  <div className="bau-covered"><span className="bowl-emblem">BẦU<br />CUA</span><b>{isPicking ? "Chén đã sẵn sàng" : "Ván đã hoàn tất"}</b></div>
                )}
              </div>
              <div className="bau-round-footer">
                <span>{game.phase === "choose" ? `CÒN ${remaining} GIÂY` : game.phase === "reveal" ? `VÒNG ${game.round} · KẾT QUẢ` : "CẢM ƠN ĐÃ CHƠI"}</span>
                <span>{isPicking ? `${game.myPredictions.length} linh vật đã chọn` : currentRound ? `+${currentRound.pointsByPlayer[selfId ?? ""] ?? 0} Đ vòng này` : "Chọn ít nhất 1 linh vật"}</span>
              </div>
              {error ? <p className="bau-error" role="alert">{error}</p> : null}
            </div>
          </div>
        </section>

        <aside className="bau-side">
          <section className="bau-round-card">
            <div className="bau-round-count"><span>VÒNG</span><b>{Math.min(game.round, BAU_CUA_ROUND_COUNT)}<small>/{BAU_CUA_ROUND_COUNT}</small></b></div>
            <div className="bau-round-copy"><span>{phaseLabel}</span><p>{game.phase === "choose" ? "Chọn một hoặc nhiều linh vật. Dự đoán đúng nhận điểm thưởng, không mất điểm khi sai." : game.phase === "reveal" ? "Kết quả và điểm vòng vừa rồi do máy chủ xác nhận." : "Ván đã kết thúc. Xem bảng điểm cuối ván."}</p></div>
            {game.phase !== "finished" ? <div className="bau-countdown"><span style={{ "--remaining": game.phase === "choose" ? remaining / (BAU_CUA_CHOOSE_MS / 1000) : remaining / 5 } as React.CSSProperties} /><b>{remaining}s</b></div> : null}
          </section>
          <section className="bau-history">
            <div className="bau-panel-title"><b>LỊCH SỬ KẾT QUẢ</b><span>{game.history.length} vòng</span></div>
            <ol>
              {game.history.slice(-5).reverse().map((entry) => (
                <li key={entry.round}>
                  <b>Vòng {entry.round}</b>
                  <span>{entry.results.map((symbol, index) => <AnimalSeal key={index} symbol={symbol} />)}</span>
                  <small>+{entry.pointsByPlayer[selfId ?? ""] ?? 0} Đ</small>
                </li>
              ))}
              {game.history.length === 0 ? <li className="bau-empty-history">Kết quả sẽ xuất hiện sau vòng đầu.</li> : null}
            </ol>
          </section>
          <section className="bau-chat">
            <div className="bau-panel-title"><b>TRÒ CHUYỆN</b><span>{messages.length}</span></div>
            <ol>
              {messages.slice(-12).map((message) => <li key={message.id}><b>{message.playerName}</b><span>{message.text}</span></li>)}
              {messages.length === 0 ? <li className="bau-empty-history">Chào nhau trong lúc chờ kết quả.</li> : null}
            </ol>
            <form onSubmit={submitChat}>
              <label className="sr-only" htmlFor="bau-chat-input">Tin nhắn</label>
              <input id="bau-chat-input" maxLength={280} value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Nhắn trong phòng..." />
              <button type="submit" disabled={!chatText.trim()}>Gửi</button>
            </form>
          </section>
        </aside>
      </div>
    </main>
  );
}
