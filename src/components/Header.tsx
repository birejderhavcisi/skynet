import { useEffect, useRef, useState } from 'react';
import { Bell, Hash } from 'lucide-react';
import type { AppNotification, RouteName } from '../types';
import { SafeImage, SkyNetLogo } from './SkyNetLogo';

interface HeaderProps {
  notifications: AppNotification[];
  onMarkAllRead: () => void;
  onMarkNotificationRead?: (id: string) => void;
  onOpenNotification?: (item: AppNotification) => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
  pageTitle?: string;
}

export function Header({
  notifications,
  onMarkAllRead,
  onMarkNotificationRead,
  onOpenNotification,
  onNavigate,
  pageTitle,
}: HeaderProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const unreadCount = notifications.filter((n) => n.unread).length;

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  return (
    <div className="w-full bg-[radial-gradient(ellipse_80%_95%_at_50%_15%,rgba(255,255,255,0.16)_0%,rgba(255,255,255,0.05)_48%,transparent_82%)]">
      <header className="flex items-center justify-between px-5 sm:px-6 lg:px-8 pt-4 pb-5 lg:pt-6 lg:pb-6">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2.5 lg:hidden cursor-pointer"
        >
          <SkyNetLogo className="w-8 h-8 shrink-0" />
          <h1 className="text-[24px] leading-[30px] tracking-[-0.3px] font-light text-white whitespace-nowrap shrink-0">
            SkyNet
          </h1>
        </button>

        <div className="hidden lg:flex items-center gap-3 min-w-0">
          <h1 className="text-[24px] leading-[30px] tracking-[-0.3px] font-semibold text-white truncate">
            {pageTitle || 'Ana Ekran'}
          </h1>
        </div>

        <div className="relative shrink-0" ref={wrapRef}>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label="Bildirimler"
            aria-expanded={open}
            className="relative inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container-high/60 border border-outline-variant text-white hover:border-primary active:scale-95 transition-all duration-150 cursor-pointer"
          >
            <Bell className="w-[18px] h-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-primary" />
            )}
          </button>

          {open && (
            <div
              role="dialog"
              aria-label="Bildirimler"
              className="skynet-dropdown-in absolute right-0 mt-2 w-72 sm:w-80 rounded-[24px] bg-surface-container border border-outline-variant shadow-2xl p-3 z-40 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between pb-2 px-1 border-b border-outline-variant">
                <span className="text-[14px] font-semibold text-white">
                  Bildirimler
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-[12px] text-primary hover:text-primary-hover font-medium cursor-pointer"
                  >
                    Okundu işaretle
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <div className="py-6 px-3 text-center text-[13px] text-on-surface-variant">
                  Henüz bildirimin yok.
                </div>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (onOpenNotification) {
                        onOpenNotification(item);
                        return;
                      }
                      if (item.unread) onMarkNotificationRead?.(item.id);
                      onNavigate(item.targetRoute, item.targetId);
                    }}
                    className="flex items-start gap-2.5 p-2 rounded-[12px] hover:bg-surface-container-high transition-colors text-left cursor-pointer"
                  >
                    {item.avatar ? (
                      <SafeImage
                        src={item.avatar}
                        alt={item.title}
                        fallbackLabel={item.title}
                        className="w-8 h-8 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-8 h-8 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center shrink-0 text-highlight-yellow">
                        <Hash className="w-4 h-4" />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-[18px] text-white truncate">
                        {item.title}
                      </p>
                      <span className="text-[12px] text-on-surface-variant">
                        {item.time}
                      </span>
                    </div>
                    {item.unread && (
                      <span className="w-2 h-2 rounded-full bg-primary mt-1.5 shrink-0" />
                    )}
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </header>
    </div>
  );
}
