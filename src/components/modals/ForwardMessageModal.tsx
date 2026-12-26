import { useEffect, useState } from 'react';
import { Forward, Search, X } from 'lucide-react';
import type { ChatMessage, ChatThreadSummary, Room } from '../../types';
import { RoomIcon, SafeImage } from '../SkyNetLogo';

interface ForwardMessageModalProps {
  message: ChatMessage;
  chats: ChatThreadSummary[];
  rooms: Room[];
  onClose: () => void;
  onSelectDm: (chat: ChatThreadSummary) => void;
  onSelectRoom: (room: Room) => void;
}

export function ForwardMessageModal({
  message,
  chats,
  rooms,
  onClose,
  onSelectDm,
  onSelectRoom,
}: ForwardMessageModalProps) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const q = query.trim().toLowerCase();
  const filteredChats = chats.filter((c) => !q || c.name.toLowerCase().includes(q));
  const joinedRooms = rooms.filter((r) => r.joined);
  const filteredRooms = joinedRooms.filter(
    (r) => !q || r.tag.toLowerCase().includes(q) || r.description.toLowerCase().includes(q)
  );

  const preview =
    message.text ||
    message.docName ||
    message.locationTitle ||
    (message.type === 'voice' ? 'Sesli mesaj' : 'Fotoğraf');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mesajı İlet"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[400px] max-h-[82dvh] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-3.5 shadow-2xl">
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-white">Mesajı İlet</h2>
            <p className="text-[12px] text-on-surface-variant truncate">{preview}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        <div className="relative flex items-center shrink-0">
          <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Sohbet veya oda ara..."
            className="w-full rounded-full bg-surface-container border border-outline-variant pl-10 pr-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
          />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar flex flex-col gap-3 pb-2">
          {filteredChats.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-[11px] font-medium text-on-surface-variant px-2">Sohbetler</p>
              {filteredChats.map((chat) => (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => onSelectDm(chat)}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-[16px] hover:bg-surface-container transition-colors text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <SafeImage
                      src={chat.avatar}
                      alt={chat.name}
                      fallbackLabel={chat.name}
                      className="w-10 h-10 rounded-full object-cover shrink-0"
                    />
                    <span className="text-[14px] font-medium text-white truncate">
                      {chat.name}
                    </span>
                  </span>
                  <Forward className="w-4 h-4 text-primary shrink-0" />
                </button>
              ))}
            </div>
          )}

          {filteredRooms.length > 0 && (
            <div className="flex flex-col gap-1">
              <p className="text-[11px] font-medium text-on-surface-variant px-2">Katıldığın Odalar</p>
              {filteredRooms.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => onSelectRoom(room)}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-[16px] hover:bg-surface-container transition-colors text-left cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-highlight-yellow shrink-0">
                      <RoomIcon icon={room.icon} className="w-4 h-4" />
                    </span>
                    <span className="text-[14px] font-medium text-white truncate">
                      {room.tag}
                    </span>
                  </span>
                  <Forward className="w-4 h-4 text-primary shrink-0" />
                </button>
              ))}
            </div>
          )}

          {filteredChats.length === 0 && filteredRooms.length === 0 && (
            <p className="text-[13px] text-on-surface-variant text-center py-8">
              İletilecek sohbet veya oda bulunamadı.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
