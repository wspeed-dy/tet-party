import React from "react";
import { TYCOON_BOARD, type TycoonAction, type TycoonState, type TycoonTile } from "../server/tycoon-engine";
import type { ChatMessage } from "../server/room-engine";
import "./tycoon.css";

type Props = {
  code: string;
  game: TycoonState;
  selfId: string | null;
  messages: ChatMessage[];
  error: string;
  onAction: (action: TycoonAction) => void;
  onMessage: (text: string) => void;
  onLeave: () => void;
};

const coordinates = [
  [7, 7],
  [6, 7], [5, 7], [4, 7], [3, 7], [2, 7],
  [1, 7],
  [1, 6], [1, 5], [1, 4], [1, 3], [1, 2],
  [1, 1],
  [2, 1], [3, 1], [4, 1], [5, 1], [6, 1],
  [7, 1],
  [7, 2], [7, 3], [7, 4], [7, 5], [7, 6],
] as const;

const actionLabel: Record<TycoonState["phase"], string> = {
  roll: "Tung xúc xắc để đi",
  buy: "Bạn có thể nhận quyền sở hữu ô này",
  manage: "Hoàn thành lượt khi bạn sẵn sàng",
  finished: "Ván chơi đã kết thúc",
};

function formatCoins(value: number) {
  return `${new Intl.NumberFormat("vi-VN").format(value)} Đ`;
}

function isOwned(player: TycoonState["players"][number], tileId: number) {
  return Object.hasOwn(player.properties, tileId);
}

