import { useEffect, useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { verifyPinLock, type PinLockState } from '../utils/preferences';

interface PinLockOverlayProps {
  pinState: PinLockState;
  onUnlock: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export function PinLockOverlay({ pinState, onUnlock }: PinLockOverlayProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const pushDigit = async (digit: string) => {
    if (checking || digits.length >= 4) return;
    const next = digits + digit;
    setDigits(next);
    setError('');
    if (next.length === 4) {
      setChecking(true);
      const ok = await verifyPinLock(next, pinState);
      setChecking(false);
      if (ok) {
        setDigits('');
        onUnlock();
      } else {
        setError('PIN hatalı, tekrar dene.');
        setDigits('');
      }
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        void pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        setDigits((d) => d.slice(0, -1));
        setError('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Uygulama PIN Kilidi"
      className="fixed inset-0 z-[100] bg-background/98 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-white"
    >
      <div className="w-full max-w-[320px] flex flex-col items-center gap-6">
        <span className="w-16 h-16 rounded-full bg-primary/15 border border-primary/50 text-primary flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </span>

        <div className="text-center flex flex-col gap-1">
          <h1 className="text-[20px] font-semibold">SkyNet Kilitli</h1>
          <p className="text-[13px] text-on-surface-variant">
            Devam etmek için 4 haneli PIN kodunu gir.
          </p>
        </div>

        <div className="flex items-center gap-4 my-1" aria-label={`${digits.length} / 4 hane girildi`}>
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full border transition-all ${
                  filled
                    ? 'bg-primary border-primary scale-110'
                    : 'bg-surface-container border-outline'
                }`}
              />
            );
          })}
        </div>

        {error ? (
          <p className="text-[12px] text-primary font-medium min-h-[18px]">{error}</p>
        ) : (
          <span className="min-h-[18px]" />
        )}

        <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
          {KEYS.map((key, idx) => {
            if (!key) return <div key={`empty-${idx}`} />;
            if (key === 'del') {
              return (
                <button
                  key="del"
                  type="button"
                  onClick={() => {
                    setDigits((d) => d.slice(0, -1));
                    setError('');
                  }}
                  aria-label="Sil"
                  className="h-14 rounded-full bg-surface-container border border-outline-variant hover:border-outline flex items-center justify-center text-white active:scale-95 transition-transform cursor-pointer"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => void pushDigit(key)}
                className="h-14 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-[20px] font-semibold text-white active:scale-95 transition-all cursor-pointer tabular-nums"
              >
                {key}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
