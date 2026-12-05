import { useState } from 'react';
import { PhoneOff, ShieldAlert, ShieldCheck } from 'lucide-react';

interface CallPanicGuideProps {
  onOpenHelplines: () => void;
  onGoToChecker: () => void;
}

interface TriageQuestion {
  id: string;
  question: string;
  detail: string;
}

const QUESTIONS: TriageQuestion[] = [
  {
    id: 'authority',
    question: 'Are they claiming to be Police, CBI, Customs, ED, RBI, or TRAI?',
    detail: 'Scammers often show fake uniforms, badges, or court notices on WhatsApp video calls.',
  },
  {
    id: 'secrecy',
    question: 'Are they telling you to stay on the line and NOT tell family or friends?',
    detail: 'Isolating you prevents anyone nearby from warning you.',
  },
  {
    id: 'urgency',
    question: 'Are they threatening arrest, SIM disconnection, or bank freeze within hours?',
    detail: 'Artificial panic forces quick mistakes before you can verify.',
  },
  {
    id: 'money-or-app',
    question: 'Are they asking for UPI payment, OTP, or installing AnyDesk / TeamViewer?',
    detail: 'No genuine officer asks for a "security deposit" or remote screen access.',
  },
];

export default function CallPanicGuide({ onOpenHelplines, onGoToChecker }: CallPanicGuideProps) {
  const [answers, setAnswers] = useState<Record<string, boolean>>({});

  const toggleAnswer = (id: string, val: boolean) => {
    setAnswers((prev) => ({ ...prev, [id]: val }));
  };

  const yesCount = Object.values(answers).filter(Boolean).length;
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">
          On a stressful call right now? Take 10 seconds to check.
        </h1>
        <p className="text-base text-slate-600 leading-relaxed">
          Tap Yes or No below while the caller is talking. You are safe to hang up at any time.
        </p>
      </div>

      {/* Live Verdict Banner */}
      {yesCount > 0 ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <PhoneOff className="w-6 h-6 text-red-700 mt-0.5 shrink-0" aria-hidden="true" />
            <div className="space-y-1.5">
              <h2 className="text-xl font-bold text-red-950">
                Hang up immediately. This is a scam.
              </h2>
              <p className="text-sm text-red-900 leading-relaxed">
                Real Indian Police, CBI, Courts, RBI, and TRAI never conduct arrests over video calls, never force you to stay on the line, and never ask for money to verify your innocence.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white border border-red-200 px-4 py-3 text-sm text-slate-900">
            <span className="font-semibold">Say this and end the call: </span>
            “I do not verify legal or bank matters over phone or video calls. I will visit my local station or branch directly.”
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenHelplines}
              className="px-4 py-2.5 min-h-[44px] rounded-xl bg-red-700 text-sm font-semibold text-white hover:bg-red-800 transition-colors whitespace-nowrap shrink-0"
            >
              See 1930 Emergency Steps
            </button>
            <button
              type="button"
              onClick={() => setAnswers({})}
              className="px-4 py-2.5 min-h-[44px] rounded-xl border border-red-300 bg-white text-sm font-medium text-red-900 hover:bg-red-100/60 transition-colors whitespace-nowrap shrink-0"
            >
              Reset Checklist
            </button>
          </div>
        </div>
      ) : answeredCount === QUESTIONS.length ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 flex items-start gap-3">
          <ShieldCheck className="w-6 h-6 text-emerald-700 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-emerald-950">
              No common call-scam pressure signs selected.
            </h2>
            <p className="text-sm text-emerald-900">
              Still, never share an OTP, PIN, or screen access on any unsolicited call. If they sent a message or link, verify it in the checker.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={onGoToChecker}
                className="text-sm font-semibold text-emerald-900 underline"
              >
                Check a message or screenshot instead
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 flex items-center gap-3 text-sm text-slate-700">
          <ShieldAlert className="w-5 h-5 text-slate-500 shrink-0" aria-hidden="true" />
          <span>Answer any question below. Even one “Yes” is a strong warning sign.</span>
        </div>
      )}

      {/* Interactive Checklist */}
      <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100">
        {QUESTIONS.map((item, idx) => {
          const val = answers[item.id];
          return (
            <div
              key={item.id}
              className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
            >
              <div className="space-y-1 max-w-xl">
                <div className="text-base font-semibold text-slate-900">
                  <span className="font-mono tabular-nums text-slate-400 mr-2">0{idx + 1}.</span>
                  {item.question}
                </div>
                <p className="text-sm text-slate-600">{item.detail}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleAnswer(item.id, true)}
                  aria-pressed={val === true}
                  className={`px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    val === true
                      ? 'bg-red-700 border-red-700 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => toggleAnswer(item.id, false)}
                  aria-pressed={val === false}
                  className={`px-5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    val === false
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  No
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
