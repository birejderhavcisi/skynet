import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ChatMessage } from '../../types';
import type { CloudDirectoryUser } from './NewChatModal';
import { SafeImage } from '../SkyNetLogo';

interface ReactionDetailsModalProps {
  message: ChatMessage;
  users: CloudDirectoryUser[];
  currentUid?: string | null;
  currentName?: string;
  currentAvatar?: string;
  onToggleReaction?: (emoji: string) => void;
  onOpenProfile?: (uid: string) => void;
  onClose: () => void;
}

export function ReactionDetailsModal({
  message,
  users,
  currentUid,
  currentName = 'Sen',
  currentAvatar = '',
  onToggleReaction,
  onOpenProfile,
  onClose,
}: ReactionDetailsModalProps) {
  const [selectedEmoji, setSelectedEmoji] = useState<string>('all');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const userMap = new Map(users.map((u) => [u.uid, u]));
  const reactionMap = message.reactionUsers ?? {};
  const emojiEntries = Object.entries(reactionMap).filter(
    ([, list]) => Array.isArray(list) && list.length > 0
  );
  const allRows: { uid: string; emoji: string; name: string; handle: string; avatar: string; isMe: boolean }[] = [];
  for (const [emoji, uidList] of emojiEntries) {
    for (const reactorUid of uidList) {
      const isMe = Boolean(currentUid && reactorUid === currentUid);
      const info = userMap.get(reactorUid);
      allRows.push({
        uid: reactorUid,
        emoji,
        name: isMe ? currentName : info?.name || 'SkyNet Üyesi',
        handle: info?.handle || '',
        avatar: isMe ? currentAvatar : info?.avatar || '',
        isMe,
      });
    }
  }

  const visibleRows =
    selectedEmoji === 'all' ? allRows : allRows.filter((r) => r.emoji === selectedEmoji);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mesaj Tepkileri"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[380px] max-h-[75vh] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-3.5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[16px] font-semibold text-white">
            Tepkiler ({allRows.length})
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Emoji filter tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedEmoji('all')}
            className={`px-3 py-1.5 rounded-full text-[12px] font-medium border shrink-0 cursor-pointer ${
              selectedEmoji === 'all'
                ? 'bg-primary/20 border-primary text-white'
                : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
            }`}
          >
            Tümü · {allRows.length}
          </button>
          {emojiEntries.map(([emoji, list]) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setSelectedEmoji(emoji)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-medium border shrink-0 inline-flex items-center gap-1 cursor-pointer ${
                selectedEmoji === emoji
                  ? 'bg-primary/20 border-primary text-white'
                  : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
              }`}
            >
              <span>{emoji}</span>
              <span className="tabular-nums">{list.length}</span>
            </button>
          ))}
        </div>

        {/* Reactors list */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2">
          {visibleRows.length === 0 ? (
            <p className="text-[13px] text-on-surface-variant text-center py-6">
              Henüz detaylı tepki kaydı yok.
            </p>
          ) : (
            visibleRows.map((row, idx) => (
              <div
                key={`${row.uid}-${row.emoji}-${idx}`}
                className="flex items-center gap-3 p-2.5 rounded-[16px] bg-surface-container border border-outline-variant"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenProfile) {
                      onClose();
                      onOpenProfile(row.uid);
                    }
                  }}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <SafeImage
                    src={row.avatar}
                    alt={row.name}
                    fallbackLabel={row.name}
                    className="w-9 h-9 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-white truncate">
                      {row.name}
                      {row.isMe ? ' (Sen)' : ''}
                    </p>
                    {row.handle && (
                      <p className="text-[11px] text-on-surface-variant truncate">
                        {row.handle}
                      </p>
                    )}
                  </div>
                </button>
                {row.isMe && onToggleReaction ? (
                  <button
                    type="button"
                    onClick={() => onToggleReaction(row.emoji)}
                    title="Tepkimi kaldır"
                    className="px-2.5 py-1 rounded-full bg-primary/15 border border-primary/50 hover:bg-primary/25 text-[12px] text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <span>{row.emoji}</span>
                    <span className="text-[10px]">Kaldır</span>
                  </button>
                ) : (
                  <span className="text-[19px] shrink-0 px-1">{row.emoji}</span>
                )}
              </div>
            ))
          )}
        </div>

        {/* Quick toggle bar when viewing a single emoji */}
        {selectedEmoji !== 'all' && onToggleReaction && (
          <button
            type="button"
            onClick={() => onToggleReaction(selectedEmoji)}
            className="w-full py-2.5 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-[13px] font-medium text-white cursor-pointer"
          >
            {message.myReactions?.includes(selectedEmoji)
              ? `${selectedEmoji} tepkimi kaldır`
              : `${selectedEmoji} tepkisi ver`}
          </button>
        )}
      </div>
    </div>
  );
}
