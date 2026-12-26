import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { WolfRole } from "../server/wolf-engine";
import type { WolfView } from "./wolf-types";
import "./wolf-game.css";

type Props = {
  code: string;
  game: WolfView;
  selfId: string | null;
  error: string;
  onAction: (action: { type: string; targetId: string | null }) => void;
  onMessage: (text: string) => void;
  onLeave: () => void;
};

const roleNames: Record<WolfRole, string> = {
  villager: "Dân làng",
  seer: "Tiên tri",
  guard: "Bảo vệ",
  witch: "Phù thủy",
  hunter: "Thợ săn",
  wolf: "Sói",
};

const phaseNames = {
  night: "ĐÊM",
  discussion: "THẢO LUẬN",
  vote: "BỎ PHIẾU",
  finished: "KẾT THÚC",
} as const;

const roleDescriptions: Record<WolfRole, string> = {
  villager: "Thảo luận ban ngày, tìm Sói và bỏ phiếu loại Sói.",
  seer: "Mỗi đêm kiểm tra một người. Kết quả chỉ bạn nhìn thấy.",
  guard: "Mỗi đêm bảo vệ một người khỏi Sói. Không bảo vệ cùng người hai đêm liền.",
  witch: "Một bình cứu người bị Sói tấn công và một bình độc dùng mỗi bình tối đa một lần.",
  hunter: "Bạn thuộc phe Dân. Vai trò được lộ khi bạn bị loại.",
  wolf: "Ban đêm chọn mục tiêu cùng phe Sói. Ban ngày hòa vào thảo luận.",
};

function phaseDuration(phase: WolfView["phase"]) {
  if (phase === "night") return 30_000;
  if (phase === "discussion") return 120_000;
  if (phase === "vote") return 30_000;
  return 1;
}

function formatRole(role: string | null) {
  return role && role in roleNames ? roleNames[role as WolfRole] : "Vai trò bí mật";
}

