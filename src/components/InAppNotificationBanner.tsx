import { useEffect } from 'react';
import { Bell, MessageCircle, Users, X } from 'lucide-react';
import type { AppNotification } from '../types';
import { SafeImage } from './SkyNetLogo';

interface InAppNotificationBannerProps {
  notification: AppNotification;
  onOpen: (notif: AppNotification) => void;
  onDismiss: () => void;
  durationMs?: number;
}

export function InAppNotificationBanner({
  notification,
  onOpen,
  onDismiss,
  durationMs = 4500,
}: InAppNotificationBannerProps) {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, durationMs);
    return () => window.clearTimeout(timer);
  }, [notification.id, onDismiss, durationMs]);

  const Icon =
    notification.type === 'room'
      ? Users
      : notification.type === 'invite'
        ? Bell
        : MessageCircle;

  return (
    <div
      key={notification.id}
      role="alert"
      aria-live="assertive"
      className="fixed top-3 inset-x-3 sm:left-auto sm:right-4 sm:w-[360px] z-[80] skynet-banner-in"
    >
      <div className="flex items-center gap-3 p-3 rounded-[20px] bg-surface-container-high/95 backdrop-blur-xl border border-primary/45 shadow-2xl shadow-black/60">
        <button
          type="button"
          onClick={() => onOpen(notification)}
          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
        >
          <span className="relative shrink-0">
            {notification.avatar ? (
              <SafeImage
                src={notification.avatar}
                alt={notification.title}
                fallbackLabel={notification.title}
                className="w-10 h-10 rounded-full object-cover border border-outline-variant"
              />
            ) : (
              <span className="w-10 h-10 rounded-full bg-primary/20 text-primary flex items-center justify-center border border-primary/40">
                <Icon className="w-5 h-5" />
              </span>
            )}
            <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-primary text-white flex items-center justify-center border border-surface-container-high">
              <Icon className="w-2.5 h-2.5" />
            </span>
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-primary truncate">
                SkyNet · Yeni bildirim
              </span>
              <span className="text-[11px] text-on-surface-variant shrink-0 tabular-nums">
                {notification.time}
              </span>
            </div>
            <p className="text-[13px] font-medium text-white line-clamp-2 leading-[18px] mt-0.5">
              {notification.title}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Bildirimi kapat"
          className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white hover:bg-white/10 shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