export default function TycoonGame({
  code,
  game,
  selfId,
  messages,
  error,
  onAction,
  onMessage,
  onLeave,
}: Props) {
  const currentPlayer = game.players[game.turnIndex];
  const currentTile = game.pendingTileId === null ? null : TYCOON_BOARD[game.pendingTileId];
  const me = game.players.find(({ id }) => id === selfId);
  const canAct = Boolean(currentPlayer && currentPlayer.status === "active" && currentPlayer.id === selfId && game.phase !== "finished");
  const buildOptions = me
    ? TYCOON_BOARD.filter((tile): tile is Extract<TycoonTile, { kind: "property" }> =>
        tile.kind === "property"
        && isOwned(me, tile.id)
        && TYCOON_BOARD.filter((item) =>
          item.kind === "property" && item.group === tile.group,
        ).every((item) => isOwned(me, item.id))
        && me.properties[tile.id] < 4)
    : [];
  const [chatText, setChatText] = React.useState("");

  function submitChat(event: React.FormEvent) {
    event.preventDefault();
    const text = chatText.trim();
    if (!text) return;
    onMessage(text);
    setChatText("");
  }

  return (
    <main className="ty-game">
      <header className="ty-header">
        <button className="ty-back" onClick={onLeave}>← <span>Phòng</span></button>
        <div className="ty-title"><span>ĐIỂM ĐỒNG · KHÔNG CƯỢC</span><h1>Cờ Tỷ Phú Sài Gòn</h1></div>
        <div className="ty-code"><small>MÃ PHÒNG</small><b>{code}</b></div>
      </header>

      <div className="ty-layout">
        <aside className="ty-players">
          <div className="ty-section-heading"><span>NGƯỜI CHƠI</span><b>VÒNG {game.round}</b></div>
          {game.players.map((player, index) => (
            <article
              className={`ty-player-card ${player.id === currentPlayer?.id ? "is-current" : ""} ${player.status === "bankrupt" ? "is-out" : ""}`}
              key={player.id}
              style={{ "--player-color": player.color } as React.CSSProperties}
            >
              <span className="ty-avatar" aria-hidden="true">{player.name.slice(0, 1).toLocaleUpperCase()}</span>
              <span className="ty-player-info">
                <b>{player.name}{player.id === selfId ? " · Bạn" : ""}</b>
                <small>{player.status === "bankrupt" ? "Đã rời ván" : formatCoins(player.coins)}</small>
              </span>
              {index === 0 ? <span className="ty-first-turn" aria-label="Đi trước">01</span> : null}
            </article>
          ))}
          <div className="ty-rules-note">
            <span className="ty-rule-mark">Đ</span>
            <p>Điểm Đồng chỉ dùng trong ván này; không nạp, đổi hoặc chuyển thành tiền thật.</p>
          </div>
        </aside>

        <section className="ty-board-area" aria-label="Bàn cờ Sài Gòn">
          <div className="ty-board">
            {TYCOON_BOARD.map((tile) => {
              const [column, row] = coordinates[tile.id];
              const owner = game.players.find((player) => player.status === "active" && isOwned(player, tile.id));
              const here = game.players.some((player) => player.status === "active" && player.position === tile.id);
              const isVertical = column === 1 || column === 7;
              return (
                <div
                  className={`ty-tile tile-${tile.kind} ${isVertical ? "tile-vertical" : ""} ${owner ? "tile-owned" : ""} ${here ? "tile-occupied" : ""} ${currentTile?.id === tile.id ? "tile-pending" : ""}`}
                  key={tile.id}
                  style={{
                    gridColumn: column,
                    gridRow: row,
                    "--tile-group": tile.kind === "property" ? `var(--group-${tile.group})` : "transparent",
                    "--owner-color": owner?.color ?? "transparent",
                  } as React.CSSProperties}
                >
                  {tile.kind === "property" ? <span className="ty-property-band" /> : null}
                  <span className="ty-tile-mark" aria-hidden="true">
                    {tile.kind === "property" ? "ĐẤT" : tile.kind === "event" ? "PHỐ" : tile.kind === "tax" ? "PHÍ" : tile.kind === "start" ? "ĐI" : tile.kind === "jail" ? "GHÉ" : tile.kind === "go_to_jail" ? "TẠM" : "NGHỈ"}
                  </span>
                  <b className="ty-tile-name">{tile.name}</b>
                  {tile.kind === "property" ? <small>{formatCoins(tile.price)}</small> : tile.kind === "tax" ? <small>−{formatCoins(tile.amount)}</small> : null}
                  {owner ? <span className="ty-owner-dot" aria-label={`Chủ sở hữu: ${owner.name}`} /> : null}
                  {tile.kind === "property" && owner && owner.properties[tile.id] > 0
                    ? <span className="ty-houses" aria-label={`${owner.properties[tile.id]} nhà`}>{"⌂".repeat(owner.properties[tile.id])}</span>
                    : null}
                  {game.players.filter((player) => player.status === "active" && player.position === tile.id).length > 0 ? (
                    <span className="ty-tokens">
                      {game.players.filter((player) => player.status === "active" && player.position === tile.id).map((player) => (
                        <i key={player.id} title={player.name} style={{ "--token-color": player.color } as React.CSSProperties}>{player.name.slice(0, 1).toLocaleUpperCase()}</i>
                      ))}
                    </span>
                  ) : null}
                </div>
              );
            })}

            <div className="ty-center">
              <div className="ty-center-pattern" />
              <span className="ty-center-kicker">THÀNH PHỐ HỒ CHÍ MINH</span>
              <div className="ty-center-emblem" aria-hidden="true"><span>Đ</span></div>
              <h2>CỜ TỶ PHÚ<br /><em>SÀI GÒN</em></h2>
              <p>{actionLabel[game.phase]}</p>
              <div className="ty-dice" aria-live="polite">
                {game.lastRoll
                  ? game.lastRoll.map((die, index) => <span className="ty-die" key={`${game.lastRoll?.join("-")}-${index}`}>{die}</span>)
                  : <span className="ty-dice-placeholder">LƯỢT CỦA {currentPlayer?.name?.toLocaleUpperCase() ?? "—"}</span>}
              </div>
              <ol className="ty-history" aria-label="Diễn biến gần đây">
                {game.logs.slice(-3).reverse().map((entry) => <li key={entry.id}>{entry.text}</li>)}
              </ol>
            </div>
          </div>
        </section>

        <aside className="ty-side">
          <section className="ty-action-panel" aria-live="polite">
            <span className="ty-section-heading">LƯỢT HIỆN TẠI</span>
            <h2>{currentPlayer?.name ?? "Ván đã xong"}</h2>
            <p>{actionLabel[game.phase]}</p>
            {currentTile?.kind === "property" ? (
              <div className="ty-offer">
                <small>QUYỀN SỞ HỮU ĐỊA ĐIỂM</small>
                <b>{currentTile.name}</b>
                <span>Giá {formatCoins(currentTile.price)}</span>
              </div>
            ) : null}
            <div className="ty-actions">
              {canAct && game.phase === "roll" ? <button className="ty-button ty-primary" onClick={() => onAction({ type: "roll" })}>Tung xúc xắc <span>↗</span></button> : null}
              {canAct && game.phase === "buy" ? (
                <>
                  <button className="ty-button ty-primary" onClick={() => onAction({ type: "buy" })}>Nhận sở hữu <span>→</span></button>
                  <button className="ty-button ty-subtle" onClick={() => onAction({ type: "pass" })}>Để trống lượt này</button>
                </>
              ) : null}
              {canAct && game.phase === "manage" ? (
                <>
                  {buildOptions.map((tile) => (
                    <button className="ty-button ty-subtle" key={tile.id} onClick={() => onAction({ type: "build", tileId: tile.id })}>
                      Nâng cấp {tile.name} · {formatCoins(tile.buildCost)}
                    </button>
                  ))}
                  <button className="ty-button ty-primary" onClick={() => onAction({ type: "end_turn" })}>Kết thúc lượt <span>→</span></button>
                </>
              ) : null}
              {game.phase === "finished" ? (
                <div className="ty-winner">
                  <span>VÁN ĐÃ KẾT THÚC</span>
                  <b>{game.players.find(({ id }) => id === game.winnerId)?.name ?? "Không có người thắng"}</b>
                </div>
              ) : null}
              {!canAct && game.phase !== "finished" ? <div className="ty-waiting">Đang chờ lượt của {currentPlayer?.name}…</div> : null}
            </div>
            {error ? <p className="ty-error" role="alert">{error}</p> : null}
          </section>

          <section className="ty-chat">
            <div className="ty-chat-heading"><b>TRÒ CHUYỆN</b><span>{messages.length} tin</span></div>
            <ol>
              {messages.slice(-20).map((message) => (
                <li key={message.id}><b>{message.playerName}</b><span>{message.text}</span></li>
              ))}
              {messages.length === 0 ? <li className="ty-chat-empty">Chưa có tin nhắn.</li> : null}
            </ol>
            <form onSubmit={submitChat}>
              <label className="sr-only" htmlFor="ty-chat-input">Tin nhắn</label>
              <input id="ty-chat-input" maxLength={280} value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder="Nhắn trong phòng..." />
              <button type="submit" disabled={!chatText.trim()}>Gửi</button>
            </form>
          </section>
        </aside>
      </div>
    </main>
  );
}
