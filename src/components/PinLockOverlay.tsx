import { useCallback, useEffect, useRef, useState } from 'react';
import { Delete, Fingerprint, Lock, LogOut, X } from 'lucide-react';
import {
  hasConfiguredBiometric,
  hasConfiguredPin,
  PIN_MAX_FAILED_ATTEMPTS,
  recordPinFailure,
  resetPinFailures,
  verifyBiometricCredential,
  verifyPinLock,
  type PinLockState,
} from '../utils/preferences';

interface PinLockOverlayProps {
  pinState: PinLockState;
  title?: string;
  subtitle?: string;
  onUnlock: () => void;
  onStateChange?: (next: PinLockState) => void;
  onSignOut?: () => void;
  onCancel?: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'];

export function PinLockOverlay({
  pinState,
  title = 'SkyNet Kilitli',
  subtitle,
  onUnlock,
  onStateChange,
  onSignOut,
  onCancel,
}: PinLockOverlayProps) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoPromptedRef = useRef(false);

  const pinConfigured = hasConfiguredPin(pinState);
  const bioConfigured = hasConfiguredBiometric(pinState);
  const lockoutRemainingSec =
    pinState.lockedUntilMs && pinState.lockedUntilMs > nowMs
      ? Math.ceil((pinState.lockedUntilMs - nowMs) / 1000)
      : 0;
  const isLockedOut = lockoutRemainingSec > 0;

