import { useState } from 'react';
import { useDeleteRun, useRuns, useUpdateLabel } from '../api/client';
import { useStore } from '../store/backtest-store';
import { runColor, fmtPct } from '../format';
import type { RunSummary } from '../types';

function autoLabel(r: RunSummary): string {
  return r.label && r.label.trim() ? r.label : `Top-${r.params.topN} @ ${r.params.leverage}x`;
}

export function RunsList() {
  const { data } = useRuns();
  const del = useDeleteRun();
  const updateLabel = useUpdateLabel();
  const { activeRunId, setActiveRunId, loadParams, selectedRunIds, toggleSelected } = useStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');

  const runs = data?.runs ?? [];

  const commitLabel = (runId: string) => {
    updateLabel.mutate({ runId, label: editText });
    setEditingId(null);
  };

  return (
    <div className="space-y-1">
      <div className="text-[11px] uppercase tracking-wide text-slate-500 px-1">History</div>
      {runs.length === 0 && <div className="text-xs text-slate-600 px-1 py-2">No runs yet.</div>}
      {runs.map((r, i) => {
        const selected = selectedRunIds.includes(r.runId);
        const active = activeRunId === r.runId;
        return (
          <div
            key={r.runId}
            className={`group flex items-center gap-2 px-2 py-1.5 rounded-md border cursor-pointer text-xs ${
              active ? 'border-indigo-500 bg-indigo-500/10' : 'border-slate-800 hover:bg-slate-900'
            }`}
            onClick={() => {
              loadParams(r.params);
              setActiveRunId(r.runId);
            }}
          >
            <input
              type="checkbox"
              className="accent-indigo-500"
              checked={selected}
              onClick={(e) => e.stopPropagation()}
              onChange={() => toggleSelected(r.runId)}
            />
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ background: selected ? runColor(selectedRunIds.indexOf(r.runId)) : '#475569' }}
            />
            <div className="flex-1 min-w-0">
              {editingId === r.runId ? (
                <input
                  autoFocus
                  className="w-full bg-slate-800 rounded px-1 py-0.5 text-slate-100 outline-none"
                  value={editText}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setEditText(e.target.value)}
                  onBlur={() => commitLabel(r.runId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitLabel(r.runId);
                    if (e.key === 'Escape') setEditingId(null);
                  }}
                />
              ) : (
                <div
                  className="truncate text-slate-200"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingId(r.runId);
                    setEditText(autoLabel(r));
                  }}
                  title="Double-click to rename"
                >
                  {autoLabel(r)}
                </div>
              )}
              <div className="font-mono text-[10px] text-slate-500">
                CAGR {fmtPct(r.summary.cagr)} · DD {fmtPct(r.summary.maxDrawdown)}
                {r.summary.liquidated && <span className="text-rose-400"> · LIQ</span>}
              </div>
            </div>
            <button
              className="opacity-0 group-hover:opacity-100 text-slate-500 hover:text-rose-400 px-1"
              title="Delete run"
              onClick={(e) => {
                e.stopPropagation();
                del.mutate(r.runId);
                if (active) setActiveRunId(null);
              }}
            >
              ✕
            </button>
          </div>
        );
      })}
    </div>
  );
}
