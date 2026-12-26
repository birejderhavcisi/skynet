import { useEffect, useState } from 'react';
import { BarChart3, X } from 'lucide-react';

interface PollModalProps {
  onClose: () => void;
  onCreatePoll: (question: string, options: string[]) => void;
}

export function PollModal({ onClose, onCreatePoll }: PollModalProps) {
  const [question, setQuestion] = useState('');
  const [opt1, setOpt1] = useState('');
  const [opt2, setOpt2] = useState('');
  const [opt3, setOpt3] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const opts = [opt1.trim(), opt2.trim(), opt3.trim()].filter(Boolean);
    if (!question.trim() || opts.length < 2) return;
    onCreatePoll(question.trim(), opts);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Oda Anketi Oluştur"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[380px] rounded-t-[28px] sm:rounded-[24px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-primary/15 text-primary flex items-center justify-center">
              <BarChart3 className="w-[18px] h-[18px]" />
            </span>
            <h2 className="text-[16px] font-semibold text-white">
              Oda Anketi Oluştur
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 rounded-full bg-surface-container text-on-surface-variant hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <div>
            <label
              htmlFor="poll-q"
              className="block text-[12px] text-on-surface-variant mb-1"
            >
              Soru
            </label>
            <input
              id="poll-q"
              type="text"
              required
              maxLength={120}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Örn: Hafta sonu buluşması nerede olsun?"
              className="w-full rounded-[12px] bg-surface-container border border-outline-variant px-3.5 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[12px] text-on-surface-variant">
              Seçenekler
            </span>
            <input
              type="text"
              required
              maxLength={60}
              value={opt1}
              onChange={(e) => setOpt1(e.target.value)}
              placeholder="Seçenek 1"
              className="w-full rounded-[12px] bg-surface-container border border-outline-variant px-3.5 py-2 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <input
              type="text"
              required
              maxLength={60}
              value={opt2}
              onChange={(e) => setOpt2(e.target.value)}
              placeholder="Seçenek 2"
              className="w-full rounded-[12px] bg-surface-container border border-outline-variant px-3.5 py-2 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <input
              type="text"
              maxLength={60}
              value={opt3}
              onChange={(e) => setOpt3(e.target.value)}
              placeholder="Seçenek 3 (isteğe bağlı)"
              className="w-full rounded-[12px] bg-surface-container border border-outline-variant px-3.5 py-2 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
          </div>

          <button
            type="submit"
            className="mt-1 w-full py-3 rounded-full bg-primary hover:bg-primary-hover text-white text-[14px] font-semibold active:scale-95 transition-all cursor-pointer"
          >
            Anketi Paylaş
          </button>
        </form>
      </div>
    </div>
  );
}
