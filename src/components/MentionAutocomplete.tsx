import { useEffect } from 'react';
import type { CloudDirectoryUser } from './modals/NewChatModal';
import { SafeImage } from './SkyNetLogo';

interface MentionAutocompleteProps {
  query: string;
  users: CloudDirectoryUser[];
  currentUid?: string | null;
  activeIndex: number;
  onSelect: (user: CloudDirectoryUser) => void;
  onHoverIndex?: (idx: number) => void;
  onClose: () => void;
}

export function getFilteredMentionUsers(
  users: CloudDirectoryUser[],
  query: string,
  currentUid?: string | null
): CloudDirectoryUser[] {
  const q = query.trim().toLowerCase();
  return users
    .filter((u) => {
      if (currentUid && u.uid === currentUid) return false;
      const handle = u.handle.replace(/^@+/, '').toLowerCase();
      const name = u.name.toLowerCase();
      if (!q) return true;
      return handle.includes(q) || name.includes(q);
    })
    .slice(0, 6);
}

export function MentionAutocomplete({
  query,
  users,
  currentUid,
  activeIndex,
  onSelect,
  onHoverIndex,
  onClose,
}: MentionAutocompleteProps) {
  const matches = getFilteredMentionUsers(users, query, currentUid);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (matches.length === 0) return null;

  return (
    <div
      role="listbox"
      aria-label="Kullanıcı etiketleme önerileri"
      className="skynet-modal-in absolute bottom-full left-0 right-0 mb-2 z-30 rounded-[20px] bg-surface-elevated border border-outline-variant shadow-2xl overflow-hidden max-h-[248px] overflow-y-auto no-scrollbar"
    >
      <div className="px-3.5 py-2 border-b border-outline-variant/60 flex items-center justify-between">
        <span className="text-[11px] font-medium text-on-surface-variant">
          Kişi Etiketle
        </span>
        <span className="text-[10px] text-on-surface-variant tabular-nums">
          {matches.length} öneri
        </span>
      </div>
      <div className="flex flex-col py-1">
        {matches.map((u, idx) => {
          const active = idx === activeIndex;
          const cleanHandle = u.handle.startsWith('@') ? u.handle : `@${u.handle}`;
          return (
            <button
              key={u.uid}
              type="button"
              role="option"
              aria-selected={active}
              onMouseEnter={() => onHoverIndex?.(idx)}
              onMouseDown={(e) => {
                // Keep composer focused while selecting
                e.preventDefault();
                onSelect(u);
              }}
              className={`flex items-center gap-2.5 px-3.5 py-2 text-left transition-colors cursor-pointer ${
                active ? 'bg-primary/20 text-white' : 'hover:bg-surface-container text-white'
              }`}
            >
              <SafeImage
                src={u.avatar}
                alt={u.name}
                fallbackLabel={u.name}
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold truncate">{u.name}</p>
                <p className="text-[11px] text-primary truncate">{cleanHandle}</p>
              </div>
              {u.online && (
                <span
                  aria-label="Çevrimiçi"
                  className="w-2 h-2 rounded-full bg-status-connected shrink-0"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
