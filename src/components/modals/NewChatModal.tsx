import { useEffect, useState } from 'react';
import { ArrowRight, Search, Users, X } from 'lucide-react';
import { SafeImage } from '../SkyNetLogo';

export interface CloudDirectoryUser {
  uid: string;
  name: string;
  handle: string;
  avatar: string;
  online?: boolean;
  statusLabel?: string;
}

interface NewChatModalProps {
  onClose: () => void;
  cloudUsers?: CloudDirectoryUser[];
  onStartChat: (
    name: string,
    avatar: string,
    slug: string,
    firstMessage: string,
    isCloudPeer?: boolean
  ) => void;
}

export function NewChatModal({
  onClose,
  cloudUsers = [],
  onStartChat,
}: NewChatModalProps) {
  const [query, setQuery] = useState('');
  const [firstMsg, setFirstMsg] = useState('');
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const lowerQ = query.trim().toLowerCase();
  const hasMinQuery = lowerQ.length >= 2;
  const filteredCloud = hasMinQuery
    ? cloudUsers.filter(
        (p) =>
          p.name.toLowerCase().includes(lowerQ) ||
          p.handle.toLowerCase().includes(lowerQ)
      )
    : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const match =
      filteredCloud.length === 1
        ? filteredCloud[0]
        : filteredCloud.find(
            (p) =>
              p.handle.toLowerCase() === lowerQ ||
              p.handle.replace(/^@/, '').toLowerCase() === lowerQ.replace(/^@/, '') ||
              p.name.toLowerCase() === lowerQ
          );
    if (!match) {
      setHint('Yukarıdaki listeden bir üyeye dokunarak sohbet başlat.');
      return;
    }
    setHint(null);
    onStartChat(
      match.name,
      match.avatar,
      match.uid,
      firstMsg.trim(),
      true
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Yeni Sohbet Başlat"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[420px] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[16px] font-semibold text-white">Yeni Sohbet</h2>
            <p className="text-[12px] text-on-surface-variant">
              Kayıtlı SkyNet üyelerinden birini seç
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="İsim veya @kullanıcıadı ara..."
            className="w-full rounded-full bg-surface-container border border-outline-variant pl-11 pr-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex flex-col gap-1 max-h-64 overflow-y-auto no-scrollbar">
          {filteredCloud.length === 0 ? (
            <div className="py-8 px-4 text-center flex flex-col items-center gap-2 rounded-[20px] bg-surface-container border border-outline-variant">
              <Users className="w-6 h-6 text-on-surface-variant" />
              <p className="text-[13px] text-white font-medium">
                {!hasMinQuery
                  ? 'Kişi aramak için yazmaya başla'
                  : cloudUsers.length === 0
                    ? 'Eşleşen üye bulunamadı'
                    : 'Aramana uygun üye bulunamadı'}
              </p>
              <p className="text-[12px] text-on-surface-variant">
                {!hasMinQuery
                  ? 'İsim veya @kullanıcıadı en az 2 harf girdiğinde sonuçlar görünür.'
                  : 'Farklı bir isim veya @kullanıcıadı dene.'}
              </p>
            </div>
          ) : (
            <>
              <span className="text-[12px] text-primary px-1 pb-1">
                SkyNet Üyeleri ({filteredCloud.length})
              </span>
              {filteredCloud.map((person) => (
                <button
                  key={person.uid}
                  type="button"
                  onClick={() =>
                    onStartChat(
                      person.name,
                      person.avatar,
                      person.uid,
                      firstMsg.trim(),
                      true
                    )
                  }
                  className="flex items-center gap-3 p-2.5 rounded-[18px] hover:bg-surface-container transition-colors text-left cursor-pointer"
                >
                  <span className="relative shrink-0">
                    <SafeImage
                      src={person.avatar}
                      alt={person.name}
                      fallbackLabel={person.name}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    {person.online && (
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-status-connected border-2 border-surface-elevated" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-medium text-white truncate">
                      {person.name}
                    </p>
                    <span className="text-[12px] text-on-surface-variant">
                      {person.handle} ·{' '}
                      {person.statusLabel ||
                        (person.online ? 'Çevrimiçi' : 'Çevrimdışı')}
                    </span>
                  </div>
                  <ArrowRight className="w-[18px] h-[18px] text-primary shrink-0" />
                </button>
              ))}
            </>
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={firstMsg}
              onChange={(e) => setFirstMsg(e.target.value)}
              placeholder="İlk mesaj (isteğe bağlı)..."
              className="flex-1 rounded-full bg-surface-container border border-outline-variant px-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={filteredCloud.length === 0}
              className="px-5 py-3 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-40 text-white font-semibold text-[13px] shrink-0 active:scale-95 transition-all cursor-pointer"
            >
              Başlat
            </button>
          </div>
          {hint && (
            <p className="text-[12px] text-highlight-yellow px-1">{hint}</p>
          )}
        </form>
      </div>
    </div>
  );
}
