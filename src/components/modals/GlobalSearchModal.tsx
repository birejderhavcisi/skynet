import { useMemo, useState } from 'react';
import { Hash, MessageCircle, Search, User, X } from 'lucide-react';
import type { ChatMessage, ChatThreadSummary, Room, RouteName } from '../../types';
import type { PublicUserRecord } from '../../lib/firestoreSync';
import { SafeImage, RoomIcon } from '../SkyNetLogo';

interface GlobalSearchModalProps {
  chats: ChatThreadSummary[];
  rooms: Room[];
  dmMessages: Record<string, ChatMessage[]>;
  roomMessages: Record<string, ChatMessage[]>;
  users: PublicUserRecord[];
  currentUid?: string | null;
  onClose: () => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
}

export function GlobalSearchModal({
  chats,
  rooms,
  dmMessages,
  roomMessages,
  users,
  currentUid,
  onClose,
  onNavigate,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'chats' | 'rooms' | 'messages' | 'users'>('all');

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    const matchedChats = q
      ? chats.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.lastMessage.toLowerCase().includes(q)
        )
      : chats.slice(0, 4);

    const matchedRooms = q
      ? rooms.filter(
          (r) =>
            r.tag.toLowerCase().includes(q) ||
            r.description.toLowerCase().includes(q) ||
            r.lastActivity.toLowerCase().includes(q)
        )
      : rooms.slice(0, 4);

    const matchedUsers = q
      ? users.filter(
          (u) =>
            u.uid !== currentUid &&
            (u.name.toLowerCase().includes(q) || u.handle.toLowerCase().includes(q))
        )
      : [];

    const matchedMessages: {
      id: string;
      sourceType: 'dm' | 'room';
      sourceId: string;
      sourceLabel: string;
      author: string;
      text: string;
      time: string;
    }[] = [];

    if (q.length >= 2) {
      const chatById = new Map(chats.map((c) => [c.id, c]));
      const roomById = new Map(rooms.map((r) => [r.id, r]));

      for (const [chatId, msgs] of Object.entries(dmMessages)) {
        const chat = chatById.get(chatId);
        if (!chat) continue;
        for (const msg of msgs) {
          if (msg.type === 'system') continue;
          const body = `${msg.text ?? ''} ${msg.docName ?? ''} ${msg.locationTitle ?? ''}`.toLowerCase();
          if (body.includes(q)) {
            matchedMessages.push({
              id: `dm-${chatId}-${msg.id}`,
              sourceType: 'dm',
              sourceId: chatId,
              sourceLabel: chat.name,
              author: msg.sender === 'me' ? 'Sen' : chat.name,
              text: msg.text || msg.docName || msg.locationTitle || '',
              time: msg.time,
            });
            if (matchedMessages.length >= 30) break;
          }
        }
        if (matchedMessages.length >= 30) break;
      }

      if (matchedMessages.length < 30) {
        for (const [roomId, msgs] of Object.entries(roomMessages)) {
          const room = roomById.get(roomId);
          if (!room) continue;
          for (const msg of msgs) {
            if (msg.type === 'system') continue;
            const body = `${msg.text ?? ''} ${msg.docName ?? ''} ${msg.locationTitle ?? ''}`.toLowerCase();
            if (body.includes(q)) {
              matchedMessages.push({
                id: `room-${roomId}-${msg.id}`,
                sourceType: 'room',
                sourceId: roomId,
                sourceLabel: room.tag,
                author: msg.sender === 'me' ? 'Sen' : msg.authorName || 'Üye',
                text: msg.text || msg.docName || msg.locationTitle || '',
                time: msg.time,
              });
              if (matchedMessages.length >= 40) break;
            }
          }
          if (matchedMessages.length >= 40) break;
        }
      }
    }

    return { matchedChats, matchedRooms, matchedUsers, matchedMessages };
  }, [q, chats, rooms, dmMessages, roomMessages, users, currentUid]);

  const showChats = scope === 'all' || scope === 'chats';
  const showRooms = scope === 'all' || scope === 'rooms';
  const showMessages = scope === 'all' || scope === 'messages';
  const showUsers = scope === 'all' || scope === 'users';

  const hasAnyResult =
    (showChats && results.matchedChats.length > 0) ||
    (showRooms && results.matchedRooms.length > 0) ||
    (showMessages && results.matchedMessages.length > 0) ||
    (showUsers && results.matchedUsers.length > 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Arama"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start justify-center p-4 pt-12 sm:pt-20"
    >
      <div className="skynet-modal-in w-full max-w-[540px] max-h-[80vh] rounded-[28px] bg-surface-elevated border border-outline-variant shadow-2xl flex flex-col overflow-hidden">
        <div className="p-4 border-b border-outline-variant flex items-center gap-3">
          <Search className="w-5 h-5 text-primary shrink-0" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Sohbet, oda, mesaj veya kişi ara..."
            className="flex-1 bg-transparent text-[15px] text-white placeholder:text-on-surface-variant focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Temizle"
              className="w-8 h-8 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-outline-variant flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'all' as const, label: 'Tümü' },
            { id: 'chats' as const, label: 'Sohbetler' },
            { id: 'rooms' as const, label: 'Odalar' },
            { id: 'messages' as const, label: 'Mesajlar' },
            { id: 'users' as const, label: 'Kişiler' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              className={`px-3 py-1.5 rounded-full text-[12px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                scope === tab.id
                  ? 'bg-primary text-white'
                  : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5">
          {!hasAnyResult ? (
            <div className="py-10 text-center flex flex-col items-center gap-2">
              <Search className="w-8 h-8 text-on-surface-variant/60" />
              <p className="text-[14px] text-on-surface-variant">
                {q ? 'Aramana uygun sonuç bulunamadı.' : 'Aramak istediğin kelimeyi yazmaya başla.'}
              </p>
            </div>
          ) : (
            <>
              {showChats && results.matchedChats.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-[12px] font-semibold text-on-surface-variant px-1 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5 text-primary" />
                    <span>Sohbetler ({results.matchedChats.length})</span>
                  </h3>
                  <div className="flex flex-col gap-1.5">
                    {results.matchedChats.map((chat) => (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => {
                          onNavigate('chat-thread', chat.id);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 p-2.5 rounded-[18px] bg-surface-container border border-outline-variant hover:border-primary text-left transition-colors cursor-pointer"
                      >
                        <SafeImage
                          src={chat.avatar}
                          alt={chat.name}
                          fallbackLabel={chat.name}
                          className="w-10 h-10 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-white truncate">
                              {chat.name}
                            </span>
                            <span className="text-[11px] text-on-surface-variant shrink-0">
                              {chat.time}
                            </span>
                          </div>
                          <p className="text-[12px] text-on-surface-variant truncate">
                            {chat.lastMessage}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {showRooms && results.matchedRooms.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-[12px] font-semibold text-on-surface-variant px-1 flex items-center gap-1.5">
                    <Hash className="w-3.5 h-3.5 text-primary" />
                    <span>Odalar ({results.matchedRooms.length})</span>
                  </h3>
                  <div className="flex flex-col gap-1.5">
                    {results.matchedRooms.map((room) => (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => {
                          onNavigate(room.joined ? 'room-thread' : 'join-room', room.id);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 p-2.5 rounded-[18px] bg-surface-container border border-outline-variant hover:border-primary text-left transition-colors cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-full bg-surface-elevated border border-outline-variant flex items-center justify-center text-highlight-yellow shrink-0">
                          <RoomIcon icon={room.icon} className="w-5 h-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[14px] font-semibold text-white truncate">
                              {room.tag}
                            </span>
                            <span className="text-[11px] text-on-surface-variant shrink-0 tabular-nums">
                              {room.activeCount} kişi
                            </span>
                          </div>
                          <p className="text-[12px] text-on-surface-variant truncate">
                            {room.description || room.lastActivity}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {showMessages && results.matchedMessages.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-[12px] font-semibold text-on-surface-variant px-1 flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5 text-primary" />
                    <span>Mesaj İçerikleri ({results.matchedMessages.length})</span>
                  </h3>
                  <div className="flex flex-col gap-1.5">
                    {results.matchedMessages.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onNavigate(m.sourceType === 'dm' ? 'chat-thread' : 'room-thread', m.sourceId);
                          onClose();
                        }}
                        className="w-full flex flex-col gap-1 p-3 rounded-[18px] bg-surface-container border border-outline-variant hover:border-primary text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-primary truncate">
                            {m.sourceLabel} · {m.author}
                          </span>
                          <span className="text-on-surface-variant shrink-0 tabular-nums">
                            {m.time}
                          </span>
                        </div>
                        <p className="text-[13px] text-white/90 line-clamp-2">{m.text}</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {showUsers && results.matchedUsers.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-[12px] font-semibold text-on-surface-variant px-1 flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-primary" />
                    <span>Kişiler ({results.matchedUsers.length})</span>
                  </h3>
                  <div className="flex flex-col gap-1.5">
                    {results.matchedUsers.map((u) => (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => {
                          onNavigate('contact-profile', u.uid);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 p-2.5 rounded-[18px] bg-surface-container border border-outline-variant hover:border-primary text-left transition-colors cursor-pointer"
                      >
                        <SafeImage
                          src={u.avatar}
                          alt={u.name}
                          fallbackLabel={u.name}
                          className="w-10 h-10 rounded-full object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[14px] font-semibold text-white truncate">{u.name}</p>
                          <p className="text-[12px] text-on-surface-variant truncate">{u.handle}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
