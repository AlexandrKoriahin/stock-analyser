import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { BacktestParams, BacktestResult, InstrumentDTO, RunSummary } from '../types';

const BASE = '/api';

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    headers: { 'content-type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    let detail = '';
    try {
      detail = JSON.stringify(await res.json());
    } catch {
      /* ignore */
    }
    throw new Error(`${res.status} ${res.statusText} ${detail}`);
  }
  return res.json() as Promise<T>;
}

export function useInstruments() {
  return useQuery({
    queryKey: ['instruments'],
    queryFn: () => api<{ instruments: InstrumentDTO[] }>('/instruments'),
    staleTime: Infinity,
  });
}

export function useRuns() {
  return useQuery({
    queryKey: ['runs'],
    queryFn: () => api<{ runs: RunSummary[]; total: number }>('/runs?limit=50'),
  });
}

export function useRunDetail(runId: string | null) {
  return useQuery({
    queryKey: ['run', runId],
    queryFn: () => api<BacktestResult>(`/runs/${runId}`),
    enabled: !!runId,
  });
}

export function useRunDetails(runIds: string[]) {
  return useQueries({
    queries: runIds.map((id) => ({
      queryKey: ['run', id],
      queryFn: () => api<BacktestResult>(`/runs/${id}`),
    })),
  });
}

export function useBacktest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: BacktestParams) =>
      api<BacktestResult>('/backtest', { method: 'POST', body: JSON.stringify(params) }),
    onSuccess: (result) => {
      qc.setQueryData(['run', result.runId], result); // instant display, no refetch
      qc.invalidateQueries({ queryKey: ['runs'] });
    },
  });
}

export function useDeleteRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (runId: string) => api(`/runs/${runId}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['runs'] }),
  });
}

export function useUpdateLabel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ runId, label }: { runId: string; label: string }) =>
      api<RunSummary>(`/runs/${runId}/label`, { method: 'POST', body: JSON.stringify({ label }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['runs'] }),
  });
}

export function exportUrl(runId: string, part: 'equity' | 'trades') {
  return `${BASE}/runs/${runId}/export?part=${part}`;
}
