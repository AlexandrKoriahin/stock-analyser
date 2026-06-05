import { useStore } from '../store/backtest-store';
import { useBacktest } from '../api/client';
import type { RebalanceTrigger } from '../types';

const REBAL_OPTIONS: Array<{ value: RebalanceTrigger; label: string }> = [
  { value: 'ON_COMPOSITION_CHANGE', label: 'On composition change' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'YEARLY', label: 'Yearly' },
];

function Label({ children }: { children: React.ReactNode }) {
  return <div className="text-[11px] uppercase tracking-wide text-slate-500 mb-1">{children}</div>;
}

export function ParamPanel() {
  const { params, setParam, setActiveRunId, setCompareMode } = useStore();
  const backtest = useBacktest();

  const dateError = new Date(params.endDate) <= new Date(params.startDate);

  const run = () => {
    if (dateError) return;
    const { label, ...rest } = params;
    backtest.mutate(
      { ...rest, label: label?.trim() ? label.trim() : undefined },
      { onSuccess: (r) => { setActiveRunId(r.runId); setCompareMode(false); } },
    );
  };

  const numInput =
    'w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-sm font-mono text-slate-100 outline-none focus:border-indigo-500';

  return (
    <div className="space-y-4">
      <div>
        <Label>Top N: {params.topN}</Label>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={1}
            max={10}
            step={1}
            value={params.topN}
            onChange={(e) => setParam('topN', Number(e.target.value))}
            className="flex-1"
          />
          <input
            type="number"
            min={1}
            max={10}
            value={params.topN}
            onChange={(e) => setParam('topN', Math.max(1, Math.min(10, Number(e.target.value))))}
            className={`${numInput} w-14`}
          />
        </div>
      </div>

      <div>
        <Label>Weighting</Label>
        <select
          value={params.weighting}
          onChange={(e) => setParam('weighting', e.target.value as 'EQUAL' | 'MCAP')}
          className={numInput}
        >
          <option value="EQUAL">Equal weight</option>
          <option value="MCAP">Market-cap weight</option>
        </select>
      </div>

      <div>
        <Label>Leverage: {params.leverage}x</Label>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={0.5}
            max={5}
            step={0.25}
            value={params.leverage}
            onChange={(e) => setParam('leverage', Number(e.target.value))}
            className="flex-1"
          />
          <input
            type="number"
            min={0.5}
            max={5}
            step={0.25}
            value={params.leverage}
            onChange={(e) => setParam('leverage', Number(e.target.value))}
            className={`${numInput} w-16`}
          />
        </div>
      </div>

      <div>
        <Label>Initial capital ($)</Label>
        <input
          type="number"
          value={params.initialCapital}
          onChange={(e) => setParam('initialCapital', Number(e.target.value))}
          className={numInput}
        />
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>Start</Label>
          <input
            type="date"
            value={params.startDate}
            min="2010-01-01"
            onChange={(e) => setParam('startDate', e.target.value)}
            className={`${numInput} ${dateError ? 'border-rose-500' : ''}`}
          />
        </div>
        <div>
          <Label>End</Label>
          <input
            type="date"
            value={params.endDate}
            onChange={(e) => setParam('endDate', e.target.value)}
            className={`${numInput} ${dateError ? 'border-rose-500' : ''}`}
          />
        </div>
      </div>
      {dateError && <div className="text-xs text-rose-400 -mt-2">End date must be after start date.</div>}

      <div>
        <Label>Rebalance</Label>
        <div className="space-y-1">
          {REBAL_OPTIONS.map((o) => (
            <label key={o.value} className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
              <input
                type="radio"
                name="rebal"
                className="accent-indigo-500"
                checked={params.rebalanceTrigger === o.value}
                onChange={() => setParam('rebalanceTrigger', o.value)}
              />
              {o.label}
            </label>
          ))}
          <label className="flex items-start gap-2 text-sm text-slate-300 cursor-pointer mt-2 pt-2 border-t border-slate-800">
            <input
              type="checkbox"
              className="accent-indigo-500 mt-0.5"
              checked={params.profitOnlyRebalance}
              onChange={(e) => setParam('profitOnlyRebalance', e.target.checked)}
            />
            <span>
              Profit-only re-lever (ratchet)
              <span className="block text-[11px] text-slate-500">
                Re-lever to equity×L only when up vs. the last rebalance; sit through drawdowns.
                Needs leverage &gt; 1 to matter.
              </span>
            </span>
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <Label>Borrow %/yr</Label>
          <input
            type="number"
            step={0.1}
            value={params.borrowRateAnnualPct}
            onChange={(e) => setParam('borrowRateAnnualPct', Number(e.target.value))}
            className={numInput}
            disabled={params.leverage <= 1}
            title={params.leverage <= 1 ? 'No borrow at leverage <= 1x' : undefined}
          />
        </div>
        <div>
          <Label>Fee bps</Label>
          <input
            type="number"
            value={params.feeBpsPerTrade}
            onChange={(e) => setParam('feeBpsPerTrade', Number(e.target.value))}
            className={numInput}
          />
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            className="accent-indigo-500"
            checked={params.liquidationEnabled}
            onChange={(e) => setParam('liquidationEnabled', e.target.checked)}
          />
          Liquidation enabled
        </label>
        {params.liquidationEnabled ? (
          <div>
            <Label>Maintenance margin %</Label>
            <input
              type="number"
              value={params.maintenanceMarginPct}
              onChange={(e) => setParam('maintenanceMarginPct', Number(e.target.value))}
              className={numInput}
            />
          </div>
        ) : (
          params.leverage > 1 && (
            <div className="text-[11px] text-amber-500 bg-amber-950/30 border border-amber-900/60 rounded px-2 py-1">
              Liquidation OFF — results are fantasy if equity drops below maintenance margin of gross.
            </div>
          )
        )}
      </div>

      <div>
        <Label>Label</Label>
        <input
          type="text"
          placeholder={`Top-${params.topN} @ ${params.leverage}x`}
          value={params.label ?? ''}
          onChange={(e) => setParam('label', e.target.value)}
          className={numInput}
        />
      </div>

      <button
        onClick={run}
        disabled={backtest.isPending || dateError}
        className="w-full py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
      >
        {backtest.isPending ? 'Running…' : 'Run Backtest'}
      </button>
      {backtest.isError && (
        <div className="text-xs text-rose-400">{String((backtest.error as Error).message)}</div>
      )}
    </div>
  );
}
