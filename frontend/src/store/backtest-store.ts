import { create } from 'zustand';
import type { BacktestParams } from '../types';

const today = new Date().toISOString().slice(0, 10);

export const DEFAULT_PARAMS: BacktestParams = {
  topN: 3,
  weighting: 'EQUAL',
  startDate: '2010-01-01',
  endDate: today,
  initialCapital: 10_000,
  leverage: 1,
  borrowRateAnnualPct: 5.5,
  rebalanceTrigger: 'MONTHLY',
  profitOnlyRebalance: false,
  feeBpsPerTrade: 5,
  liquidationEnabled: false,
  maintenanceMarginPct: 25,
  benchmarkTicker: 'SPY',
  label: '',
};

interface BacktestState {
  params: BacktestParams;
  setParam: <K extends keyof BacktestParams>(key: K, value: BacktestParams[K]) => void;
  loadParams: (p: BacktestParams) => void;
  resetParams: () => void;

  activeRunId: string | null;
  setActiveRunId: (id: string | null) => void;

  compareMode: boolean;
  setCompareMode: (on: boolean) => void;

  selectedRunIds: string[];
  toggleSelected: (id: string) => void;
  clearSelected: () => void;
}

export const useStore = create<BacktestState>((set) => ({
  params: { ...DEFAULT_PARAMS },
  setParam: (key, value) => set((s) => ({ params: { ...s.params, [key]: value } })),
  loadParams: (p) => set({ params: { ...p } }),
  resetParams: () => set({ params: { ...DEFAULT_PARAMS } }),

  activeRunId: null,
  setActiveRunId: (id) => set({ activeRunId: id }),

  compareMode: false,
  setCompareMode: (on) => set({ compareMode: on }),

  selectedRunIds: [],
  toggleSelected: (id) =>
    set((s) => ({
      selectedRunIds: s.selectedRunIds.includes(id)
        ? s.selectedRunIds.filter((x) => x !== id)
        : [...s.selectedRunIds, id],
    })),
  clearSelected: () => set({ selectedRunIds: [] }),
}));
