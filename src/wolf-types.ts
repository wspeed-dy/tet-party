export type WolfView = {
  phase: "night" | "discussion" | "vote" | "finished";
  day: number;
  deadline: number;
  players: Array<{ id: string; name: string; alive: boolean; role: string | null; isWolf: boolean | null }>;
  myRole: string | null;
  myAbilities: { heal?: boolean; poison?: boolean };
  witchVictimId: string | null;
  seerChecks: Record<string, boolean>;
  myVote: string | null;
  votes: Record<string, string | null>;
  wolfTargets: { targetId: string | null } | null;
  winner: "village" | "wolves" | null;
  log: string[];
  chat: Array<{ id: string; playerId: string; playerName: string; channel: "public" | "wolves"; text: string; sentAt: number }>;
};
