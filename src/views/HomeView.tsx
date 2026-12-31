import { useEffect, useRef, useState } from 'react';
import {
  BellOff,
  Check,
  CheckCheck,
  Pin,
  Plus,
  Search,
  SlidersHorizontal,
  SquarePen,
} from 'lucide-react';
import type {
  AppNotification,
  ChatThreadSummary,
  ProfileState,
  Room,
  RouteName,
  StoryUser,
} from '../types';
import { Header } from '../components/Header';
import { HighlightText } from '../components/HighlightText';
import type { CloudDirectoryUser } from '../components/modals/NewChatModal';
import { RoomIcon, SafeImage } from '../components/SkyNetLogo';
import {
  getFirstUnseenStoryIndex,
  hasUnseenStoryItems,
  isStoryItemSeen,
} from '../utils/chatLogic';

interface HomeViewProps {
  profile: ProfileState;
  stories: StoryUser[];
  seenStoryIds: string[];
  rooms: Room[];
  chats: ChatThreadSummary[];
  cloudUsers?: CloudDirectoryUser[];
  notifications: AppNotification[];
  onMarkAllNotificationsRead: () => void;
  onMarkNotificationRead?: (id: string) => void;
  onDeleteNotification?: (id: string) => void;
  onClearAllNotifications?: () => void;
  onOpenNotification?: (item: AppNotification) => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
  onOpenStory: (index: number, itemIndex?: number) => void;
  onOpenStoryCreator: () => void;
  onOpenCreateRoom: () => void;
  onOpenNewChat: () => void;
  onOpenGlobalSearch?: () => void;
  onStartCloudChat?: (person: CloudDirectoryUser) => void;
  readReceiptsEnabled?: boolean;
  currentUid?: string | null;
  mutedStoryUsers?: string[];
}

type HomeFilter = 'all' | 'rooms' | 'chats' | 'unread';

const FILTER_OPTIONS: { id: HomeFilter; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'rooms', label: 'Sadece Odalar' },
  { id: 'chats', label: 'Sadece Sohbetler' },
  { id: 'unread', label: 'Okunmamışlar' },
];

