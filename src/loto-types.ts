export type LotoView = {
  version: 1;
  phase: "calling" | "finished";
  players: Array<{ id: string; name: string; active: boolean }>;
  myCard: Array<Array<number | null>>;
  calls: number[];
  latestCall: number | null;
  deadline: number;
  winnerId: string | null;
  log: string[];
};
