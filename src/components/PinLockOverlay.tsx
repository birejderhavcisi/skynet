import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, Delete, Fingerprint, Lock, LogOut, X } from 'lucide-react';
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

type LockViewMode = 'biometric' | 'pin';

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
  const pinConfigured = hasConfiguredPin(pinState);
  const bioConfigured = hasConfiguredBiometric(pinState);
  const startInBiometric =
    bioConfigured && (!pinConfigured || pinState.preferBiometricOnOpen !== false);

  const [mode, setMode] = useState<LockViewMode>(startInBiometric ? 'biometric' : 'pin');
  const [digits, setDigits] = useState('');
  const [error, setError] = useState('');
  const [fallbackNotice, setFallbackNotice] = useState('');
  const [transitioningToPin, setTransitioningToPin] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const autoPromptedRef = useRef(false);
  const fallbackTimerRef = useRef<number | null>(null);

  const lockoutRemainingSec =
    pinState.lockedUntilMs && pinState.lockedUntilMs > nowMs
      ? Math.ceil((pinState.lockedUntilMs - nowMs) / 1000)
      : 0;
  const isLockedOut = lockoutRemainingSec > 0;

  const clearFallbackTimer = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    setTransitioningToPin(false);
  }, []);

  const triggerShake = useCallback(() => {
    setShakeCount((c) => c + 1);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(90);
      }
    } catch {
      // ignore vibration errors
    }
  }, []);

  const switchToPin = useCallback(
    (notice?: string) => {
      if (!pinConfigured) return;
      clearFallbackTimer();
      setBioBusy(false);
      setError('');
      if (notice) setFallbackNotice(notice);
      setMode('pin');
    },
    [clearFallbackTimer, pinConfigured]
  );

  useEffect(() => {
    return () => clearFallbackTimer();
  }, [clearFallbackTimer]);

  useEffect(() => {
    if (!pinState.lockedUntilMs || pinState.lockedUntilMs <= Date.now()) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
    return () => window.clearInterval(timer);
  }, [pinState.lockedUntilMs]);

  const handleBiometricUnlock = useCallback(async (activeView?: LockViewMode) => {
    if (!bioConfigured || !pinState.biometricCredentialId || bioBusy || checking) return;
    const effectiveView = activeView ?? mode;
    clearFallbackTimer();
    setError('');
    setFallbackNotice('');
    setBioBusy(true);
    const result = await verifyBiometricCredential(pinState.biometricCredentialId);
    setBioBusy(false);
    if (result.ok) {
      const cleaned = resetPinFailures(pinState);
      onStateChange?.(cleaned);
      setDigits('');
      onUnlock();
      return;
    }

    triggerShake();
    if (pinConfigured) {
      setError(result.error);
      setFallbackNotice(`${result.error.replace(/\.$/, '')}. PIN kodunla devam edebilirsin.`);
      if (effectiveView === 'biometric') {
        setTransitioningToPin(true);
        fallbackTimerRef.current = window.setTimeout(() => {
          fallbackTimerRef.current = null;
          setTransitioningToPin(false);
          setError('');
          setMode('pin');
        }, 850);
      } else {
        setError('');
      }
    } else {
      setError(result.error);
    }
  }, [
    bioBusy,
    bioConfigured,
    checking,
    clearFallbackTimer,
    mode,
    onStateChange,
    onUnlock,
    pinConfigured,
    pinState,
    triggerShake,
  ]);

  useEffect(() => {
    if (autoPromptedRef.current) return;
    if (bioConfigured && pinState.preferBiometricOnOpen !== false && !isLockedOut) {
      autoPromptedRef.current = true;
      const t = window.setTimeout(() => {
        void handleBiometricUnlock();
      }, 240);
      return () => window.clearTimeout(t);
    }
  }, [bioConfigured, handleBiometricUnlock, isLockedOut, pinState.preferBiometricOnOpen]);

  const pushDigit = useCallback(
    async (digit: string) => {
      if (!pinConfigured || mode !== 'pin' || checking || bioBusy || isLockedOut || digits.length >= 4) return;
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
          triggerShake();
          if (updated.lockedUntilMs && updated.lockedUntilMs > Date.now()) {
            setError('Çok fazla hatalı deneme. Lütfen bekle.');
          } else {
            const left = Math.max(1, PIN_MAX_FAILED_ATTEMPTS - (updated.failedAttempts ?? 0));
            setError(`PIN hatalı (${left} deneme kaldı).`);
          }
          setDigits('');
        }
      }
    },
    [bioBusy, checking, digits, isLockedOut, mode, onStateChange, onUnlock, pinConfigured, pinState, triggerShake]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onCancel) {
        onCancel();
        return;
      }
      if (!pinConfigured || isLockedOut) return;
      if (/^[0-9]$/.test(e.key)) {
        if (mode === 'biometric') {
          switchToPin();
        }
        void pushDigit(e.key);
      } else if (e.key === 'Backspace' && mode === 'pin') {
        setDigits((d) => d.slice(0, -1));
        setError('');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isLockedOut, mode, onCancel, pinConfigured, pushDigit, switchToPin]);

  const isBioView = mode === 'biometric' && bioConfigured;
  const resolvedSubtitle =
    subtitle ||
    (isBioView
      ? transitioningToPin
        ? 'Alternatif PIN girişine geçiliyor...'
        : bioBusy
          ? 'Cihazındaki sensörle kimliğin doğrulanıyor...'
          : 'Devam etmek için parmak izi veya yüz tanıma ile doğrula.'
      : bioConfigured && pinConfigured
        ? '4 haneli PIN kodunu gir veya biyometrik doğrulamayı dene.'
        : 'Devam etmek için 4 haneli PIN kodunu gir.');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Uygulama Kilidi"
      className="fixed inset-0 z-[100] bg-background/98 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-white skynet-backdrop-in"
    >
      <div className="w-full max-w-[330px] flex flex-col items-center gap-5">
        {/* Animated top lock / fingerprint emblem */}
        <div
          key={`icon-${mode}-${shakeCount}`}
          className={`relative flex items-center justify-center ${
            isBioView && shakeCount > 0 ? 'skynet-lock-shake' : ''
          }`}
        >
          {isBioView && bioBusy && (
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full border border-primary/60 skynet-bio-ring"
            />
          )}
          <span
            key={mode}
            className={`relative w-16 h-16 rounded-full border flex items-center justify-center transition-colors skynet-lock-icon-swap ${
              transitioningToPin
                ? 'bg-highlight-yellow/15 border-highlight-yellow/60 text-highlight-yellow'
                : 'bg-primary/15 border-primary/50 text-primary'
            }`}
          >
            {isBioView ? (
              <Fingerprint className={`w-8 h-8 ${bioBusy ? 'animate-pulse' : ''}`} />
            ) : (
              <Lock className="w-7 h-7" />
            )}
          </span>
        </div>

        <div className="text-center flex flex-col gap-1.5">
          <h1 className="text-[20px] font-semibold">{title}</h1>
          <p className="text-[13px] text-on-surface-variant leading-relaxed transition-opacity duration-200">
            {resolvedSubtitle}
          </p>
        </div>

        {/* Biometric View */}
        {isBioView ? (
          <div key="bio-view" className="w-full flex flex-col items-center gap-4 skynet-lock-morph">
            <div
              role="status"
              aria-live="polite"
              className="w-full min-h-[42px] flex items-center justify-center"
            >
              {error ? (
                <div
                  className={`w-full rounded-[16px] px-3.5 py-2.5 text-[12px] leading-snug border flex items-start gap-2 skynet-toast-in ${
                    transitioningToPin
                      ? 'bg-highlight-yellow/10 border-highlight-yellow/40 text-highlight-yellow'
                      : 'bg-primary/10 border-primary/40 text-primary'
                  }`}
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium">{error}</p>
                    {transitioningToPin && (
                      <p className="text-[11px] opacity-90 mt-0.5">
                        Alternatif PIN ekranı açılıyor...
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </div>

            {transitioningToPin && pinConfigured ? (
              <div className="w-full max-w-[260px] h-1.5 rounded-full bg-surface-container border border-outline-variant overflow-hidden">
                <div className="h-full bg-highlight-yellow rounded-full animate-pulse w-full" />
              </div>
            ) : null}

            <button
              type="button"
              disabled={bioBusy || isLockedOut}
              onClick={() => void handleBiometricUnlock()}
              className="w-full max-w-[260px] inline-flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-[14px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
            >
              <Fingerprint className={`w-5 h-5 ${bioBusy ? 'animate-pulse' : ''}`} />
              <span>
                {bioBusy
                  ? 'Doğrulanıyor...'
                  : error
                    ? 'Biyometrik Tekrar Dene'
                    : 'Biyometrik ile Kilidi Aç'}
              </span>
            </button>

            {pinConfigured && (
              <button
                type="button"
                onClick={() =>
                  switchToPin(
                    error
                      ? `${error.replace(/\.$/, '')}. PIN kodunla devam edebilirsin.`
                      : 'Alternatif PIN girişine geçildi.'
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-full bg-surface-container border border-outline-variant hover:border-primary/60 text-white text-[13px] font-medium active:scale-[0.98] transition-all cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-primary" />
                <span>PIN ile Giriş Yap</span>
                <ArrowRight className="w-3.5 h-3.5 text-on-surface-variant" />
              </button>
            )}
          </div>
        ) : (
          /* PIN View (with optional smooth fallback notice & biometric retry chip) */
          <div key="pin-view" className="w-full flex flex-col items-center gap-4 skynet-lock-morph">
            {fallbackNotice && (
              <div
                role="status"
                aria-live="polite"
                className="w-full rounded-[16px] bg-highlight-yellow/10 border border-highlight-yellow/35 px-3.5 py-2 text-[11px] text-highlight-yellow flex items-start gap-2 skynet-dropdown-in"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span className="leading-snug">{fallbackNotice}</span>
              </div>
            )}

            <div
              key={`dots-${shakeCount}`}
              className={`flex items-center gap-4 my-0.5 ${
                shakeCount > 0 && error ? 'skynet-lock-shake' : ''
              }`}
              aria-label={`${digits.length} / 4 hane girildi`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < digits.length;
                return (
                  <span
                    key={idx}
                    className={`w-4 h-4 rounded-full border transition-all duration-150 ${
                      filled
                        ? 'bg-primary border-primary scale-110'
                        : 'bg-surface-container border-outline'
                    }`}
                  />
                );
              })}
            </div>

            <p
              role="status"
              aria-live="polite"
              className="text-[12px] text-primary font-medium min-h-[18px] text-center"
            >
              {isLockedOut
                ? `Çok fazla hatalı deneme. ${lockoutRemainingSec} sn bekle.`
                : error || ''}
            </p>

            <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
              {KEYS.map((key) => {
                if (key === 'bio') {
                  if (!bioConfigured) return <div key="bio-empty" />;
                  return (
                    <button
                      key="bio"
                      type="button"
                      disabled={bioBusy || checking || isLockedOut}
                      onClick={() => {
                        setError('');
                        setFallbackNotice('');
                        setMode('biometric');
                        void handleBiometricUnlock('biometric');
                      }}
                      aria-label="Biyometrik ile aç"
                      title="Biyometrik doğrulamayı dene"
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
          </div>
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


