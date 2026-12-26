import { useState } from 'react';
import { AtSign, Lock, User } from 'lucide-react';
import { SkyNetLogo } from '../SkyNetLogo';
import { normalizeDesiredHandle } from '../../utils/chatLogic';

interface UsernameOnboardingModalProps {
  defaultName: string;
  defaultHandleSuggestion: string;
  email?: string | null;
  busy?: boolean;
  onSubmit: (name: string, handle: string) => Promise<void> | void;
  onSignOut: () => void;
}

export function UsernameOnboardingModal({
  defaultName,
  defaultHandleSuggestion,
  email,
  busy = false,
  onSubmit,
  onSignOut,
}: UsernameOnboardingModalProps) {
  const [name, setName] = useState(defaultName.trim());
  const [handleInput, setHandleInput] = useState(
    defaultHandleSuggestion.replace(/^@+/, '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 28)
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [handleError, setHandleError] = useState<string | null>(null);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim();
    let hasErr = false;
    if (!cleanedName) {
      setNameError('İsim boş bırakılamaz.');
      hasErr = true;
    } else {
      setNameError(null);
    }

    const parsed = normalizeDesiredHandle(handleInput);
    if (!parsed.ok) {
      setHandleError(parsed.error);
      hasErr = true;
    } else {
      setHandleError(null);
    }

    if (hasErr || !parsed.ok) return;
    await onSubmit(cleanedName, parsed.handle);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Profilini Oluştur"
      className="fixed inset-0 z-[90] bg-background flex flex-col items-center justify-center p-5 overflow-y-auto"
    >
      <div className="w-full max-w-[400px] rounded-[28px] bg-surface-elevated border border-outline-variant p-6 sm:p-7 flex flex-col gap-5 shadow-2xl">
        <div className="flex flex-col items-center text-center gap-2.5">
          <SkyNetLogo className="w-12 h-12" />
          <h1 className="text-[20px] font-semibold text-white">SkyNet’e Hoş Geldin</h1>
          <p className="text-[13px] text-on-surface-variant leading-relaxed">
            {email ? `${email} hesabınla` : 'İlk girişin için'} görünen adını ve kalıcı kullanıcı adını seç.
          </p>
        </div>

        <form onSubmit={(e) => void handleFormSubmit(e)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="onboard-name" className="text-[12px] text-on-surface-variant px-1">
              İsim
            </label>
            <div className="relative flex items-center">
              <User className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
              <input
                id="onboard-name"
                type="text"
                required
                maxLength={32}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (nameError && e.target.value.trim()) setNameError(null);
                }}
                placeholder="Adın veya takma adın"
                className={`w-full rounded-full bg-surface-container border pl-10 pr-4 py-3 text-[14px] text-white placeholder:text-on-surface-variant focus:outline-none ${
                  nameError ? 'border-primary' : 'border-outline-variant focus:border-primary'
                }`}
              />
            </div>
            {nameError && <span className="text-[11px] text-primary px-2">{nameError}</span>}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="onboard-handle" className="text-[12px] text-on-surface-variant px-1 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-highlight-yellow" />
              <span>Kalıcı Kullanıcı Adı</span>
            </label>
            <div className="relative flex items-center">
              <AtSign className="w-4 h-4 text-primary absolute left-4 pointer-events-none" />
              <input
                id="onboard-handle"
                type="text"
                required
                maxLength={28}
                autoCapitalize="none"
                autoCorrect="off"
                value={handleInput}
                onChange={(e) => {
                  setHandleInput(e.target.value.toLowerCase().replace(/^@+/, ''));
                  if (handleError) setHandleError(null);
                }}
                placeholder="kullanici_adi"
                className={`w-full rounded-full bg-surface-container border pl-10 pr-4 py-3 text-[14px] text-white placeholder:text-on-surface-variant focus:outline-none ${
                  handleError ? 'border-primary' : 'border-outline-variant focus:border-primary'
                }`}
              />
            </div>
            {handleError ? (
              <span className="text-[11px] text-primary px-2">{handleError}</span>
            ) : (
              <span className="text-[11px] text-on-surface-variant px-2">
                İlk seçimde sabitlenir, daha sonra değiştirilemez. İsim istediğin zaman güncellenebilir.
              </span>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-1 w-full rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white font-semibold text-[14px] py-3 active:scale-[0.98] transition-all cursor-pointer"
          >
            {busy ? 'Kaydediliyor...' : 'Devam Et'}
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onSignOut}
            className="w-full py-2 text-[12px] text-on-surface-variant hover:text-white transition-colors cursor-pointer"
          >
            Farklı hesapla giriş yap
          </button>
        </form>
      </div>
    </div>
  );
}
