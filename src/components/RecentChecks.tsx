import { useMemo, useState } from 'react';
import { AlertTriangle, Search, ShieldAlert, ShieldCheck, Trash2 } from 'lucide-react';
import type { ScamAnalysisResult, ScamVerdict } from '../types';

interface RecentChecksProps {
  items: ScamAnalysisResult[];
  isLoading: boolean;
  onSelect: (item: ScamAnalysisResult) => void;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  onStartNew: () => void;
}

type FilterOption = 'ALL' | ScamVerdict;

function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function RecentChecks({
  items,
  isLoading,
  onSelect,
  onDelete,
  onClearAll,
  onStartNew,
}: RecentChecksProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterOption>('ALL');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'ALL' && item.verdict !== filter) return false;
      if (!q) return true;
      return (
        item.previewText.toLowerCase().includes(q) ||
        item.scamCategory.toLowerCase().includes(q) ||
        item.headline.toLowerCase().includes(q)
      );
    });
  }, [items, query, filter]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Recent Checks</h1>
          <p className="text-sm text-slate-600">
            Review past messages and screenshots you verified. Select any entry to open its full guidance.
          </p>
        </div>

        {items.length > 0 && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmClear ? (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    await onClearAll();
                    setConfirmClear(false);
                  }}
                  className="px-3.5 py-2 min-h-[40px] rounded-xl bg-red-700 text-xs font-semibold text-white hover:bg-red-800 whitespace-nowrap shrink-0"
                >
                  Confirm Clear All
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Clear History
              </button>
            )}
          </div>
        )}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl self-start">
          {(
            [
              { key: 'ALL', label: 'All' },
              { key: 'DANGER', label: 'Likely Scam' },
              { key: 'CAUTION', label: 'Suspicious' },
              { key: 'SAFE', label: 'Safe' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`px-3 py-1.5 min-h-[36px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search checked messages..."
            aria-label="Search checked messages"
            className="w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2 min-h-[42px] text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      {/* History List */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
          {[1, 2, 3].map((n) => (
            <div key={n} className="p-5 space-y-2">
              <div className="h-4 w-48 bg-slate-200 rounded animate-pulse" />
              <div className="h-4 w-full bg-slate-100 rounded animate-pulse" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">No checks recorded yet</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Every message, screenshot, or call transcript you verify appears here so you can review or share it with family.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartNew}
            className="px-5 py-2.5 min-h-[44px] rounded-xl bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            Check a Message
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
          No checks match your current search or filter.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
          {filtered.map((item) => {
            const verdictInfo =
              item.verdict === 'DANGER'
                ? { text: 'Likely Scam', color: 'text-red-700', Icon: ShieldAlert }
                : item.verdict === 'CAUTION'
                  ? { text: 'Suspicious', color: 'text-amber-700', Icon: AlertTriangle }
                  : { text: 'Safe', color: 'text-emerald-700', Icon: ShieldCheck };
            const RowIcon = verdictInfo.Icon;

            return (
              <div
                key={item.id}
                className="flex items-start justify-between gap-4 p-5 hover:bg-slate-50/80 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => onSelect(item)}
                  className="text-left flex-1 min-w-0 space-y-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 rounded-lg"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={`inline-flex items-center gap-1 font-semibold ${verdictInfo.color}`}>
                      <RowIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{verdictInfo.text}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.scamCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{item.inputMode}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatTimestamp(item.createdAt)}</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 truncate">
                    {item.headline}
                  </div>
                  <p className="text-sm text-slate-600 line-clamp-2">{item.previewText}</p>
                </button>

                <button
                  type="button"
                  onClick={() => onDelete(item.id)}
                  aria-label="Delete check from history"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-red-700 hover:bg-red-50 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
