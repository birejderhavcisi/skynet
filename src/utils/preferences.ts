import type { AccentThemeId, ChatWallpaperId } from '../types';

const ACCENT_KEY = 'skynet_accent_theme_v1';
const WALLPAPER_KEY = 'skynet_chat_wallpaper_v1';
const DRAFTS_KEY = 'skynet_message_drafts_v1';

export const ACCENT_THEMES: { id: AccentThemeId; label: string; color: string }[] = [
  { id: 'magenta', label: 'Neon Fuşya', color: '#ff0066' },
  { id: 'cyan', label: 'Siber Mavi', color: '#00d4ff' },
  { id: 'emerald', label: 'Zümrüt', color: '#10e890' },
  { id: 'amber', label: 'Amber Altın', color: '#ffba08' },
  { id: 'violet', label: 'Mor Nebula', color: '#a855f7' },
];

export const CHAT_WALLPAPERS: { id: ChatWallpaperId; label: string; className: string }[] = [
  { id: 'night', label: 'Saf Gece', className: 'chat-wallpaper-night' },
  { id: 'grid', label: 'Neon Izgara', className: 'chat-wallpaper-grid' },
  { id: 'stars', label: 'Yıldız Tozu', className: 'chat-wallpaper-stars' },
  { id: 'aurora', label: 'Kuzey Işıkları', className: 'chat-wallpaper-aurora' },
  { id: 'carbon', label: 'Karbon', className: 'chat-wallpaper-carbon' },
];

export function getSavedAccentTheme(): AccentThemeId {
  try {
    const raw = window.localStorage.getItem(ACCENT_KEY);
    if (ACCENT_THEMES.some((t) => t.id === raw)) return raw as AccentThemeId;
  } catch {
    // ignore storage errors
  }
  return 'magenta';
}

export function applyAccentTheme(id: AccentThemeId): void {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.accent = id;
  }
  try {
    window.localStorage.setItem(ACCENT_KEY, id);
  } catch {
    // ignore storage errors
  }
}

export function getSavedChatWallpaper(): ChatWallpaperId {
  try {
    const raw = window.localStorage.getItem(WALLPAPER_KEY);
    if (CHAT_WALLPAPERS.some((w) => w.id === raw)) return raw as ChatWallpaperId;
  } catch {
    // ignore storage errors
  }
  return 'night';
}

export function saveChatWallpaper(id: ChatWallpaperId): void {
  try {
    window.localStorage.setItem(WALLPAPER_KEY, id);
  } catch {
    // ignore storage errors
  }
}

export function getChatWallpaperClass(id: ChatWallpaperId): string {
  return CHAT_WALLPAPERS.find((w) => w.id === id)?.className || 'chat-wallpaper-night';
}

export function readAllDrafts(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof v === 'string' && v.length > 0) out[k] = v;
      }
      return out;
    }
  } catch {
    // ignore parse/storage errors
  }
  return {};
}

export function getDraft(key: string): string {
  const all = readAllDrafts();
  return all[key] || '';
}

export function setDraft(key: string, value: string): void {
  try {
    const all = readAllDrafts();
    const cleaned = value;
    if (cleaned.trim().length === 0) {
      if (!(key in all)) return;
      delete all[key];
    } else {
      all[key] = cleaned.slice(0, 1000);
    }
    window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
  } catch {
    // ignore storage errors
  }
}
