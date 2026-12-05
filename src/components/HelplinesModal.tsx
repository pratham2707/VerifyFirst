import { useEffect } from 'react';
import { Phone, ShieldAlert, X } from 'lucide-react';

interface HelplinesModalProps {
  open: boolean;
  onClose: () => void;
}

export default function HelplinesModal({ open, onClose }: HelplinesModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="helplines-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-5 h-5 text-red-700" aria-hidden="true" />
            <h2 id="helplines-title" className="text-lg font-bold text-slate-900">
              Official India Scam & Fraud Helplines
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close helplines"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-bold text-red-950">
              <Phone className="w-4 h-4 text-red-700" aria-hidden="true" />
              <span className="font-mono tabular-nums">Call 1930 immediately if money was sent</span>
            </div>
            <p className="text-sm text-red-900 leading-relaxed">
              The National Cybercrime Helpline (1930) works 24/7. Reporting within the first hour helps freeze the scammer’s receiving account before funds are withdrawn.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            <div className="py-3.5 space-y-1">
              <div className="text-sm font-semibold text-slate-900">
                1. National Cybercrime Reporting Portal
              </div>
              <p className="text-sm text-slate-600">
                File a formal complaint with screenshots and transaction IDs at{' '}
                <span className="font-mono text-slate-900">cybercrime.gov.in</span>
              </p>
            </div>

            <div className="py-3.5 space-y-1">
              <div className="text-sm font-semibold text-slate-900">
                2. Report Fraud Calls & SMS (Chakshu / Sanchar Saathi)
              </div>
              <p className="text-sm text-slate-600">
                Report suspicious calls, WhatsApp numbers, or fake KYC messages at{' '}
                <span className="font-mono text-slate-900">sancharsaathi.gov.in</span>
              </p>
            </div>

            <div className="py-3.5 space-y-1">
              <div className="text-sm font-semibold text-slate-900">
                3. Freeze Your Bank Card & UPI
              </div>
              <p className="text-sm text-slate-600">
                Call only the official toll-free number printed on the back of your debit/credit card or inside your official bank app—never a number sent in an SMS.
              </p>
            </div>

            <div className="py-3.5 space-y-1">
              <div className="text-sm font-semibold text-slate-900">
                4. If You Installed AnyDesk or TeamViewer
              </div>
              <p className="text-sm text-slate-600">
                Turn off mobile Wi-Fi and mobile data immediately, uninstall the remote app, and restart your phone before calling your bank.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
