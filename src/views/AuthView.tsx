import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { SkyNetLogo } from '../components/SkyNetLogo';
import { hasConfiguredBiometric, hasConfiguredPin, type PinLockState } from '../utils/preferences';

type AuthTab = 'login' | 'signup' | 'reset';

interface AuthViewProps {
  onGoogleLogin: () => Promise<void> | void;
  onEmailLogin: (email: string, password: string) => Promise<void> | void;
  onEmailSignUp: (
    name: string,
    email: string,
    password: string,
    username?: string
  ) => Promise<void> | void;
  onPasswordReset: (email: string) => Promise<boolean>;
  onResendVerification?: () => Promise<boolean>;
  onRefreshVerification?: () => Promise<boolean>;
  onSignOut?: () => void;
  onClearMessages?: () => void;
  pendingVerificationEmail?: string | null;
  authBusy?: boolean;
  authError?: string | null;
  authSuccess?: string | null;
  deviceLock?: PinLockState | null;
  deviceLockVerified?: boolean;
  onRequestDeviceUnlock?: () => void;
  onClearDeviceLock?: () => void;
}

export function AuthView({
  onGoogleLogin,
  onEmailLogin,
  onEmailSignUp,
  onPasswordReset,
  onResendVerification,
  onRefreshVerification,
  onSignOut,
  onClearMessages,
  pendingVerificationEmail,
  authBusy = false,
  authError,
  authSuccess,
  deviceLock = null,
  deviceLockVerified = false,
  onRequestDeviceUnlock,
  onClearDeviceLock,
}: AuthViewProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [clearLockConfirm, setClearLockConfirm] = useState(false);

  const hasDevicePin = hasConfiguredPin(deviceLock);
  const hasDeviceBio = hasConfiguredBiometric(deviceLock);
  const showDeviceLockCard = Boolean(
    deviceLock && deviceLock.requireOnRelogin !== false && (hasDevicePin || hasDeviceBio) && tab === 'login'
  );

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setLocalError(null);
    setPassword('');
    setConfirmPassword('');
    onClearMessages?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearMessages?.();

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setLocalError('Geçerli bir e-posta adresi gir.');
      return;
    }

    if (tab === 'reset') {
      await onPasswordReset(cleanEmail);
      return;
    }

    if (password.length < 6) {
      setLocalError('Şifre en az 6 karakter olmalı.');
      return;
    }

    if (tab === 'signup') {
      if (!name.trim()) {
        setLocalError('İsim boş bırakılamaz.');
        return;
      }
      const cleanHandle = username
        .trim()
        .replace(/^@+/, '')
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, '')
        .slice(0, 30);
      if (!cleanHandle || cleanHandle.length < 2) {
        setLocalError('En az 2 karakterlik geçerli bir kullanıcı adı seç.');
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Şifreler eşleşmiyor.');
        return;
      }
      await onEmailSignUp(name.trim(), cleanEmail, password, cleanHandle);
      return;
    }

    await onEmailLogin(cleanEmail, password);
  };

  const errorText = localError || authError;

  // Email verification holding screen for newly registered email/password users
  if (pendingVerificationEmail) {
    return (
      <div className="relative min-h-dvh w-full flex flex-col justify-between bg-background overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(ellipse_75%_65%_at_50%_0%,rgba(255,0,102,0.24),transparent)] pointer-events-none"
        />

        <main className="relative z-10 flex-1 flex items-center justify-center px-6 py-10">
          <div className="w-full max-w-[420px] flex flex-col gap-7 skynet-page-in">
            <div className="flex flex-col items-center text-center gap-3">
              <div className="relative flex items-center justify-center w-20 h-20 rounded-[24px] bg-surface-container border border-outline-variant shadow-2xl">
                <Mail className="w-9 h-9 text-primary" />
              </div>
              <h1 className="text-[26px] font-semibold text-white">
                E-postanı Doğrula
              </h1>
              <p className="text-[13px] text-on-surface-variant max-w-[320px] leading-relaxed">
                <span className="text-white font-medium">{pendingVerificationEmail}</span>{' '}
                adresine doğrulama bağlantısı gönderdik. Bağlantıya tıkladıktan sonra devam edebilirsin.
              </p>
            </div>

            <div className="rounded-[28px] bg-surface-container border border-outline-variant p-6 flex flex-col gap-4 shadow-2xl">
              {errorText && (
                <p className="text-[12px] text-primary text-center bg-primary/10 border border-primary/30 rounded-[14px] px-3 py-2">
                  {errorText}
                </p>
              )}
              {authSuccess && (
                <p className="text-[12px] text-status-connected text-center bg-status-connected/10 border border-status-connected/30 rounded-[14px] px-3 py-2 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{authSuccess}</span>
                </p>
              )}

              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onRefreshVerification?.()}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-[14px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${authBusy ? 'animate-spin' : ''}`} />
                <span>{authBusy ? 'Kontrol ediliyor...' : 'Doğruladım, Devam Et'}</span>
              </button>

              <button
                type="button"
                disabled={authBusy || resendCooldown > 0}
                onClick={() => {
                  void onResendVerification?.().then((ok) => {
                    if (ok) setResendCooldown(30);
                  });
                }}
                className="w-full py-3 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary disabled:opacity-50 text-white text-[13px] font-medium transition-colors cursor-pointer"
              >
                {resendCooldown > 0
                  ? `Tekrar gönder (${resendCooldown}s)`
                  : 'Doğrulama Postasını Tekrar Gönder'}
              </button>

              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center justify-center gap-1.5 py-2 text-[12px] text-on-surface-variant hover:text-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Çıkış yap / farklı hesap kullan</span>
              </button>
            </div>
          </div>
        </main>

        <footer className="relative z-10 px-6 pb-8 text-center">
          <p className="text-[12px] text-on-surface-variant">
            Postayı göremiyorsan gereksiz (spam) klasörünü kontrol et.
          </p>
        </footer>
      </div>
    );
  }

  return (
    <div className="relative min-h-dvh w-full flex flex-col justify-between bg-background overflow-hidden">
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(ellipse_75%_65%_at_50%_0%,rgba(255,0,102,0.24),transparent)] pointer-events-none"
      />

      <main className="relative z-10 flex-1 flex items-center justify-center px-5 py-8 sm:py-10">
        <div className="w-full max-w-[420px] flex flex-col gap-6 skynet-page-in">
          {/* Brand Hero */}
          <div className="flex flex-col items-center text-center gap-3">
            <div className="relative flex items-center justify-center w-20 h-20 rounded-[24px] bg-surface-container border border-outline-variant shadow-2xl">
              <span
                aria-hidden="true"
                className="absolute inset-2 rounded-[18px] bg-primary/20 blur-md"
              />
              <SkyNetLogo className="relative w-12 h-12" />
            </div>
            <div className="flex flex-col gap-1">
              <h1 className="text-[32px] leading-tight font-light tracking-tight text-white">
                SkyNet
              </h1>
              <p className="text-[13px] text-on-surface-variant max-w-[300px]">
                {tab === 'login'
                  ? 'Gerçek zamanlı odalara ve birebir sohbetlere bağlanmak için giriş yap.'
                  : tab === 'signup'
                    ? 'Dakikalar içinde hesabını oluştur ve SkyNet’e katıl.'
                    : 'Şifre sıfırlama bağlantısı için kayıtlı e-posta adresini yaz.'}
              </p>
            </div>
          </div>

          {/* Device Lock Quick Entry Card (retained after sign-out when requireOnRelogin is enabled) */}
          {showDeviceLockCard && onRequestDeviceUnlock && (
            <div className="rounded-[24px] bg-surface-container border border-primary/40 p-4 sm:p-5 flex flex-col gap-3 shadow-2xl">
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-full bg-primary/15 border border-primary/40 text-primary flex items-center justify-center shrink-0">
                  {hasDeviceBio ? <Fingerprint className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-white">
                    {deviceLockVerified ? 'Cihaz Kilidi Doğrulandı' : 'PIN / Biyometrik ile Giriş'}
                  </p>
                  <p className="text-[12px] text-on-surface-variant leading-relaxed mt-0.5">
                    {deviceLockVerified
                      ? 'Güvenli bulut oturumunu tamamlamak için aşağıdan hesabına giriş yap.'
                      : 'Bu cihazda kayıtlı kilit aktif. Doğruladıktan sonra Google veya e-posta ile oturumun yenilenir.'}
                  </p>
                </div>
              </div>

              {!deviceLockVerified && (
                <button
                  type="button"
                  onClick={onRequestDeviceUnlock}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
                >
                  {hasDeviceBio ? <Fingerprint className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  <span>
                    {hasDeviceBio && hasDevicePin
                      ? 'Biyometrik veya PIN ile Doğrula'
                      : hasDeviceBio
                        ? 'Biyometrik ile Doğrula'
                        : 'PIN ile Doğrula'}
                  </span>
                </button>
              )}

              {onClearDeviceLock && (
                clearLockConfirm ? (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-outline-variant/60">
                    <span className="text-[11px] text-on-surface-variant">
                      Bu cihazdaki kilit temizlensin mi?
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setClearLockConfirm(false)}
                        className="text-[11px] text-on-surface-variant hover:text-white cursor-pointer"
                      >
                        Vazgeç
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setClearLockConfirm(false);
                          onClearDeviceLock();
                        }}
                        className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                      >
                        Temizle
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setClearLockConfirm(true)}
                    className="self-center text-[11px] text-on-surface-variant hover:text-white cursor-pointer"
                  >
                    Farklı hesap / bu cihazdaki kilidi kaldır
                  </button>
                )
              )}
            </div>
          )}

          {/* Auth Card */}
          <div className="rounded-[28px] bg-surface-container border border-outline-variant p-5 sm:p-6 flex flex-col gap-4 shadow-2xl">
            {tab !== 'reset' ? (
              <div
                role="tablist"
                aria-label="Giriş veya kayıt"
                className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-background border border-outline-variant"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'login'}
                  onClick={() => switchTab('login')}
                  className={`py-2 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                    tab === 'login'
                      ? 'bg-primary text-white'
                      : 'text-on-surface-variant hover:text-white'
                  }`}
                >
                  Giriş Yap
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'signup'}
                  onClick={() => switchTab('signup')}
                  className={`py-2 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                    tab === 'signup'
                      ? 'bg-primary text-white'
                      : 'text-on-surface-variant hover:text-white'
                  }`}
                >
                  Kaydol
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => switchTab('login')}
                className="inline-flex items-center gap-1.5 text-[13px] font-medium text-on-surface-variant hover:text-white self-start cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Giriş ekranına dön</span>
              </button>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
              {tab === 'signup' && (
                <>
                  <div className="relative flex items-center">
                    <UserIcon className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Adın (görünen isim)"
                      autoComplete="name"
                      className="w-full rounded-full bg-background border border-outline-variant pl-11 pr-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <div className="relative flex items-center">
                      <AtSign className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
                      <input
                        type="text"
                        required
                        maxLength={30}
                        value={username}
                        onChange={(e) =>
                          setUsername(
                            e.target.value
                              .replace(/^@+/, '')
                              .toLowerCase()
                              .replace(/[^a-z0-9_.-]/g, '')
                          )
                        }
                        placeholder="kullaniciadi"
                        autoComplete="username"
                        className="w-full rounded-full bg-background border border-outline-variant pl-11 pr-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                      />
                    </div>
                    <span className="text-[11px] text-on-surface-variant px-3">
                      Kullanıcı adı ilk seçimden sonra değiştirilemez.
                    </span>
                  </div>
                </>
              )}

              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-posta adresin"
                  autoComplete="email"
                  className="w-full rounded-full bg-background border border-outline-variant pl-11 pr-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
              </div>

              {tab !== 'reset' && (
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={tab === 'signup' ? 'Şifre (en az 6 karakter)' : 'Şifren'}
                    autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-full bg-background border border-outline-variant pl-11 pr-11 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                    className="absolute right-3 w-7 h-7 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              )}

              {tab === 'signup' && (
                <div className="relative flex items-center">
                  <Lock className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Şifre (tekrar)"
                    autoComplete="new-password"
                    className="w-full rounded-full bg-background border border-outline-variant pl-11 pr-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                  />
                </div>
              )}

              {tab === 'login' && (
                <button
                  type="button"
                  onClick={() => switchTab('reset')}
                  className="text-[12px] text-primary hover:underline self-end px-1 cursor-pointer"
                >
                  Şifremi unuttum
                </button>
              )}

              {errorText && (
                <p className="text-[12px] text-primary text-center bg-primary/10 border border-primary/30 rounded-[14px] px-3 py-2">
                  {errorText}
                </p>
              )}
              {authSuccess && (
                <p className="text-[12px] text-status-connected text-center bg-status-connected/10 border border-status-connected/30 rounded-[14px] px-3 py-2 flex items-center justify-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{authSuccess}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="mt-0.5 w-full py-3.5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-[14px] font-semibold active:scale-[0.98] transition-all cursor-pointer"
              >
                {authBusy
                  ? 'İşleniyor...'
                  : tab === 'login'
                    ? 'Giriş Yap'
                    : tab === 'signup'
                      ? 'Kaydol ve Doğrulama Gönder'
                      : 'Sıfırlama Bağlantısı Gönder'}
              </button>
            </form>

            {tab !== 'reset' && (
              <>
                <div className="flex items-center gap-3 py-0.5">
                  <span className="h-px flex-1 bg-outline-variant" />
                  <span className="text-[11px] text-on-surface-variant">veya</span>
                  <span className="h-px flex-1 bg-outline-variant" />
                </div>

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void onGoogleLogin()}
                  className="w-full inline-flex items-center justify-center gap-3 py-3 px-5 rounded-full bg-white text-[#121212] hover:bg-white/90 disabled:opacity-60 active:scale-[0.98] transition-all text-[13px] font-semibold cursor-pointer shadow-lg"
                >
                  <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
                    <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3.01h3.87c2.26-2.08 3.58-5.15 3.58-8.84Z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3.01c-1.07.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A11.99 11.99 0 0 0 12 24Z" />
                    <path fill="#FBBC05" d="M5.27 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.37-2.28v-3.1H1.27A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4-3.1Z" />
                    <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.27 6.62l4 3.1c.95-2.85 3.6-4.96 6.73-4.96Z" />
                  </svg>
                  <span>Google ile Devam Et</span>
                </button>
              </>
            )}

            <div className="flex items-start gap-2 text-[11px] text-on-surface-variant leading-relaxed px-1 pt-1">
              <ShieldCheck className="w-4 h-4 text-status-connected shrink-0 mt-0.5" />
              <span>
                {tab === 'reset'
                  ? 'Sıfırlama bağlantısı gelen kutuna ulaşmazsa gereksiz (spam) klasörünü kontrol et.'
                  : 'E-posta ile kayıt olduğunda doğrulama bağlantısı gönderilir; hesabını doğruladıktan sonra tüm odalar ve sohbetler açılır.'}
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-6 pb-6 text-center">
        <p className="text-[12px] text-on-surface-variant">
          SkyNet Neon Noir · Gerçek zamanlı güvenli sohbet
        </p>
      </footer>
    </div>
  );
}
