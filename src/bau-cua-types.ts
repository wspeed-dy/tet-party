import type { BauCuaSymbol } from "../server/bau-cua-engine";

export type BauCuaView = {
  phase: "choose" | "reveal" | "finished";
  round: number;
  deadline: number;
  players: Array<{ id: string; name: string; points: number; active: boolean }>;
  myPredictions: BauCuaSymbol[];
  results: [BauCuaSymbol, BauCuaSymbol, BauCuaSymbol] | null;
  history: Array<{ round: number; results: [BauCuaSymbol, BauCuaSymbol, BauCuaSymbol]; pointsByPlayer: Record<string, number> }>;
  log: string[];
};
