import { useMemo, useState } from 'react';
import type { TradeRecord } from '../types';
import { exportUrl } from '../api/client';
import { fmtMoney, fmtNum } from '../format';

type SortKey = 'date' | 'ticker' | 'action' | 'shares' | 'price' | 'notional';
const PAGE = 50;

const actionTone: Record<string, string> = {
  BUY: 'text-emerald-400',
  SELL: 'text-rose-400',
  REBAL: 'text-amber-400',
};

export function TradesTable({ runId, trades }: { runId: string; trades: TradeRecord[] }) {
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [asc, setAsc] = useState(true);
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const arr = [...trades];
    arr.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      const cmp = typeof av === 'number' && typeof bv === 'number' ? av - bv : String(av).localeCompare(String(bv));
      return asc ? cmp : -cmp;
    });
    return arr;
  }, [trades, sortKey, asc]);

  const pages = Math.max(1, Math.ceil(sorted.length / PAGE));
  const clampedPage = Math.min(page, pages - 1);
  const rows = sorted.slice(clampedPage * PAGE, clampedPage * PAGE + PAGE);

  const head = (key: SortKey, label: string) => (
    <th
      className="py-1.5 px-2 text-left font-medium text-slate-400 cursor-pointer select-none hover:text-slate-200"
      onClick={() => {
        if (sortKey === key) setAsc(!asc);
        else {
          setSortKey(key);
          setAsc(true);
        }
      }}
    >
      {label}
      {sortKey === key ? (asc ? ' ▲' : ' ▼') : ''}
    </th>
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs text-slate-500">{trades.length} trades</div>
        <a
          href={exportUrl(runId, 'trades')}
          className="text-xs px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
          download
        >
          Export CSV
        </a>
      </div>
      <div className="overflow-x-auto border border-slate-800 rounded-md">
        <table className="w-full text-xs font-mono tabular-nums">
          <thead className="bg-slate-900">
            <tr>
              {head('date', 'Date')}
              {head('ticker', 'Ticker')}
              {head('action', 'Action')}
              {head('shares', 'Shares')}
              {head('price', 'Price')}
              {head('notional', 'Notional')}
              <th className="py-1.5 px-2 text-left font-medium text-slate-400">Fee bps</th>
              <th className="py-1.5 px-2 text-left font-medium text-slate-400">Reason</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t, i) => (
              <tr key={i} className="border-t border-slate-800/70 hover:bg-slate-900/50">
                <td className="py-1 px-2 text-slate-400">{t.date}</td>
                <td className="py-1 px-2 text-slate-200">{t.ticker}</td>
                <td className={`py-1 px-2 font-semibold ${actionTone[t.action] ?? ''}`}>{t.action}</td>
                <td className="py-1 px-2">{fmtNum(t.shares, 3)}</td>
                <td className="py-1 px-2">{fmtNum(t.price, 2)}</td>
                <td className="py-1 px-2">{fmtMoney(t.notional)}</td>
                <td className="py-1 px-2 text-slate-400">{t.feeBps}</td>
                <td className="py-1 px-2 text-slate-500">{t.reason}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-4 text-center text-slate-600">
                  No trades.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="flex items-center justify-end gap-2 mt-2 text-xs text-slate-400">
          <button
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
            disabled={clampedPage === 0}
            onClick={() => setPage(clampedPage - 1)}
          >
            Prev
          </button>
          <span>
            {clampedPage + 1} / {pages}
          </span>
          <button
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40"
            disabled={clampedPage >= pages - 1}
            onClick={() => setPage(clampedPage + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
