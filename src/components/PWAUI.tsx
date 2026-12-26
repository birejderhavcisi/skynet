import { useEffect, useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIOSGuide]);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          compact
            ? 'w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-surface-container border border-primary/50 text-white hover:bg-primary hover:border-primary text-[12px] font-medium transition-colors cursor-pointer'
            : 'w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-full bg-primary/15 border border-primary/50 text-primary hover:bg-primary hover:text-white text-[14px] font-semibold transition-colors cursor-pointer'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span className="whitespace-nowrap">Uygulamayı Yükle</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-surface-container border border-outline-variant text-white hover:border-primary text-[12px] font-medium transition-colors cursor-pointer'
              : 'w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-white text-[14px] font-semibold transition-colors cursor-pointer'
          }
        >
          <Share className="w-4 h-4 text-primary shrink-0" />
          <span className="whitespace-nowrap">Ana Ekrana Ekle</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ana Ekrana Ekle"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
            className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="skynet-modal-in w-full max-w-[360px] rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[17px] font-semibold text-white">
                  iPhone / iPad&apos;e Yükle
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Kapat"
                  className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[13px] leading-[20px] text-on-surface-variant">
                1. Safari alt çubuğundaki <strong className="text-white">Paylaş</strong> simgesine dokun.
                <br />
                2. Aşağı kaydırıp <strong className="text-white">Ana Ekrana Ekle</strong> seçeneğini seç.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-3 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[70] flex items-center gap-2 rounded-full bg-highlight-yellow text-background px-4 py-1.5 text-[12px] font-semibold shadow-xl"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Çevrimdışı mod — önbellek kullanılıyor</span>
    </div>
  );
}