export default function WolfGameView({ code, game, selfId, error, onAction, onMessage, onLeave }: Props) {
  const [chatText, setChatText] = useState("");
  const [now, setNow] = useState(Date.now());
  const activePlayers = useMemo(() => game.players.filter(({ alive }) => alive), [game.players]);
  const candidates = activePlayers.filter(({ id }) => id !== selfId);
  const remaining = Math.max(0, Math.ceil((game.deadline - now) / 1000));
  const progress = game.phase === "finished" ? 0 : Math.max(0, Math.min(1, (game.deadline - now) / phaseDuration(game.phase)));
  const seerResult = selfId ? game.seerChecks[selfId] : undefined;
  const nightAction = game.phase !== "night" ? null
    : game.myRole === "wolf" ? "wolf_kill"
      : game.myRole === "seer" ? "seer_check"
        : game.myRole === "guard" ? "guard_protect"
          : null;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  function submitMessage(event: FormEvent) {
    event.preventDefault();
    const text = chatText.trim();
    if (!text) return;
    onMessage(text);
    setChatText("");
  }

  function choose(action: string, targetId: string | null) {
    onAction({ type: action, targetId });
  }

  return (
    <main className="wolf-room">
      <header className="wolf-header">
        <button className="wolf-back" onClick={onLeave}>← <span>Phòng</span></button>
        <div className="wolf-brand"><span>MA SÓI</span><small>STANDARD · MÃ {code}</small></div>
        <div className="wolf-phase-indicator"><i className={`phase-dot ${game.phase}`} />{phaseNames[game.phase]}</div>
      </header>

      <div className={`wolf-layout ${game.phase === "night" ? "is-night" : ""}`}>
        <section className="wolf-stage" aria-label="Dân làng">
          <div className="wolf-village-art" aria-hidden="true">
            <span className="wolf-moon" />
            <span className="village-roof roof-one" /><span className="village-roof roof-two" />
            <span className="village-house house-one" /><span className="village-house house-two" />
            <span className="village-lantern"><i /></span>
          </div>
          <div className="wolf-day-label">
            <span>NGÀY {game.day}</span>
            <div className="wolf-clock" style={{ "--progress": progress } as React.CSSProperties}><b>{remaining}</b></div>
          </div>
          <div className="wolf-seat-grid">
            {game.players.map((player, index) => {
              const seerKnows = game.myRole === "seer" && game.seerChecks[player.id] !== undefined;
              return (
                <article className={`wolf-seat ${player.alive ? "" : "is-dead"} ${player.id === selfId ? "is-me" : ""}`} key={player.id}>
                  <span className={`wolf-avatar avatar-${index % 6}`} aria-hidden="true">{player.name.slice(0, 1).toLocaleUpperCase()}</span>
                  <b>{player.name}{player.id === selfId ? " · Bạn" : ""}</b>
                  <span className="wolf-seat-status">{!player.alive ? "Đã bị loại" : seerKnows ? game.seerChecks[player.id] ? "Sói" : "Không phải Sói" : player.role ? formatRole(player.role) : "Còn sống"}</span>
                  {!player.alive && player.role ? <small>{formatRole(player.role)}</small> : null}
                </article>
              );
            })}
          </div>
          <div className="wolf-announcement" aria-live="polite">
            <span>{game.phase === "finished" ? game.winner === "village" ? "DÂN LÀNG CHIẾN THẮNG" : "PHE SÓI CHIẾN THẮNG" : phaseNames[game.phase]}</span>
            <p>{game.log.at(-1)}</p>
          </div>
        </section>

        <aside className="wolf-side">
          <section className="wolf-role-card">
            <span className="wolf-section-label">VAI TRÒ CỦA BẠN</span>
            <div className={`wolf-role-art role-${game.myRole ?? "unknown"}`} aria-hidden="true">
              <span>{game.myRole === "wolf" ? "S" : game.myRole === "seer" ? "T" : game.myRole === "guard" ? "B" : game.myRole === "witch" ? "P" : game.myRole === "hunter" ? "H" : "D"}</span>
            </div>
            <h1>{formatRole(game.myRole)}</h1>
            <p>{game.myRole ? roleDescriptions[game.myRole as WolfRole] : "Đang tải vai bí mật."}</p>
            {seerResult !== undefined ? <div className="seer-result">Kết quả đêm gần nhất: <b>{seerResult ? "Phe Sói" : "Không phải Sói"}</b></div> : null}
            {game.myRole === "witch" && game.witchVictimId ? <div className="seer-result">Sói nhắm vào: <b>{game.players.find(({ id }) => id === game.witchVictimId)?.name}</b></div> : null}
            {game.myRole === "witch" ? <div className="witch-status">Bình cứu: {game.myAbilities.heal ? "còn" : "đã dùng"} · Bình độc: {game.myAbilities.poison ? "còn" : "đã dùng"}</div> : null}
          </section>

          <section className="wolf-action-card" aria-live="polite">
            <span className="wolf-section-label">{game.phase === "night" ? "HÀNH ĐỘNG BÍ MẬT" : game.phase === "vote" ? "CHỌN MỘT NGƯỜI" : "TRẠNG THÁI"}</span>
            <h2>{game.phase === "night" ? "Đêm xuống" : game.phase === "discussion" ? "Thảo luận" : game.phase === "vote" ? "Bỏ phiếu" : "Ván đã kết thúc"}</h2>
            <p>{game.phase === "discussion" ? "Trao đổi cùng dân làng trước khi hết giờ." : game.phase === "vote" ? "Mỗi người một phiếu. Kết quả được xử lý khi hết giờ." : game.phase === "night" ? "Chọn một mục tiêu hợp lệ. Hành động chỉ server và đúng vai được xử lý." : "Có thể xem lại nhật ký bên dưới."}</p>
            <div className="wolf-targets">
              {nightAction ? candidates.map((player) => (
                <button key={player.id} onClick={() => choose(nightAction, player.id)}>
                  <span>{player.name}</span><small>{game.myRole === "wolf" && game.wolfTargets?.targetId === player.id ? "Đang được chọn" : "Chọn"}</small>
                </button>
              )) : null}
              {game.phase === "night" && game.myRole === "witch" ? (
                <>
                  {game.myAbilities.heal && game.witchVictimId ? <button onClick={() => choose("witch_heal", game.witchVictimId)}><span>Cứu {game.players.find(({ id }) => id === game.witchVictimId)?.name}</span><small>Cứu</small></button> : null}
                  {game.myAbilities.poison ? candidates.map((player) => <button key={player.id} onClick={() => choose("witch_poison", player.id)}><span>Độc · {player.name}</span><small>Chọn</small></button>) : null}
                </>
              ) : null}
              {game.phase === "night" && !nightAction && game.myRole !== "witch" ? <div className="wolf-wait-note">Chờ các vai ban đêm hoàn tất hành động.</div> : null}
              {game.phase === "discussion" ? <div className="wolf-wait-note">Dùng kênh chat công khai để thảo luận.</div> : null}
              {game.phase === "vote" ? candidates.map((player) => <button key={player.id} onClick={() => choose("vote", player.id)}><span>{player.name}</span><small>{game.myVote === player.id ? "Đã bỏ phiếu" : "Bỏ phiếu"}</small></button>) : null}
              {game.phase === "finished" ? <div className="wolf-winner">{game.winner === "village" ? "Phe Dân thắng" : game.winner === "wolves" ? "Phe Sói thắng" : "Ván kết thúc"}</div> : null}
              {error ? <p className="wolf-error" role="alert">{error}</p> : null}
            </div>
          </section>

          <section className="wolf-chat-panel">
            <div className="wolf-chat-head"><b>{game.phase === "night" ? game.myRole === "wolf" ? "TRÒ CHUYỆN PHE SÓI" : "ĐÊM YÊN LẶNG" : "TRÒ CHUYỆN DÂN LÀNG"}</b><span>{game.chat.length}</span></div>
            <ol>
              {game.chat.map((message) => <li className={message.playerId === selfId ? "wolf-chat-mine" : ""} key={message.id}><b>{message.playerName}</b><span>{message.text}</span></li>)}
              {game.chat.length === 0 ? <li className="wolf-chat-empty">{game.phase === "night" && game.myRole !== "wolf" ? "Ban đêm chỉ phe Sói được trò chuyện." : "Chưa có tin nhắn."}</li> : null}
            </ol>
            <form onSubmit={submitMessage}>
              <label className="sr-only" htmlFor="wolf-chat-input">Tin nhắn</label>
              <input id="wolf-chat-input" maxLength={280} value={chatText} onChange={(event) => setChatText(event.target.value)} placeholder={game.phase === "night" && game.myRole !== "wolf" ? "Ban đêm..." : "Nhắn trong kênh..."} disabled={game.phase === "finished" || (game.phase === "night" && game.myRole !== "wolf")} />
              <button type="submit" disabled={!chatText.trim() || game.phase === "finished" || (game.phase === "night" && game.myRole !== "wolf")}>Gửi</button>
            </form>
          </section>
        </aside>
      </div>
    </main>
  );
}
