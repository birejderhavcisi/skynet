import {
  Home,
  MessageCircle,
  MessageSquareText,
  Plus,
  Search,
  User,
} from 'lucide-react';
import type { ChatThreadSummary, ProfileState, Room, RouteName } from '../types';
import { PWAInstallButton } from './PWAUI';
import { RoomIcon, SafeImage, SkyNetLogo } from './SkyNetLogo';

interface DesktopSidebarProps {
  route: RouteName;
  activeChatId: string;
  activeRoomId: string;
  profile: ProfileState;
  rooms: Room[];
  chats: ChatThreadSummary[];
  onNavigate: (route: RouteName, targetId?: string) => void;
  onOpenCreateRoom: () => void;
  onOpenNewChat: () => void;
  onOpenGlobalSearch?: () => void;
}

const STATUS_DOT: Record<ProfileState['status'], string> = {
  Çevrimiçi: 'bg-status-connected',
  Meşgul: 'bg-highlight-yellow',
  'Rahatsız Etme': 'bg-primary',
  Görünmez: 'bg-outline',
};

export function DesktopSidebar({
  route,
  activeChatId,
  activeRoomId,
  profile,
  rooms,
  chats,
  onNavigate,
  onOpenCreateRoom,
  onOpenNewChat,
  onOpenGlobalSearch,
}: DesktopSidebarProps) {
  const totalUnread = chats.reduce((sum, c) => sum + c.unreadCount, 0);

  const navItems: { id: RouteName; label: string; icon: typeof Home; badge?: number }[] = [
    { id: 'home', label: 'Ana Ekran', icon: Home },
    { id: 'chats', label: 'Sohbetler', icon: MessageCircle, badge: totalUnread },
    { id: 'rooms', label: 'Odalar', icon: MessageSquareText },
    { id: 'profile', label: 'Profil', icon: User },
  ];

  return (
    <aside className="hidden lg:flex flex-col w-72 xl:w-80 shrink-0 h-dvh sticky top-0 bg-surface-elevated border-r border-outline-variant">
      {/* Brand */}
      <div className="px-6 pt-6 pb-5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2.5 cursor-pointer"
        >
          <SkyNetLogo className="w-8 h-8 shrink-0" />
          <span className="text-[24px] leading-[30px] tracking-[-0.3px] font-light text-white whitespace-nowrap shrink-0">
            SkyNet
          </span>
        </button>
        {onOpenGlobalSearch && (
          <button
            type="button"
            onClick={onOpenGlobalSearch}
            aria-label="Global arama"
            title="Tüm sohbet ve odalarda ara"
            className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-on-surface-variant hover:text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4 text-primary" />
          </button>
        )}
      </div>

      {/* Primary Navigation */}
      <nav aria-label="Ana menü" className="px-3 flex flex-col gap-1">
        {navItems.map((item) => {
          const active = route === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-full text-[14px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-surface-container-high text-white border border-primary/50'
                  : 'text-on-surface-variant hover:text-white hover:bg-surface-container border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon className={`w-[18px] h-[18px] ${active ? 'text-primary' : ''}`} />
                <span className="whitespace-nowrap">{item.label}</span>
              </span>
              {item.badge && item.badge > 0 ? (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Scrollable Quick Rooms & Chats */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-5 flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-2">
            <span className="text-[12px] font-medium text-on-surface-variant">
              Odalar
            </span>
            <button
              type="button"
              onClick={onOpenCreateRoom}
              aria-label="Yeni oda kur"
              className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col gap-0.5">
            {rooms.slice(0, 5).map((room) => {
              const active = route === 'room-thread' && activeRoomId === room.id;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() =>
                    onNavigate(room.joined ? 'room-thread' : 'join-room', room.id)
                  }
                  className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-[14px] text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface-container-high text-white'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 bg-surface-container border border-outline-variant ${
                        room.pinned ? 'text-highlight-yellow' : 'text-on-surface-variant'
                      }`}
                    >
                      <RoomIcon icon={room.icon} className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[13px] font-medium truncate">
                      {room.tag}
                    </span>
                  </span>
                  <span className="text-[12px] text-on-surface-variant tabular-nums shrink-0">
                    {room.activeCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between px-2">
            <span className="text-[12px] font-medium text-on-surface-variant">
              Son Sohbetler
            </span>
            <button
              type="button"
              onClick={onOpenNewChat}
              aria-label="Yeni sohbet başlat"
              className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-col gap-0.5">
            {chats.slice(0, 5).map((chat) => {
              const active = route === 'chat-thread' && activeChatId === chat.id;
              return (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => onNavigate('chat-thread', chat.id)}
                  className={`flex items-center gap-2.5 px-2.5 py-2 rounded-[14px] text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface-container-high text-white'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-white'
                  }`}
                >
                  <span className="relative shrink-0">
                    <SafeImage
                      src={chat.avatar}
                      alt={chat.name}
                      fallbackLabel={chat.name}
                      className="w-7 h-7 rounded-full object-cover"
                    />
                    {chat.online && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-status-connected border-2 border-surface-elevated" />
                    )}
                  </span>
                  <span className="flex-1 min-w-0 text-[13px] font-medium truncate">
                    {chat.name}
                  </span>
                  {chat.unreadCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                      {chat.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* User Profile Bar */}
      <div className="p-3 border-t border-outline-variant flex flex-col gap-2">
        <PWAInstallButton compact />
        <button
          type="button"
          onClick={() => onNavigate('profile')}
          className="w-full flex items-center gap-3 p-2 rounded-[18px] hover:bg-surface-container transition-colors text-left cursor-pointer"
        >
          <span className="relative shrink-0">
            <SafeImage
              src={profile.avatar}
              alt={profile.name}
              fallbackLabel={profile.name}
              className="w-10 h-10 rounded-full object-cover border border-outline-variant"
            />
            <span
              className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-surface-elevated ${STATUS_DOT[profile.status]}`}
            />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-white truncate">
              {profile.name}
            </p>
            <p className="text-[12px] text-on-surface-variant truncate">
              {profile.status}
            </p>
          </div>
        </button>
      </div>
    </aside>
  );
}
