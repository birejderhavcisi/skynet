import { useEffect } from 'react';
import {
  Copy,
  CornerUpLeft,
  Forward,
  Pencil,
  Pin,
  PinOff,
  Smile,
  Star,
  StarOff,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatMessage } from '../types';

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🔥', '👏'];

interface MessageActionSheetProps {
  message: ChatMessage;
  isPinned: boolean;
  isStarred?: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onPinToggle: () => void;
  onToggleStar?: () => void;
  onForward?: () => void;
  onCopy?: () => void;
  onEdit?: () => void;
  onViewReactions?: () => void;
  onRequestDelete?: () => void;
}

export function MessageActionSheet({
  message,
  isPinned,
  isStarred = false,
  canEdit,
  canDelete,
  onClose,
  onReact,
  onReply,
  onPinToggle,
  onToggleStar,
  onForward,
  onCopy,
  onEdit,
  onViewReactions,
  onRequestDelete,
}: MessageActionSheetProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const previewText =
    message.text ||
    message.docName ||
    message.locationTitle ||
    (message.type === 'voice' ? 'Sesli mesaj' : 'Fotoğraf');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mesaj İşlemleri"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[360px] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-on-surface-variant">
              {message.sender === 'me' ? 'Sen' : message.authorName || 'Mesaj'} · {message.time}
            </p>
            <p className="text-[13px] text-white truncate mt-0.5">{previewText}</p>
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

        {/* Emoji Reaction Row */}
        <div className="flex items-center justify-between gap-1 px-2 py-2 rounded-full bg-surface-container border border-outline-variant">
          {QUICK_EMOJIS.map((emoji) => {
            const active = message.myReactions?.includes(emoji);
            return (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onReact(emoji);
                  onClose();
                }}
                className={`w-10 h-10 rounded-full flex items-center justify-center text-[20px] transition-transform active:scale-90 cursor-pointer ${
                  active ? 'bg-primary/25 ring-1 ring-primary' : 'hover:bg-white/10'
                }`}
              >
                {emoji}
              </button>
            );
          })}
        </div>

        {/* Action List */}
        <div className="flex flex-col rounded-[20px] bg-surface-container border border-outline-variant divide-y divide-outline-variant overflow-hidden">
          {onViewReactions &&
            message.reactionUsers &&
            Object.values(message.reactionUsers).some((list) => list.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onViewReactions();
                }}
                className="flex items-center gap-3 px-4 py-3.5 text-[14px] text-white hover:bg-surface-container-high transition-colors text-left cursor-pointer"
              >
                <Smile className="w-4 h-4 text-primary" />
                <span>Tepkileri Gör</span>
              </button>
            )}
          <button
            type="button"
            onClick={() => {
              onReply();
              onClose();
            }}
            className="flex items-center gap-3 px-4 py-3.5 text-[14px] text-white hover:bg-surface-container-high transition-colors text-left cursor-pointer"
          >
            <CornerUpLeft className="w-4 h-4 text-on-surface-variant" />
            <span>Yanıtla</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onPinToggle();
              onClose();
            }}
            className="flex items-center gap-3 px-4 py-3.5 text-[14px] text-white hover:bg-surface-container-high transition-colors text-left cursor-pointer"
          >
            {isPinned ? (
              <>
                <PinOff className="w-4 h-4 text-highlight-yellow" />
                <span>Sabitlemeyi Kaldır</span>
              </>
            ) : (
              <>
                <Pin className="w-4 h-4 text-highlight-yellow" />
                <span>Sabitle</span>
              </>
            )}
          </button>

          {onToggleStar && (
            <button
              type="button"
              onClick={() => {
                onToggleStar();
                onClose();
              }}
              className="flex items-center gap-3 px-4 py-3.5 text-[14px] text-white hover:bg-surface-container-high transition-colors text-left cursor-pointer"
            >
              {isStarred ? (
                <>
                  <StarOff className="w-4 h-4 text-highlight-yellow" />
                  <span>Yıldızı Kaldır</span>
                </>
              ) : (
                <>
                  <Star className="w-4 h-4 text-highlight-yellow" />
                  <span>Yıldızla</span>
                </>
              )}
            </button>
          )}

          {onForward && (
            <button
              type="button"
              onClick={() => {
                onForward();
                onClose();
              }}
              className="flex items-center gap-3 px-4 py-3.5 text-[14px] text-white hover:bg-surface-container-high transition-colors text-left cursor-pointer"
            >
              <Forward className="w-4 h-4 text-on-surface-variant" />
              <span>İlet</span>
            </button>
          )}

          {message.type === 'text' && message.text && onCopy && (
            <button
              type="button"
              onClick={() => {
                onCopy();
                onClose();
              }}
              className="flex items-center gap-3 px-4 py-3.5 text-[14px] text-white hover:bg-surface-container-high transition-colors text-left cursor-pointer"
            >
              <Copy className="w-4 h-4 text-on-surface-variant" />
              <span>Metni Kopyala</span>
            </button>
          )}

          {canEdit && onEdit && (
            <button
              type="button"
              onClick={() => {
                onEdit();
                onClose();
              }}
              className="flex items-center gap-3 px-4 py-3.5 text-[14px] text-white hover:bg-surface-container-high transition-colors text-left cursor-pointer"
            >
              <Pencil className="w-4 h-4 text-on-surface-variant" />
              <span>Düzenle</span>
            </button>
          )}

          {canDelete && onRequestDelete && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestDelete();
              }}
              className="flex items-center gap-3 px-4 py-3.5 text-[14px] text-primary font-medium hover:bg-primary/10 transition-colors text-left cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Mesajı Sil</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface DeleteConfirmModalProps {
  previewText?: string;
  canDeleteForEveryone: boolean;
  onCancel: () => void;
  onDeleteForMe: () => void;
  onDeleteForEveryone: () => void;
}

export function DeleteConfirmModal({
  previewText,
  canDeleteForEveryone,
  onCancel,
  onDeleteForMe,
  onDeleteForEveryone,
}: DeleteConfirmModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mesajı Sil Onayı"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="skynet-modal-in w-full max-w-[360px] rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-4 text-center shadow-2xl">
        <span className="w-12 h-12 mx-auto rounded-full bg-primary/15 text-primary flex items-center justify-center">
          <Trash2 className="w-5 h-5" />
        </span>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-[17px] font-semibold text-white">
            Bu mesaj nasıl silinsin?
          </h2>
          <p className="text-[13px] text-on-surface-variant line-clamp-2">
            {previewText
              ? `"${previewText}"`
              : 'Silme seçeneğini belirle.'}
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-1">
          {canDeleteForEveryone && (
            <button
              type="button"
              onClick={onDeleteForEveryone}
              className="w-full py-3 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold transition-colors cursor-pointer"
            >
              Herkesten Sil
            </button>
          )}
          <button
            type="button"
            onClick={onDeleteForMe}
            className="w-full py-3 rounded-full bg-surface-container-high border border-outline-variant text-white text-[13px] font-medium hover:border-primary transition-colors cursor-pointer"
          >
            Benden Sil
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full py-2.5 rounded-full text-on-surface-variant hover:text-white text-[13px] font-medium transition-colors cursor-pointer"
          >
            Vazgeç
          </button>
        </div>
      </div>
    </div>
  );
}