export function HomeView({
  profile,
  stories,
  seenStoryIds,
  rooms,
  chats,
  cloudUsers = [],
  notifications,
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
  onDeleteNotification,
  onClearAllNotifications,
  onOpenNotification,
  onNavigate,
  onOpenStory,
  onOpenStoryCreator,
  onOpenCreateRoom,
  onOpenNewChat,
  onOpenGlobalSearch,
  onStartCloudChat,
  readReceiptsEnabled = true,
  currentUid,
  mutedStoryUsers = [],
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HomeFilter>('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (filterRef.current && !filterRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setFilterOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const q = query.trim().toLowerCase();
  const selfStoryIndex = stories.findIndex((s) => s.isSelf);
  const selfStory = selfStoryIndex !== -1 ? stories[selfStoryIndex] : null;
  const hasSelfStory = selfStoryIndex !== -1;
  const selfStoryItems = selfStory?.items ?? [];
  const hasSelfUnseen = hasSelfStory
    ? hasUnseenStoryItems(selfStoryItems, seenStoryIds, currentUid)
    : false;
  const selfFirstUnseenIdx = hasSelfStory
    ? getFirstUnseenStoryIndex(selfStoryItems, seenStoryIds, currentUid)
    : 0;
  const hasSelfCloseFriends = Boolean(
    hasSelfUnseen
      ? selfStoryItems.some(
          (it) => it.audience === 'close_friends' && !isStoryItemSeen(it, seenStoryIds, currentUid)
        )
      : selfStoryItems.some((it) => it.audience === 'close_friends')
  );

  const visibleRooms = [...rooms]
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    .filter((r) => {
      const matchQ =
        !q ||
        r.tag.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q);
      const matchUnread = filter !== 'unread' || (r.unreadCount || 0) > 0;
      return matchQ && matchUnread;
    })
    .slice(0, 4);

  const visibleChats = [...chats]
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    .filter((c) => {
      const matchQ =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q);
      const matchUnread = filter !== 'unread' || c.unreadCount > 0;
      return matchQ && matchUnread;
    })
    .slice(0, 4);

  const mutedStorySet = new Set(mutedStoryUsers);
  const displayStories = stories
    .filter((s) => !s.isSelf)
    .sort((a, b) => Number(mutedStorySet.has(a.slug)) - Number(mutedStorySet.has(b.slug)));
  const matchingCloudUsers =
    q.length >= 2
      ? cloudUsers.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.handle.toLowerCase().includes(q)
        )
      : [];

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
        pageTitle="Ana Ekran"
      />

      {/* Rounded-Top Pure Black Content Sheet */}
      <div className="flex-1 flex flex-col bg-background rounded-t-[28px] lg:rounded-t-none lg:border-t lg:border-outline-variant/60 pt-5 lg:pt-6">
        <div className="w-full max-w-5xl mx-auto flex flex-col flex-1">
          {/* Search Bar + Filter */}
          <div className="px-5 sm:px-6 lg:px-8 pb-5">
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 flex items-center">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="İsimle ara..."
                  aria-label="İsimle ara"
                  className="w-full rounded-full bg-surface-container border border-outline-variant pl-11 pr-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary transition-colors"
                />
              </div>

              {onOpenGlobalSearch && (
                <button
                  type="button"
                  onClick={onOpenGlobalSearch}
                  aria-label="Global arama"
                  title="Tüm sohbet ve odalarda ara"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white hover:border-primary transition-all active:scale-95 cursor-pointer shrink-0"
                >
                  <Search className="w-[18px] h-[18px]" />
                </button>
              )}

              <div className="relative shrink-0" ref={filterRef}>
                <button
                  type="button"
                  onClick={() => setFilterOpen((v) => !v)}
                  aria-label="Filtrele"
                  aria-expanded={filterOpen}
                  className={`inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-container border transition-all active:scale-95 cursor-pointer ${
                    filter !== 'all'
                      ? 'border-primary text-primary'
                      : 'border-outline-variant text-on-surface-variant hover:text-white hover:border-primary'
                  }`}
                >
                  <SlidersHorizontal className="w-[18px] h-[18px]" />
                </button>

                {filterOpen && (
                  <div
                    role="menu"
                    aria-label="Görünüm filtresi"
                    className="skynet-dropdown-in absolute right-0 mt-2 w-52 rounded-[20px] bg-surface-container border border-outline-variant shadow-2xl p-2 z-30 flex flex-col gap-1"
                  >
                    {FILTER_OPTIONS.map((opt) => {
                      const active = filter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={active}
                          onClick={() => {
                            setFilter(opt.id);
                            setFilterOpen(false);
                          }}
                          className={`flex items-center justify-between w-full px-3 py-2 rounded-[10px] text-[12px] font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-surface-container-high text-white'
                              : 'text-on-surface-variant hover:bg-surface-container-high hover:text-white'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {active && <Check className="w-4 h-4 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Horizontal Story Strip */}
          <section
            aria-label="Hikayeler"
            className="px-5 sm:px-6 lg:px-8 pb-5"
          >
            <div className="flex items-center gap-3.5 overflow-x-auto pb-1 no-scrollbar">
              {/* My Story */}
              <div className="relative flex flex-col items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (hasSelfStory) onOpenStory(selfStoryIndex, selfFirstUnseenIdx);
                    else onOpenStoryCreator();
                  }}
                  aria-label={
                    hasSelfStory
                      ? hasSelfUnseen
                        ? 'Hikayen (yeni)'
                        : 'Hikayen (görüldü)'
                      : 'Hikaye ekle'
                  }
                  className="relative w-14 h-14 transition-transform hover:scale-105 active:scale-95 cursor-pointer"
                >
                  <span
                    className={`block w-full h-full rounded-full p-[2.5px] transition-all ${
                      hasSelfStory
                        ? hasSelfUnseen
                          ? hasSelfCloseFriends
                            ? 'bg-gradient-to-tr from-emerald-600 via-emerald-400 to-lime-300 shadow-[0_0_12px_rgba(52,211,153,0.38)]'
                            : 'bg-gradient-to-tr from-[#7A0033] via-primary to-[#FF66A3] shadow-[0_0_12px_rgba(255,0,102,0.32)]'
                          : hasSelfCloseFriends
                            ? 'bg-gradient-to-tr from-emerald-900/70 via-emerald-600/45 to-lime-400/35'
                            : 'bg-gradient-to-tr from-[#7A0033]/60 via-primary/40 to-[#FF66A3]/30'
                        : 'bg-outline-variant'
                    }`}
                  >
                    <span className="block w-full h-full rounded-full p-[2px] bg-background overflow-hidden">
                      <SafeImage
                        src={profile.avatar}
                        alt={profile.name}
                        fallbackLabel={profile.name}
                        className="w-full h-full rounded-full object-cover"
                      />
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onOpenStoryCreator}
                  aria-label="Hikaye ekle"
                  className="absolute top-8 -right-0.5 w-6 h-6 rounded-full bg-primary text-white border-2 border-background flex items-center justify-center hover:scale-110 active:scale-95 transition-transform cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={3} />
                </button>
                <span
                  className={`text-[12px] ${
                    hasSelfStory
                      ? hasSelfUnseen
                        ? 'text-white font-medium'
                        : 'text-white/70'
                      : 'text-on-surface-variant'
                  }`}
                >
                  Hikayen
                </span>
              </div>

              {/* Friend Stories */}
              {displayStories.map((story) => {
                const actualIndex = stories.findIndex((s) => s.id === story.id);
                const isMutedUser = mutedStorySet.has(story.slug);
                const hasUnseen = hasUnseenStoryItems(story.items, seenStoryIds, currentUid);
                const seen = !hasUnseen || isMutedUser;
                const firstUnseenIdx = getFirstUnseenStoryIndex(story.items, seenStoryIds, currentUid);
                const isCloseFriends = story.items.some((it) => it.audience === 'close_friends');
                return (
                  <button
                    key={story.id}
                    type="button"
                    onClick={() => onOpenStory(actualIndex, firstUnseenIdx)}
                    aria-label={isMutedUser ? `${story.name} (sessizde)` : story.name}
                    className={`flex flex-col items-center gap-1.5 shrink-0 transition-transform hover:scale-105 active:scale-95 cursor-pointer ${
                      isMutedUser ? 'opacity-55' : ''
                    }`}
                  >
                    <span className="relative">
                      <span
                        className={`block w-14 h-14 rounded-full p-[2.5px] transition-all ${
                          seen
                            ? 'bg-outline-variant'
                            : isCloseFriends
                              ? 'bg-gradient-to-tr from-emerald-600 via-emerald-400 to-lime-300 shadow-[0_0_12px_rgba(52,211,153,0.38)]'
                              : 'bg-gradient-to-tr from-[#7A0033] via-primary to-[#FF66A3] shadow-[0_0_12px_rgba(255,0,102,0.32)]'
                        }`}
                      >
                        <span className="block w-full h-full rounded-full p-[2px] bg-background overflow-hidden">
                          <SafeImage
                            src={story.avatar}
                            alt={story.name}
                            fallbackLabel={story.name}
                            className="w-full h-full rounded-full object-cover"
                          />
                        </span>
                      </span>
                      {isMutedUser && (
                        <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-surface-container border border-background flex items-center justify-center text-on-surface-variant">
                          <BellOff className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </span>
                    <span
                      className={`text-[12px] ${
                        seen ? 'text-on-surface-variant' : 'text-white'
                      }`}
                    >
                      {story.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Main Scrollable Sections */}
          <main className="flex-1 px-5 sm:px-6 lg:px-8 pb-24 lg:pb-10 flex flex-col gap-6">
            {/* Active Rooms Grid */}
            {filter !== 'chats' && (
              <section
                aria-labelledby="home-rooms-heading"
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <h2
                      id="home-rooms-heading"
                      className="text-[16px] font-semibold text-white whitespace-nowrap"
                    >
                      Aktif Odalarınız
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('rooms')}
                      className="text-[12px] font-medium text-on-surface-variant hover:text-primary transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Tümünü Gör
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenCreateRoom}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-primary/15 border border-primary/50 text-primary hover:bg-primary hover:text-white text-[12px] font-medium active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Oda Kur</span>
                  </button>
                </div>

                {visibleRooms.length === 0 ? (
                  <div className="rounded-[24px] bg-surface-container border border-outline-variant p-6 text-center flex flex-col items-center gap-2">
                    <p className="text-[13px] text-white font-medium">
                      {rooms.length === 0 ? 'Henüz oda yok' : 'Eşleşen oda bulunamadı'}
                    </p>
                    <p className="text-[12px] text-on-surface-variant">
                      {rooms.length === 0
                        ? 'İlk sohbet odanı kurarak diğer üyeleri davet edebilirsin.'
                        : 'Farklı bir arama terimi dene.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {visibleRooms.map((room) => (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() =>
                          onNavigate(
                            room.joined ? 'room-thread' : 'join-room',
                            room.id
                          )
                        }
                        className="flex flex-col justify-between gap-3 p-3.5 rounded-[24px] bg-surface-container border border-outline-variant hover:border-primary/60 active:scale-[0.98] transition-all text-left cursor-pointer"
                      >
                        <div className="flex items-start justify-between gap-1 w-full">
                          <span
                            className={`relative w-11 h-11 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center shrink-0 ${
                              room.pinned
                                ? 'text-highlight-yellow'
                                : 'text-white'
                            }`}
                          >
                            <RoomIcon icon={room.icon} className="w-5 h-5" />
                            <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-status-connected border-2 border-surface-container" />
                          </span>

                          {room.unreadCount && room.unreadCount > 0 ? (
                            <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-primary text-white text-[12px] font-semibold tabular-nums">
                              {room.unreadCount}
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center h-6 px-2.5 rounded-full bg-surface-container-high border border-outline-variant text-white text-[12px] font-medium">
                              {room.joined ? 'Aç' : 'Katıl'}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-col gap-1 min-w-0 w-full">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[14px] font-semibold text-white truncate">
                              <HighlightText text={room.tag} query={query} />
                            </span>
                            {room.pinned && (
                              <span className="text-[12px] font-medium text-highlight-yellow">
                                · Sabit
                              </span>
                            )}
                          </div>
                          <p className="text-[13px] text-on-surface-variant truncate">
                            <HighlightText text={room.lastActivity} query={query} />
                          </p>
                          <span className="text-[12px] text-on-surface-variant tabular-nums">
                            {room.activeCount} kişi aktif
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Direct Messages List */}
            {filter !== 'rooms' && (
              <section
                aria-labelledby="home-chats-heading"
                className="flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <h2
                      id="home-chats-heading"
                      className="text-[16px] font-semibold text-white whitespace-nowrap"
                    >
                      Tüm Mesajlar
                    </h2>
                    <button
                      type="button"
                      onClick={() => onNavigate('chats')}
                      className="text-[12px] font-medium text-on-surface-variant hover:text-primary transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Tümünü Gör
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenNewChat}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/15 border border-primary/50 text-primary hover:bg-primary hover:text-white text-[12px] font-medium active:scale-95 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <SquarePen className="w-3.5 h-3.5" />
                    <span>Yeni</span>
                  </button>
                </div>

                {visibleChats.length === 0 ? (
                  <div className="rounded-[24px] bg-surface-container border border-outline-variant p-6 text-center flex flex-col items-center gap-2">
                    <p className="text-[13px] text-white font-medium">
                      {chats.length === 0 ? 'Henüz mesajın yok' : 'Eşleşen mesaj bulunamadı'}
                    </p>
                    <p className="text-[12px] text-on-surface-variant">
                      {chats.length === 0
                        ? 'Yeni sohbet başlatıp SkyNet üyelerine yazabilirsin.'
                        : 'Yukarıda üyelerde arayabilirsin.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                    {visibleChats.map((chat) => (
                      <button
                        key={chat.id}
                        type="button"
                        onClick={() => onNavigate('chat-thread', chat.id)}
                        className="flex items-center gap-3 p-3.5 rounded-[24px] bg-surface-container border border-outline-variant hover:border-primary/60 active:scale-[0.985] transition-all text-left cursor-pointer"
                      >
                        <span className="relative shrink-0">
                          <SafeImage
                            src={chat.avatar}
                            alt={chat.name}
                            fallbackLabel={chat.name}
                            className={`w-12 h-12 rounded-full object-cover ${
                              chat.avatarZoom ? 'scale-110' : ''
                            }`}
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
                              <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 rounded-full bg-primary text-white text-[12px] font-semibold tabular-nums shrink-0">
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
                    ))}
                  </div>
                )}
              </section>
            )}

            {matchingCloudUsers.length > 0 && onStartCloudChat && (
              <section className="flex flex-col gap-3">
                <h2 className="text-[16px] font-semibold text-white">
                  SkyNet Üyeleri
                </h2>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                  {matchingCloudUsers.map((person) => (
                    <button
                      key={person.uid}
                      type="button"
                      onClick={() => onStartCloudChat(person)}
                      className="flex items-center gap-3 p-3.5 rounded-[24px] bg-surface-container border border-outline-variant hover:border-primary/60 text-left cursor-pointer"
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
