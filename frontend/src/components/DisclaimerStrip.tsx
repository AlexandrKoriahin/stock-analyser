export function DisclaimerStrip() {
  return (
    <div className="flex flex-col gap-1 px-4 py-2 border-t border-slate-800 bg-slate-950/80 text-[11px] leading-tight text-slate-500 md:flex-row md:items-center md:justify-between">
      <div>
        Research tool. Survivorship-bias-prone universe (~33 names that <em>became</em> large).
        Does not model: taxes, exact slippage, dividend reinvestment, intraday margin calls.
        Figures are estimates, not investment advice.
      </div>
      <div className="shrink-0 text-slate-400">
        Open-source build prepared with Codex.
      </div>
    </div>
  );
}
