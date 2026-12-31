import { useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Bookmark,
  Check,
  CheckCheck,
  Mail,
  MailOpen,
  MessageCircle,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  Pin,
  Search,
  SquarePen,
  Video,
} from 'lucide-react';
import type { AppNotification, ChatThreadSummary, RouteName } from '../types';
import type { CloudDirectoryUser } from '../components/modals/NewChatModal';
import type { CallSessionRecord } from '../lib/callSignaling';
import { Header } from '../components/Header';
import { HighlightText } from '../components/HighlightText';
import { SafeImage } from '../components/SkyNetLogo';
import { filterMissedCalls } from '../utils/chatLogic';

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
  onToggleArchiveChat?: (chatId: string) => void;
  onToggleManualUnread?: (chatId: string) => void;
  onOpenGlobalSearch?: () => void;
  readReceiptsEnabled?: boolean;
  currentUid?: string | null;
  callHistory?: CallSessionRecord[];
  onStartCallFromHistory?: (mode: 'audio' | 'video', peerUid: string) => void;
  savedItemsCount?: number;
  onOpenSavedItems?: () => void;
  drafts?: Record<string, string>;
}

type ChatFilter = 'all' | 'unread' | 'online' | 'archived';
type MainSection = 'chats' | 'calls';

function formatCallTime(ms: number | undefined): string {
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (sameDay) return hhmm;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}.${month} ${hhmm}`;
}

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
  onToggleArchiveChat,
  onToggleManualUnread,
  onOpenGlobalSearch,
  readReceiptsEnabled = true,
  currentUid,
  callHistory = [],
  onStartCallFromHistory,
  savedItemsCount = 0,
  onOpenSavedItems,
  drafts = {},
}: ChatsViewProps) {
  const [section, setSection] = useState<MainSection>('chats');
  const [callFilter, setCallFilter] = useState<'all' | 'missed'>('all');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');

  const q = query.trim().toLowerCase();
  const archivedCount = chats.filter((c) => c.archived).length;
  const filtered = [...chats]
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    .filter((chat) => {
      const matchesQ =
        !q ||
        chat.name.toLowerCase().includes(q) ||
        chat.lastMessage.toLowerCase().includes(q);
      const isUnread = chat.unreadCount > 0 || Boolean(chat.manualUnread);
      const matchesTab =
        filter === 'archived'
          ? Boolean(chat.archived)
          : !chat.archived &&
            (filter === 'all' ||
              (filter === 'unread' && isUnread) ||
              (filter === 'online' && chat.online));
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
    { id: 'archived', label: archivedCount > 0 ? `Arşiv (${archivedCount})` : 'Arşiv' },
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
          {/* Top Section Switcher & Search */}
          <div className="px-5 sm:px-6 lg:px-8 pb-5 flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-surface-container border border-outline-variant">
              <button
                type="button"
                onClick={() => setSection('chats')}
                className={`py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                  section === 'chats' ? 'bg-primary text-white' : 'text-on-surface-variant hover:text-white'
                }`}
              >
                Sohbetler
              </button>
              <button
                type="button"
                onClick={() => setSection('calls')}
                className={`py-2 rounded-full text-[13px] font-semibold transition-colors cursor-pointer ${
                  section === 'calls' ? 'bg-primary text-white' : 'text-on-surface-variant hover:text-white'
                }`}
              >
                Aramalar{callHistory.length > 0 ? ` (${callHistory.length})` : ''}
              </button>
            </div>

            {section === 'chats' && (
              <>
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
                  {onOpenGlobalSearch && (
                    <button
                      type="button"
                      onClick={onOpenGlobalSearch}
                      aria-label="Global arama"
                      title="Tüm sohbet ve odalarda ara"
                      className="w-11 h-11 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-on-surface-variant hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                    >
                      <Search className="w-4 h-4 text-primary" />
                    </button>
                  )}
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
                  className="flex items-center gap-2 overflow-x-auto no-scrollbar"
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
                        className={`px-4 py-2 rounded-full text-[12px] font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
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
              </>
            )}
          </div>

          <main className="flex-1 px-5 sm:px-6 lg:px-8 pb-24 lg:pb-10 flex flex-col gap-3">
            {section === 'calls' ? (() => {
              const missedCalls = filterMissedCalls(callHistory);
              const displayedCalls = callFilter === 'missed' ? missedCalls : callHistory;
              return (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold text-white">Arama Geçmişi</h2>
                  <div className="flex items-center gap-1.5 bg-surface-container border border-outline-variant rounded-full p-0.5">
                    <button
                      type="button"
                      onClick={() => setCallFilter('all')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer tabular-nums ${
                        callFilter === 'all'
                          ? 'bg-primary text-white'
                          : 'text-on-surface-variant hover:text-white'
                      }`}
                    >
                      Tümü ({callHistory.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCallFilter('missed')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer tabular-nums ${
                        callFilter === 'missed'
                          ? 'bg-primary text-white'
                          : 'text-on-surface-variant hover:text-white'
                      }`}
                    >
                      Cevapsız ({missedCalls.length})
                    </button>
                  </div>
                </div>
                {displayedCalls.length === 0 ? (
                  <div className="py-12 px-6 text-center rounded-[24px] bg-surface-container border border-outline-variant flex flex-col items-center gap-3">
                    <PhoneMissed className="w-8 h-8 text-on-surface-variant" />
                    <p className="text-[14px] font-medium text-white">
                      {callFilter === 'missed'
                        ? 'Cevapsız arama bulunmuyor'
                        : 'Henüz arama geçmişin yok'}
                    </p>
                    <p className="text-[12px] text-on-surface-variant max-w-xs">
                      {callFilter === 'missed'
                        ? 'Tüm gelen ve giden aramalarını görmek için Tümü sekmesine geçebilirsin.'
                        : 'Sesli veya görüntülü aramaların burada listelenir ve tek dokunuşla geri arayabilirsin.'}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {displayedCalls.map((call) => {
                      const isOutgoing = Boolean(currentUid) && call.callerId === currentUid;
                      const peerUid = isOutgoing ? call.calleeId : call.callerId;
                      const livePeer = cloudUsers.find((u) => u.uid === peerUid);
                      const peerName = livePeer?.name || (isOutgoing ? call.calleeName : call.callerName);
                      const peerAvatar = livePeer?.avatar ?? (isOutgoing ? call.calleeAvatar : call.callerAvatar);
                      const isMissedOrDeclined = call.status === 'missed' || call.status === 'declined';
                      const statusLabel =
                        call.status === 'missed'
                          ? 'Cevapsız'
                          : call.status === 'declined'
                            ? isOutgoing
                              ? 'Reddedildi'
                              : 'Cevaplanmadı'
                            : isOutgoing
                              ? 'Giden arama'
                              : 'Gelen arama';
                      return (
                        <div
                          key={call.id}
                          className="flex items-center gap-3 p-3.5 rounded-[22px] bg-surface-container border border-outline-variant"
                        >
                          <SafeImage
                            src={peerAvatar}
                            alt={peerName}
                            fallbackLabel={peerName}
                            className="w-11 h-11 rounded-full object-cover shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <p className={`text-[14px] font-semibold truncate ${isMissedOrDeclined && !isOutgoing ? 'text-primary' : 'text-white'}`}>
                              {peerName}
                            </p>
                            <div className="flex items-center gap-1.5 text-[12px] text-on-surface-variant mt-0.5">
                              {isMissedOrDeclined ? (
                                <PhoneMissed className="w-3.5 h-3.5 text-primary shrink-0" />
                              ) : isOutgoing ? (
                                <PhoneOutgoing className="w-3.5 h-3.5 text-status-connected shrink-0" />
                              ) : (
                                <PhoneIncoming className="w-3.5 h-3.5 text-highlight-yellow shrink-0" />
                              )}
                              <span className="truncate">{statusLabel}</span>
                              {call.createdAtMs && (
                                <span className="tabular-nums shrink-0">
                                  · {formatCallTime(call.createdAtMs)}
                                </span>
                              )}
                            </div>
                          </div>
                          {onStartCallFromHistory && peerUid && (
                            <button
                              type="button"
                              onClick={() => onStartCallFromHistory(call.mode, peerUid)}
                              aria-label={`${peerName} kişisini ${call.mode === 'video' ? 'görüntülü' : 'sesli'} ara`}
                              className="w-10 h-10 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary flex items-center justify-center text-white hover:text-primary transition-colors shrink-0 cursor-pointer"
                            >
                              {call.mode === 'video' ? (
                                <Video className="w-[18px] h-[18px]" />
                              ) : (
                                <Phone className="w-[18px] h-[18px]" />
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
              );
            })() : (
              <>
            {onOpenSavedItems && !q && (
              <button
                type="button"
                onClick={onOpenSavedItems}
                className="flex items-center gap-3.5 p-3.5 rounded-[24px] bg-surface-container border border-highlight-yellow/35 hover:border-highlight-yellow/70 transition-all text-left cursor-pointer"
              >
                <span className="w-11 h-11 rounded-full bg-highlight-yellow/15 text-highlight-yellow flex items-center justify-center shrink-0">
                  <Bookmark className="w-5 h-5" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-white truncate">
                    Kendime Notlar & Yıldızlılar
                  </p>
                  <p className="text-[12px] text-on-surface-variant truncate">
                    {savedItemsCount > 0
                      ? `${savedItemsCount} kayıtlı öğe · dokun ve görüntüle`
                      : 'Hızlı not al veya önemli mesajları yıldızla'}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-highlight-yellow shrink-0" />
              </button>
            )}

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
                          {drafts[`dm:${chat.id}`] ? (
                            <p className="text-[13px] truncate">
                              <span className="text-primary font-medium">Taslak: </span>
                              <span className="text-on-surface-variant">{drafts[`dm:${chat.id}`]}</span>
                            </p>
                          ) : (
                            <p className="text-[13px] text-on-surface-variant truncate">
                              <HighlightText text={chat.lastMessage} query={query} />
                            </p>
                          )}
                          {chat.unreadCount > 0 ? (
                            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-semibold tabular-nums shrink-0">
                              {chat.unreadCount}
                            </span>
                          ) : chat.manualUnread ? (
                            <span
                              aria-label="Okunmamış olarak işaretlendi"
                              className="w-2.5 h-2.5 rounded-full bg-primary shrink-0"
                            />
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

                    <div className="flex items-center gap-0.5 shrink-0">
                      {onToggleManualUnread && (
                        <button
                          type="button"
                          onClick={() => onToggleManualUnread(chat.id)}
                          aria-label={chat.manualUnread ? 'Okundu işaretle' : 'Okunmamış işaretle'}
                          title={chat.manualUnread ? 'Okundu işaretle' : 'Okunmamış işaretle'}
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            chat.manualUnread
                              ? 'text-primary bg-primary/10 hover:bg-primary/20'
                              : 'text-on-surface-variant hover:text-white hover:bg-surface-container-high'
                          }`}
                        >
                          {chat.manualUnread ? (
                            <MailOpen className="w-3.5 h-3.5" />
                          ) : (
                            <Mail className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      {onToggleArchiveChat && (
                        <button
                          type="button"
                          onClick={() => onToggleArchiveChat(chat.id)}
                          aria-label={chat.archived ? 'Arşivden çıkar' : 'Sohbeti arşivle'}
                          title={chat.archived ? 'Arşivden çıkar' : 'Arşivle'}
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            chat.archived
                              ? 'text-primary bg-primary/10 hover:bg-primary/20'
                              : 'text-on-surface-variant hover:text-white hover:bg-surface-container-high'
                          }`}
                        >
                          {chat.archived ? (
                            <ArchiveRestore className="w-3.5 h-3.5" />
                          ) : (
                            <Archive className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                      {onTogglePinChat && (
                        <button
                          type="button"
                          onClick={() => onTogglePinChat(chat.id)}
                          aria-label={chat.pinned ? 'Sabitlemeyi kaldır' : 'Sohbeti sabitle'}
                          title={chat.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
                          className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            chat.pinned
                              ? 'text-highlight-yellow bg-highlight-yellow/10 hover:bg-highlight-yellow/20'
                              : 'text-on-surface-variant hover:text-white hover:bg-surface-container-high'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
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
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
