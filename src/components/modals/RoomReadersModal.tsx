import { useEffect } from 'react';
import { CheckCheck, X } from 'lucide-react';
import type { RoomMemberRead } from '../../types';
import { SafeImage } from '../SkyNetLogo';

interface RoomReadersModalProps {
  readers: RoomMemberRead[];
  totalMembers: number;
  messagePreview?: string;
  onOpenProfile?: (uid: string) => void;
  onClose: () => void;
}

export function RoomReadersModal({
  readers,
  totalMembers,
  messagePreview,
  onOpenProfile,
  onClose,
}: RoomReadersModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const targetCount = Math.max(readers.length, Math.max(0, totalMembers - 1));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mesajı Okuyanlar"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[380px] max-h-[75vh] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-3.5 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-white flex items-center gap-1.5">
              <CheckCheck className="w-4 h-4 text-primary shrink-0" />
              <span className="tabular-nums">
                Okuyanlar ({readers.length}
                {targetCount > 0 ? `/${targetCount}` : ''})
              </span>
            </h2>
            {messagePreview && (
              <p className="text-[12px] text-on-surface-variant truncate mt-0.5">
                {messagePreview}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2">
          {readers.length === 0 ? (
            <p className="text-[13px] text-on-surface-variant text-center py-6">
              Bu mesajı henüz kimse okumadı.
            </p>
          ) : (
            readers
              .slice()
              .sort((a, b) => b.lastReadAtMs - a.lastReadAtMs)
              .map((reader) => (
                <button
                  key={reader.uid}
                  type="button"
                  onClick={() => {
                    if (onOpenProfile) {
                      onClose();
                      onOpenProfile(reader.uid);
                    }
                  }}
                  className="flex items-center gap-3 p-2.5 rounded-[16px] bg-surface-container border border-outline-variant hover:border-primary/60 text-left transition-colors cursor-pointer"
                >
                  <SafeImage
                    src={reader.avatar}
                    alt={reader.name}
                    fallbackLabel={reader.name}
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-white truncate">
                      {reader.name}
                    </p>
                    <p className="text-[11px] text-on-surface-variant truncate">
                      {reader.handle}
                    </p>
                  </div>
                  {reader.lastReadAtMs > 0 && (
                    <span className="text-[11px] text-on-surface-variant tabular-nums shrink-0">
                      {new Date(reader.lastReadAtMs).toLocaleTimeString('tr-TR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </button>
              ))
          )}
        </div>
      </div>
    </div>
  );
}
