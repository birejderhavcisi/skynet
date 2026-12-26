import { useState } from 'react';
import { ArrowRight, Check, CheckCheck, MessageCircle, Pin, Search, SquarePen } from 'lucide-react';
import type { AppNotification, ChatThreadSummary, RouteName } from '../types';
import type { CloudDirectoryUser } from '../components/modals/NewChatModal';
import { Header } from '../components/Header';
import { HighlightText } from '../components/HighlightText';
import { SafeImage } from '../components/SkyNetLogo';

interface ChatsViewProps {
  chats: ChatThreadSummary[];
  cloudUsers?: CloudDirectoryUser[];
  notifications: AppNotification[];
  onMarkAllNotificationsRead: () => void;
  onMarkNotificationRead?: (id: string) => void;
  onDeleteNotification?: (id: string) => void;
  onClearAllNotifications?: () => void;
  onOpenNotification?: (item: AppNotification) => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
  onOpenNewChat: () => void;
  onStartCloudChat?: (person: CloudDirectoryUser) => void;
  onTogglePinChat?: (chatId: string) => void;
  readReceiptsEnabled?: boolean;
  currentUid?: string | null;
}

type ChatFilter = 'all' | 'unread' | 'online';

export function ChatsView({
  chats,
  cloudUsers = [],
  notifications,
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
  onDeleteNotification,
  onClearAllNotifications,
  onOpenNotification,
  onNavigate,
  onOpenNewChat,
  onStartCloudChat,
  onTogglePinChat,
  readReceiptsEnabled = true,
  currentUid,
}: ChatsViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');

  const q = query.trim().toLowerCase();
  const filtered = [...chats]
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    .filter((chat) => {
      const matchesQ =
        !q ||
        chat.name.toLowerCase().includes(q) ||
        chat.lastMessage.toLowerCase().includes(q);
      const matchesTab =
        filter === 'all' ||
        (filter === 'unread' && chat.unreadCount > 0) ||
        (filter === 'online' && chat.online);
      return matchesQ && matchesTab;
    });

  const existingPeerIds = new Set(chats.map((c) => c.contactSlug));
  const matchingDirectoryUsers =
    q.length >= 2
      ? cloudUsers.filter(
          (u) =>
            !existingPeerIds.has(u.uid) &&
            (u.name.toLowerCase().includes(q) ||
              u.handle.toLowerCase().includes(q)) &&
            (filter !== 'online' || Boolean(u.online))
        )
      : [];

  const tabs: { id: ChatFilter; label: string }[] = [
    { id: 'all', label: 'Tümü' },
    { id: 'unread', label: 'Okunmamış' },
    { id: 'online', label: 'Çevrimiçi' },
  ];

  return (
    <div className="min-h-screen w-full flex flex-col bg-surface-elevated skynet-page-in">
      <Header
        notifications={notifications}
        onMarkAllRead={onMarkAllNotificationsRead}
        onMarkNotificationRead={onMarkNotificationRead}
        onDeleteNotification={onDeleteNotification}
        onClearAllNotifications={onClearAllNotifications}
        onOpenNotification={onOpenNotification}
        onNavigate={onNavigate}
        pageTitle="Sohbetler"
      />

      <div className="flex-1 flex flex-col bg-background rounded-t-[28px] lg:rounded-t-none lg:border-t lg:border-outline-variant/60 pt-5 lg:pt-6">
        <div className="w-full max-w-4xl mx-auto flex flex-col flex-1">
          {/* Search & Filter Tabs */}
          <div className="px-5 sm:px-6 lg:px-8 pb-5 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 flex items-center">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Sohbetlerde ara..."
                  aria-label="Sohbetlerde ara"
                  className="w-full rounded-full bg-surface-container border border-outline-variant pl-11 pr-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="button"
                onClick={onOpenNewChat}
                className="inline-flex items-center justify-center gap-1.5 h-11 px-4 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold shrink-0 active:scale-95 transition-all whitespace-nowrap cursor-pointer"
              >
                <SquarePen className="w-4 h-4" />
                <span>Yeni</span>
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Sohbet filtreleri"
              className="flex items-center gap-2"
            >
              {tabs.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`px-4 py-2 rounded-full text-[12px] font-medium transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-primary text-white'
                        : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <main className="flex-1 px-5 sm:px-6 lg:px-8 pb-24 lg:pb-10 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-white">
                Tüm Sohbetler
              </h2>
              <span className="text-[12px] text-on-surface-variant tabular-nums">
                {filtered.length} sohbet
              </span>
            </div>

            {filtered.length === 0 ? (
              <div className="py-12 px-6 text-center rounded-[24px] bg-surface-container border border-outline-variant flex flex-col items-center gap-3">
                <MessageCircle className="w-8 h-8 text-on-surface-variant" />
                <p className="text-[14px] font-medium text-white">
                  {chats.length === 0
                    ? 'Henüz sohbetin yok'
                    : 'Aramana uygun sohbet bulunamadı'}
                </p>
                <p className="text-[12px] text-on-surface-variant max-w-xs">
                  {chats.length === 0
                    ? 'Yeni Sohbet düğmesine basarak isim veya @kullanıcıadı ile kişi bulabilirsin.'
                    : 'Farklı bir isim veya filtre deneyebilirsin.'}
                </p>
                {chats.length === 0 && (
                  <button
                    type="button"
                    onClick={onOpenNewChat}
                    className="mt-1 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
                  >
                    Yeni Sohbet Başlat
                  </button>
                )}
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {filtered.map((chat) => (
                  <div
                    key={chat.id}
                    className={`flex items-center gap-2 pr-2 rounded-[24px] bg-surface-container border transition-all ${
                      chat.pinned
                        ? 'border-highlight-yellow/40 hover:border-highlight-yellow/70'
                        : 'border-outline-variant hover:border-primary/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onNavigate('chat-thread', chat.id)}
                      className="flex-1 min-w-0 flex items-center gap-3.5 p-3.5 pr-1 active:scale-[0.99] transition-transform text-left cursor-pointer"
                    >
                      <span className="relative shrink-0">
                        <SafeImage
                          src={chat.avatar}
                          alt={chat.name}
                          fallbackLabel={chat.name}
                          className="w-12 h-12 rounded-full object-cover"
                        />
                        {chat.online && (
                          <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-status-connected border-2 border-surface-container" />
                        )}
                      </span>

                      <div className="flex-1 min-w-0 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[14px] font-semibold text-white truncate">
                              <HighlightText text={chat.name} query={query} />
                            </span>
                            {chat.pinned && (
                              <Pin className="w-3.5 h-3.5 text-highlight-yellow shrink-0" />
                            )}
                          </span>
                          <span className="text-[12px] text-on-surface-variant tabular-nums shrink-0">
                            {chat.time}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[13px] text-on-surface-variant truncate">
                            <HighlightText text={chat.lastMessage} query={query} />
                          </p>
                          {chat.unreadCount > 0 ? (
                            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-semibold tabular-nums shrink-0">
                              {chat.unreadCount}
                            </span>
                          ) : !currentUid || chat.lastSenderId === currentUid ? (
                            readReceiptsEnabled && chat.readStatus === 'read' ? (
                              <CheckCheck
                                className="w-4 h-4 text-primary shrink-0"
                                strokeWidth={2.25}
                                aria-label="Okundu"
                              />
                            ) : chat.lastSenderId ? (
                              <CheckCheck
                                className="w-4 h-4 text-on-surface-variant shrink-0"
                                aria-label="İletildi"
                              />
                            ) : (
                              <Check
                                className="w-4 h-4 text-on-surface-variant shrink-0"
                                aria-label="Gönderildi"
                              />
                            )
                          ) : null}
                        </div>
                      </div>
                    </button>

                    {onTogglePinChat && (
                      <button
                        type="button"
                        onClick={() => onTogglePinChat(chat.id)}
                        aria-label={chat.pinned ? 'Sabitlemeyi kaldır' : 'Sohbeti sabitle'}
                        title={chat.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          chat.pinned
                            ? 'text-highlight-yellow bg-highlight-yellow/10 hover:bg-highlight-yellow/20'
                            : 'text-on-surface-variant hover:text-white hover:bg-surface-container-high'
                        }`}
                      >
                        <Pin className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {matchingDirectoryUsers.length > 0 && onStartCloudChat && (
              <section className="pt-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-[15px] font-semibold text-white">
                    SkyNet Üyeleri
                  </h2>
                  <span className="text-[12px] text-on-surface-variant tabular-nums">
                    {matchingDirectoryUsers.length} kişi
                  </span>
                </div>
                <div className="flex flex-col gap-2">
                  {matchingDirectoryUsers.map((person) => (
                    <button
                      key={person.uid}
                      type="button"
                      onClick={() => onStartCloudChat(person)}
                      className="flex items-center gap-3 p-3.5 rounded-[22px] bg-surface-container border border-outline-variant hover:border-primary/60 transition-colors text-left cursor-pointer"
                    >
                      <span className="relative shrink-0">
                        <SafeImage
                          src={person.avatar}
                          alt={person.name}
                          fallbackLabel={person.name}
                          className="w-11 h-11 rounded-full object-cover"
                        />
                        {person.online && (
                          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-status-connected border-2 border-surface-container" />
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-semibold text-white truncate">
                          <HighlightText text={person.name} query={query} />
                        </p>
                        <p className="text-[12px] text-on-surface-variant truncate">
                          <HighlightText text={person.handle} query={query} /> ·{' '}
                          {person.statusLabel || (person.online ? 'Çevrimiçi' : 'Çevrimdışı')}
                        </p>
                      </div>
                      <ArrowRight className="w-4 h-4 text-primary shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
