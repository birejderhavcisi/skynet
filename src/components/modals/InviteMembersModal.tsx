import { useEffect, useState } from 'react';
import { Check, Search, Send, Users, X } from 'lucide-react';
import type { CloudDirectoryUser } from './NewChatModal';
import { SafeImage } from '../SkyNetLogo';

interface InviteMembersModalProps {
  roomTag: string;
  candidates: CloudDirectoryUser[];
  onClose: () => void;
  onInvite: (uids: string[]) => void;
}

export function InviteMembersModal({
  roomTag,
  candidates,
  onClose,
  onInvite,
}: InviteMembersModalProps) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const filtered = candidates.filter(
    (u) =>
      !q ||
      u.name.toLowerCase().includes(q) ||
      u.handle.toLowerCase().includes(q)
  );

  const toggle = (uid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kişi Seçerek Davet Et"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[400px] max-h-[82dvh] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-primary/15 text-primary flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-white truncate">
                {roomTag} Odasına Davet Et
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                {selected.size} kişi seçildi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="İsim veya @kullanıcıadı ara..."
            className="w-full rounded-full bg-surface-container border border-outline-variant pl-10 pr-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-1.5 min-h-[140px]">
          {filtered.length === 0 ? (
            <p className="text-[13px] text-on-surface-variant text-center py-8">
              Davet edilecek yeni kullanıcı bulunamadı.
            </p>
          ) : (
            filtered.map((person) => {
              const isSelected = selected.has(person.uid);
              return (
                <button
                  key={person.uid}
                  type="button"
                  onClick={() => toggle(person.uid)}
                  className={`flex items-center gap-3 p-2.5 rounded-[16px] border transition-colors text-left cursor-pointer ${
                    isSelected
                      ? 'bg-primary/12 border-primary'
                      : 'bg-surface-container border-outline-variant hover:border-primary/40'
                  }`}
                >
                  <SafeImage
                    src={person.avatar}
                    alt={person.name}
                    fallbackLabel={person.name}
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-white truncate">{person.name}</p>
                    <p className="text-[11px] text-on-surface-variant truncate">{person.handle}</p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'bg-primary border-primary text-white'
                        : 'border-outline text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })
          )}
        </div>

        <button
          type="button"
          disabled={selected.size === 0}
          onClick={() => {
            onInvite(Array.from(selected));
            onClose();
          }}
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-45 text-white text-[13px] font-semibold cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span>Davet Gönder ({selected.size})</span>
        </button>
      </div>
    </div>
  );
}
