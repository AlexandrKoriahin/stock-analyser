export interface InstrumentDTO {
  ticker: string;
  name: string;
  sector: string | null;
  isActive: boolean;
}

export interface SnapshotHolding {
  rank: number;
  ticker: string;
  marketCap: number;
}

export interface SnapshotDTO {
  date: string; // ISO date
  holdings: SnapshotHolding[];
}

// priceMap[date][ticker] -> split-adjusted close
export type PriceMatrix = Map<string, Map<string, number>>;

// snapshotMap[snapshotDate] -> [ticker_rank1, ticker_rank2, ...]
export type SnapshotMap = Map<string, string[]>;
