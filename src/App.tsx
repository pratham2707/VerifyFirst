import { useCallback, useEffect, useState } from 'react';
import CallPanicGuide from './components/CallPanicGuide';
import HelplinesModal from './components/HelplinesModal';
import RecentChecks from './components/RecentChecks';
import ScamChecker from './components/ScamChecker';
import type { ScamAnalysisResult } from './types';

type ActiveTab = 'checker' | 'call-guide' | 'history';

const LOCAL_HISTORY_KEY = 'verifyfirst_history_v1';

function readLocalHistory(): ScamAnalysisResult[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScamAnalysisResult[]) : [];
  } catch {
    return [];
  }
}

function writeLocalHistory(items: ScamAnalysisResult[]): void {
  try {
    window.localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(items.slice(0, 50)));
  } catch {
    // Ignore storage quota errors
  }
}

function mergeHistory(serverItems: ScamAnalysisResult[], localItems: ScamAnalysisResult[]): ScamAnalysisResult[] {
  const byId = new Map<string, ScamAnalysisResult>();
  for (const item of [...serverItems, ...localItems]) {
    if (item && item.id && !byId.has(item.id)) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 50);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('checker');
  const [activeResult, setActiveResult] = useState<ScamAnalysisResult | null>(null);
  const [history, setHistory] = useState<ScamAnalysisResult[]>(() => readLocalHistory());
  const [historyLoading, setHistoryLoading] = useState(true);
  const [helplinesOpen, setHelplinesOpen] = useState(false);

  const loadHistory = useCallback(async () => {
    const localItems = readLocalHistory();
    try {
      setHistoryLoading(true);
      const res = await fetch('/api/history');
      if (!res.ok) {
        setHistory(localItems);
        return;
      }
      const data = (await res.json()) as { items?: ScamAnalysisResult[] };
      const serverItems = Array.isArray(data.items) ? data.items : [];
      const merged = mergeHistory(serverItems, localItems);
      setHistory(merged);
      writeLocalHistory(merged);
    } catch {
      setHistory(localItems);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleNewResult = (result: ScamAnalysisResult) => {
    setActiveResult(result);
    setHistory((prev) => {
      const updated = [result, ...prev.filter((item) => item.id !== result.id)].slice(0, 50);
      writeLocalHistory(updated);
      return updated;
    });
  };

  const handleSelectHistoryItem = (item: ScamAnalysisResult) => {
    setActiveResult(item);
    setActiveTab('checker');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteHistoryItem = async (id: string) => {
    setHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      writeLocalHistory(updated);
      return updated;
    });
    if (activeResult?.id === id) {
      setActiveResult(null);
    }
    try {
      await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // Already removed locally
    }
  };

  const handleClearHistory = async () => {
    setHistory([]);
    writeLocalHistory([]);
    try {
      await fetch('/api/history', { method: 'DELETE' });
    } catch {
      // Already cleared locally
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('checker')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-slate-900 rounded"
          >
            VerifyFirst
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('checker')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'checker'
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Check Message
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('call-guide')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'call-guide'
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              On a Call
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'history'
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Recent Checks
            </button>
            <button
              type="button"
              onClick={() => setHelplinesOpen(true)}
              className="py-1 border-b-2 border-transparent text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Helplines
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setHelplinesOpen(true)}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-slate-900 text-xs sm:text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Report 1930
            </button>
          </div>
        </div>

        {/* Mobile Secondary Tab Bar (keeps desktop top bar strictly 3-zone) */}
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-slate-100 px-4 py-1.5 flex items-center justify-around text-xs font-medium bg-white"
        >
          <button
            type="button"
            onClick={() => setActiveTab('checker')}
            className={`px-3 py-2 min-h-[40px] rounded-lg whitespace-nowrap shrink-0 ${
              activeTab === 'checker' ? 'text-slate-900 font-semibold underline underline-offset-4' : 'text-slate-600'
            }`}
          >
            Check
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('call-guide')}
            className={`px-3 py-2 min-h-[40px] rounded-lg whitespace-nowrap shrink-0 ${
              activeTab === 'call-guide' ? 'text-slate-900 font-semibold underline underline-offset-4' : 'text-slate-600'
            }`}
          >
            On a Call
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-3 py-2 min-h-[40px] rounded-lg whitespace-nowrap shrink-0 ${
              activeTab === 'history' ? 'text-slate-900 font-semibold underline underline-offset-4' : 'text-slate-600'
            }`}
          >
            History ({history.length})
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {activeTab === 'checker' && (
          <ScamChecker
            activeResult={activeResult}
            onResult={handleNewResult}
            onClearResult={() => setActiveResult(null)}
            onOpenCallGuide={() => setActiveTab('call-guide')}
            onOpenHelplines={() => setHelplinesOpen(true)}
          />
        )}
        {activeTab === 'call-guide' && (
          <CallPanicGuide
            onOpenHelplines={() => setHelplinesOpen(true)}
            onGoToChecker={() => setActiveTab('checker')}
          />
        )}
        {activeTab === 'history' && (
          <RecentChecks
            items={history}
            isLoading={historyLoading}
            onSelect={handleSelectHistoryItem}
            onDelete={handleDeleteHistoryItem}
            onClearAll={handleClearHistory}
            onStartNew={() => setActiveTab('checker')}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-slate-500">
          <span>VerifyFirst — Calm scam triage before money or data moves.</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setHelplinesOpen(true)}
              className="hover:text-slate-900 transition-colors"
            >
              National Cybercrime Helpline: 1930
            </button>
            <span aria-hidden="true">·</span>
            <span>Never enter real passwords or OTPs</span>
          </div>
        </div>
      </footer>

      <HelplinesModal open={helplinesOpen} onClose={() => setHelplinesOpen(false)} />
    </div>
  );
}
