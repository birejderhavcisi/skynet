import { Home, MessageCircle, MessageSquareText, User } from 'lucide-react';
import type { RouteName } from '../types';

interface BottomNavProps {
  route: RouteName;
  onNavigate: (route: RouteName) => void;
  totalUnreadChats: number;
}

const TABS: { id: RouteName; label: string; icon: typeof Home }[] = [
  { id: 'home', label: 'Ana Ekran', icon: Home },
  { id: 'chats', label: 'Sohbetler', icon: MessageCircle },
  { id: 'rooms', label: 'Odalar', icon: MessageSquareText },
  { id: 'profile', label: 'Profil', icon: User },
];

export function BottomNav({
  route,
  onNavigate,
  totalUnreadChats,
}: BottomNavProps) {
  return (
    <nav
      aria-label="Alt menü"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-4 items-center px-2 py-2.5 bg-background/85 backdrop-blur-md border-t border-outline-variant/60"
    >
      {TABS.map((tab) => {
        const active = route === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onNavigate(tab.id)}
            aria-current={active ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] active:scale-95 transition-all duration-150 cursor-pointer ${
              active
                ? 'text-white'
                : 'text-on-surface-variant hover:text-white'
            }`}
          >
            {active && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 w-24 h-14 bg-[radial-gradient(ellipse_75%_80%_at_50%_0%,rgba(255,255,255,0.34)_0%,rgba(255,255,255,0.08)_45%,transparent_80%)]"
              />
            )}
            <span className="relative">
              <Icon
                className="w-[21px] h-[21px]"
                strokeWidth={active ? 2.2 : 1.75}
              />
              {tab.id === 'chats' && totalUnreadChats > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-[11px] font-semibold text-white flex items-center justify-center tabular-nums">
                  {totalUnreadChats}
                </span>
              )}
            </span>
            <span className="relative text-[12px] leading-[15px] font-medium whitespace-nowrap">
              {tab.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
