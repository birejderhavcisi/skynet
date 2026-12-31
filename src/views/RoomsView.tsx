import { useState } from 'react';
import { KeyRound, Lock, Pin, Plus, Search, X } from 'lucide-react';
import type { AppNotification, Room, RouteName } from '../types';
import { Header } from '../components/Header';
import { HighlightText } from '../components/HighlightText';
import { RoomIcon } from '../components/SkyNetLogo';

interface RoomsViewProps {
  rooms: Room[];
  notifications: AppNotification[];
  onMarkAllNotificationsRead: () => void;
  onMarkNotificationRead?: (id: string) => void;
  onDeleteNotification?: (id: string) => void;
  onClearAllNotifications?: () => void;
  onOpenNotification?: (item: AppNotification) => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
  onOpenCreateRoom: () => void;
  onTogglePinRoom?: (roomId: string) => void;
  onJoinByCode?: (code: string) => Promise<void>;
  drafts?: Record<string, string>;
}

type RoomCategoryFilter = 'all' | 'popular' | 'interest' | 'joined';
type RoomSortMode = 'active' | 'newest' | 'az';

export function RoomsView({
  rooms,
  notifications,
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
  onDeleteNotification,
  onClearAllNotifications,
  onOpenNotification,
  onNavigate,
  onOpenCreateRoom,
  onTogglePinRoom,
  onJoinByCode,
  drafts = {},
}: RoomsViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<RoomCategoryFilter>('all');
  const [sortMode, setSortMode] = useState<RoomSortMode>('active');
  const [codeOpen, setCodeOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeErr, setCodeErr] = useState<string | null>(null);

  const q = query.trim().toLowerCase();
  const filtered = [...rooms]
    .filter((room) => {
      const matchesQ =
        !q ||
        room.tag.toLowerCase().includes(q) ||
        room.description.toLowerCase().includes(q);
      const matchesCat =
        category === 'all' ||
        (category === 'joined' ? Boolean(room.joined) : room.category === category);
      return matchesQ && matchesCat;
    })
    .sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      if (sortMode === 'az') return a.tag.localeCompare(b.tag, 'tr');
      if (sortMode === 'newest') return (b.lastMessageAtMs ?? 0) - (a.lastMessageAtMs ?? 0);
      return b.activeCount - a.activeCount;
    });

  const tabs: { id: RoomCategoryFilter; label: string }[] = [
    { id: 'all', label: 'Tümü' },
    { id: 'popular', label: 'Popüler' },
    { id: 'interest', label: 'İlgi Alanları' },
    { id: 'joined', label: 'Katıldıklarım' },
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
        pageTitle="Odalar"
      />

      <div className="flex-1 flex flex-col bg-background rounded-t-[28px] lg:rounded-t-none lg:border-t lg:border-outline-variant/60 pt-5 lg:pt-6">
        <div className="w-full max-w-4xl mx-auto flex flex-col flex-1">
          <div className="px-5 sm:px-6 lg:px-8 pb-5 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 flex items-center">
                <Search className="w-4 h-4 text-on-surface-variant absolute left-4 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Oda veya konu ara..."
                  aria-label="Oda veya konu ara"
                  className="w-full rounded-full bg-surface-container border border-outline-variant pl-11 pr-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (rooms.length > 0) onNavigate('join-room', rooms[0].id);
                  else onOpenCreateRoom();
                }}
                className="inline-flex items-center justify-center h-11 px-4 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold shrink-0 active:scale-95 transition-all whitespace-nowrap cursor-pointer"
              >
                {rooms.length > 0 ? '+ Katıl' : '+ Oda Kur'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Oda kategorileri"
                className="flex items-center gap-2 overflow-x-auto no-scrollbar"
              >
                {tabs.map((tab) => {
                  const active = category === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setCategory(tab.id)}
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
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as RoomSortMode)}
                aria-label="Oda sıralaması"
                className="rounded-full bg-surface-container border border-outline-variant px-3 py-1.5 text-[12px] font-medium text-white focus:outline-none focus:border-primary cursor-pointer"
              >
                <option value="active">En Aktif</option>
                <option value="newest">En Yeni</option>
                <option value="az">A-Z</option>
              </select>
            </div>
          </div>

          <main className="flex-1 px-5 sm:px-6 lg:px-8 pb-24 lg:pb-10 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-baseline gap-2.5">
                <h2 className="text-[16px] font-semibold text-white">
                  Tüm Odalar
                </h2>
                <span className="text-[12px] text-on-surface-variant tabular-nums">
                  {filtered.length} oda aktif
                </span>
              </div>
              <div className="flex items-center gap-2">
                {onJoinByCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCodeOpen((v) => !v);
                      setCodeErr(null);
                    }}
                    className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-white text-[12px] font-medium active:scale-95 transition-all whitespace-nowrap cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-highlight-yellow" />
                    <span>Kod ile Katıl</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenCreateRoom}
                  className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-surface-container-high border border-primary/60 text-white hover:border-primary text-[12px] font-medium active:scale-95 transition-all whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-primary" />
                  <span>Oda Kur</span>
                </button>
              </div>
            </div>

            {codeOpen && onJoinByCode && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const cleaned = inviteCode.trim().toUpperCase();
                  if (cleaned.length < 4) {
                    setCodeErr('En az 4 karakterli davet kodunu gir.');
                    return;
                  }
                  setCodeBusy(true);
                  setCodeErr(null);
                  void onJoinByCode(cleaned)
                    .then(() => {
                      setInviteCode('');
                      setCodeOpen(false);
                    })
                    .catch((err) => {
                      setCodeErr(
                        err instanceof Error ? err.message : 'Odaya katılınamadı.'
                      );
                    })
                    .finally(() => setCodeBusy(false));
                }}
                className="rounded-[20px] bg-surface-container border border-primary/40 p-4 flex flex-col gap-2.5 skynet-dropdown-in"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-white inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-primary" />
                    Davet Kodu ile Odaya Katıl
                  </span>
                  <button
                    type="button"
                    onClick={() => setCodeOpen(false)}
                    aria-label="Kapat"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={16}
                    value={inviteCode}
                    onChange={(e) => {
                      setInviteCode(e.target.value.toUpperCase());
                      if (codeErr) setCodeErr(null);
                    }}
                    placeholder="Örn: A7K9P2"
                    className="flex-1 min-w-0 rounded-full bg-background border border-outline-variant px-4 py-2 text-[13px] tracking-wider uppercase text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    disabled={codeBusy}
                    className="px-4 py-2 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {codeBusy ? 'Aranıyor...' : 'Katıl'}
                  </button>
                </div>
                {codeErr && (
                  <p className="text-[12px] text-primary px-1">{codeErr}</p>
                )}
              </form>
            )}

            {filtered.length === 0 ? (
              <div className="py-12 px-6 text-center rounded-[24px] bg-surface-container border border-outline-variant flex flex-col items-center gap-3">
                <p className="text-[14px] font-medium text-white">
                  {rooms.length === 0
                    ? 'Henüz aktif oda yok'
                    : 'Aramana uygun oda bulunamadı'}
                </p>
                <p className="text-[12px] text-on-surface-variant max-w-xs">
                  {rooms.length === 0
                    ? 'Kendi odanı kurup diğer SkyNet üyeleriyle anlık sohbete başlayabilirsin.'
                    : 'Farklı bir kategori veya arama terimi dene.'}
                </p>
                {rooms.length === 0 && (
                  <button
                    type="button"
                    onClick={onOpenCreateRoom}
                    className="mt-1 px-5 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
                  >
                    İlk Odayı Kur
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filtered.map((room) => (
                  <div
                    key={room.id}
                    className={`flex items-center gap-1.5 pr-2.5 rounded-[24px] bg-surface-container border transition-all ${
                      room.pinned
                        ? 'border-highlight-yellow/40 hover:border-highlight-yellow/70'
                        : room.isNew
                          ? 'border-primary/50 hover:border-primary'
                          : 'border-outline-variant hover:border-primary/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          room.joined ? 'room-thread' : 'join-room',
                          room.id
                        )
                      }
                      className="flex-1 min-w-0 flex items-center gap-3.5 p-3.5 pr-1 active:scale-[0.99] transition-transform text-left cursor-pointer"
                    >
                      <span
                        className={`relative w-12 h-12 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center shrink-0 ${
                          room.pinned
                            ? 'text-highlight-yellow'
                            : room.isNew
                              ? 'text-primary'
                              : 'text-white'
                        }`}
                      >
                        <RoomIcon icon={room.icon} className="w-[22px] h-[22px]" />
                        <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-status-connected border-2 border-surface-container" />
                      </span>

                      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14px] font-semibold text-white truncate">
                            <HighlightText text={room.tag} query={query} />
                          </span>
                          {room.pinned && (
                            <span className="text-[11px] font-medium text-highlight-yellow shrink-0">
                              · Sabit
                            </span>
                          )}
                          {room.isNew && (
                            <span className="text-[11px] font-medium text-primary shrink-0">
                              · Yeni
                            </span>
                          )}
                        </div>
                        <p className="text-[13px] text-on-surface-variant truncate">
                          {drafts[`room:${room.id}`]?.trim() ? (
                            <>
                              <span className="text-primary font-medium">Taslak: </span>
                              <span className="text-white/85">{drafts[`room:${room.id}`].trim()}</span>
                            </>
                          ) : (
                            <HighlightText text={room.description} query={query} />
                          )}
                        </p>
                        <span className="text-[12px] text-on-surface-variant tabular-nums">
                          {room.activeCount} kişi aktif
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {(room.unreadCount ?? 0) > 0 && (
                          <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-semibold tabular-nums shrink-0">
                            {room.unreadCount}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center justify-center h-7 px-3 rounded-full text-[12px] font-medium shrink-0 ${
                            room.joined
                              ? 'bg-primary text-white'
                              : 'bg-surface-container-high border border-outline-variant text-white'
                          }`}
                        >
                          {room.joined ? 'Aç' : 'Katıl'}
                        </span>
                      </div>
                    </button>

                    {onTogglePinRoom && (
                      <button
                        type="button"
                        onClick={() => onTogglePinRoom(room.id)}
                        aria-label={room.pinned ? 'Sabitlemeyi kaldır' : 'Odayı sabitle'}
                        title={room.pinned ? 'Sabitlemeyi kaldır' : 'Sabitle'}
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                          room.pinned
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
          </main>
        </div>
      </div>
    </div>
  );
}