  useEffect(() => {
    if (!pinState.lockedUntilMs || pinState.lockedUntilMs <= Date.now()) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timer);
  }, [pinState.lockedUntilMs]);

  const handleBiometricUnlock = useCallback(async () => {
    if (!bioConfigured || !pinState.biometricCredentialId || bioBusy || checking) return;
    setError('');
    setBioBusy(true);
    const result = await verifyBiometricCredential(pinState.biometricCredentialId);
    setBioBusy(false);
    if (result.ok) {
      const cleaned = resetPinFailures(pinState);
      onStateChange?.(cleaned);
      setDigits('');
      onUnlock();
    } else {
      setError(result.error);
    }
  }, [bioBusy, bioConfigured, checking, onStateChange, onUnlock, pinState]);

  useEffect(() => {
    if (autoPromptedRef.current) return;
    if (bioConfigured && pinState.preferBiometricOnOpen !== false && !isLockedOut) {
      autoPromptedRef.current = true;
      const t = window.setTimeout(() => {
        void handleBiometricUnlock();
      }, 220);
      return () => window.clearTimeout(t);
    }
  }, [bioConfigured, handleBiometricUnlock, isLockedOut, pinState.preferBiometricOnOpen]);

  const pushDigit = useCallback(
    async (digit: string) => {
      if (!pinConfigured || checking || bioBusy || isLockedOut || digits.length >= 4) return;
      const next = digits + digit;
      setDigits(next);
      setError('');
      if (next.length === 4) {
        setChecking(true);
        const ok = await verifyPinLock(next, pinState);
        setChecking(false);
        if (ok) {
          const cleaned = resetPinFailures(pinState);
          onStateChange?.(cleaned);
          setDigits('');
          onUnlock();
        } else {
          const updated = recordPinFailure(pinState);
          onStateChange?.(updated);
          setNowMs(Date.now());
          if (updated.lockedUntilMs && updated.lockedUntilMs > Date.now()) {
            setError(`Çok fazla hatalı deneme. Lütfen bekle.`);
          } else {
            const left = Math.max(1, PIN_MAX_FAILED_ATTEMPTS - (updated.failedAttempts ?? 0));
            setError(`PIN hatalı (${left} deneme kaldı).`);
          }
          setDigits('');
        }
      }
    },
    [bioBusy, checking, digits, isLockedOut, onStateChange, onUnlock, pinConfigured, pinState]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onCancel) {
        onCancel();
        return;
      }
      if (!pinConfigured || isLockedOut) return;
      if (/^[0-9]$/.test(e.key)) {
        void pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        setDigits((d) => d.slice(0, -1));
        setError('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLockedOut, onCancel, pinConfigured, pushDigit]);

  const resolvedSubtitle =
    subtitle ||
    (bioConfigured && pinConfigured
      ? 'Devam etmek için biyometrik doğrulama kullan veya 4 haneli PIN gir.'
      : bioConfigured
        ? 'Devam etmek için parmak izi veya yüz tanıma ile doğrula.'
        : 'Devam etmek için 4 haneli PIN kodunu gir.');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Uygulama Kilidi"
      className="fixed inset-0 z-[100] bg-background/98 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-white"
    >
      <div className="w-full max-w-[330px] flex flex-col items-center gap-6">
        <span className="w-16 h-16 rounded-full bg-primary/15 border border-primary/50 text-primary flex items-center justify-center">
          {bioConfigured && !pinConfigured ? (
            <Fingerprint className="w-8 h-8" />
          ) : (
            <Lock className="w-7 h-7" />
          )}
        </span>

        <div className="text-center flex flex-col gap-1.5">
          <h1 className="text-[20px] font-semibold">{title}</h1>
          <p className="text-[13px] text-on-surface-variant leading-relaxed">
            {resolvedSubtitle}
          </p>
        </div>

        {pinConfigured && (
          <div className="flex items-center gap-4 my-0.5" aria-label={`${digits.length} / 4 hane girildi`}>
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
        )}

        <p className="text-[12px] text-primary font-medium min-h-[18px] text-center">
          {isLockedOut
            ? `Çok fazla hatalı deneme. ${lockoutRemainingSec} sn bekle.`
            : error || ''}
        </p>

        {pinConfigured ? (
          <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
            {KEYS.map((key) => {
              if (key === 'bio') {
                if (!bioConfigured) return <div key="bio-empty" />;
                return (
                  <button
                    key="bio"
                    type="button"
                    disabled={bioBusy || checking}
                    onClick={() => void handleBiometricUnlock()}
                    aria-label="Biyometrik ile aç"
                    className="h-14 rounded-full bg-primary/15 border border-primary/50 hover:bg-primary/25 disabled:opacity-50 flex items-center justify-center text-primary active:scale-95 transition-all cursor-pointer"
                  >
                    <Fingerprint className={`w-6 h-6 ${bioBusy ? 'animate-pulse' : ''}`} />
                  </button>
                );
              }
              if (key === 'del') {
                return (
                  <button
                    key="del"
                    type="button"
                    disabled={isLockedOut}
                    onClick={() => {
                      setDigits((d) => d.slice(0, -1));
                      setError('');
                    }}
                    aria-label="Sil"
                    className="h-14 rounded-full bg-surface-container border border-outline-variant hover:border-outline disabled:opacity-40 flex items-center justify-center text-white active:scale-95 transition-transform cursor-pointer"
                  >
                    <Delete className="w-5 h-5" />
                  </button>
                );
              }
              return (
                <button
                  key={key}
                  type="button"
                  disabled={isLockedOut || checking || bioBusy}
                  onClick={() => void pushDigit(key)}
                  className="h-14 rounded-full bg-surface-container border border-outline-variant hover:border-primary disabled:opacity-40 text-[20px] font-semibold text-white active:scale-95 transition-all cursor-pointer tabular-nums"
                >
                  {key}
                </button>
              );
            })}
          </div>
        ) : (
          bioConfigured && (
            <button
              type="button"
              disabled={bioBusy}
              onClick={() => void handleBiometricUnlock()}
              className="w-full max-w-[260px] inline-flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-[14px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
            >
              <Fingerprint className={`w-5 h-5 ${bioBusy ? 'animate-pulse' : ''}`} />
              <span>{bioBusy ? 'Doğrulanıyor...' : 'Biyometrik ile Kilidi Aç'}</span>
            </button>
          )
        )}

        {(onCancel || onSignOut) && (
          <div className="flex items-center gap-4 pt-1">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="inline-flex items-center gap-1.5 text-[12px] text-on-surface-variant hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Vazgeç</span>
              </button>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1.5 text-[12px] text-on-surface-variant hover:text-primary cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Çıkış Yap / Hesap Değiştir</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

