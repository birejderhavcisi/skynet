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

export interface QuietHoursConfig {
  enabled: boolean;
  start: string;
  end: string;
  mutedUntilMs?: number;
}

const QUIET_HOURS_KEY = 'skynet_quiet_hours_v1';
const PIN_LOCK_KEY = 'skynet_pin_lock_v1';

export function getSavedQuietHours(): QuietHoursConfig {
  try {
    const raw = window.localStorage.getItem(QUIET_HOURS_KEY);
    if (!raw) return { enabled: false, start: '23:00', end: '08:00' };
    const parsed = JSON.parse(raw) as Partial<QuietHoursConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      start: typeof parsed.start === 'string' && /^\d{2}:\d{2}$/.test(parsed.start) ? parsed.start : '23:00',
      end: typeof parsed.end === 'string' && /^\d{2}:\d{2}$/.test(parsed.end) ? parsed.end : '08:00',
      mutedUntilMs:
        typeof parsed.mutedUntilMs === 'number' && Number.isFinite(parsed.mutedUntilMs)
          ? parsed.mutedUntilMs
          : undefined,
    };
  } catch {
    return { enabled: false, start: '23:00', end: '08:00' };
  }
}

export function saveQuietHours(config: QuietHoursConfig): void {
  try {
    window.localStorage.setItem(QUIET_HOURS_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export interface PinLockState {
  enabled: boolean;
  hash: string;
  salt: string;
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:${pin}:skynet_pin_v1`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function getSavedPinLock(): PinLockState | null {
  try {
    const raw = window.localStorage.getItem(PIN_LOCK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PinLockState>;
    if (parsed.enabled && typeof parsed.hash === 'string' && typeof parsed.salt === 'string') {
      return { enabled: true, hash: parsed.hash, salt: parsed.salt };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function savePinLock(pin: string): Promise<PinLockState> {
  const saltBytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(saltBytes);
  } else {
    for (let i = 0; i < saltBytes.length; i++) saltBytes[i] = Math.floor(Math.random() * 256);
  }
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await hashPin(pin, salt);
  const state: PinLockState = { enabled: true, hash, salt };
  try {
    window.localStorage.setItem(PIN_LOCK_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
  return state;
}

export async function verifyPinLock(pin: string, state: PinLockState): Promise<boolean> {
  const computed = await hashPin(pin, state.salt);
  return computed === state.hash;
}

export function clearPinLock(): void {
  try {
    window.localStorage.removeItem(PIN_LOCK_KEY);
  } catch {
    // ignore storage errors
  }
}

export type RoomNotifyMode = 'all' | 'mentions' | 'muted';

const ROOM_NOTIFY_KEY = 'skynet_room_notify_modes_v1';
const MUTED_STORIES_KEY = 'skynet_muted_story_users_v1';

export function readAllRoomNotifyModes(): Record<string, RoomNotifyMode> {
  try {
    const raw = window.localStorage.getItem(ROOM_NOTIFY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object') {
      const out: Record<string, RoomNotifyMode> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (v === 'all' || v === 'mentions' || v === 'muted') out[k] = v;
      }
      return out;
    }
  } catch {
    // ignore storage errors
  }
  return {};
}

export function getRoomNotifyMode(roomId: string): RoomNotifyMode {
  return readAllRoomNotifyModes()[roomId] || 'all';
}

export function setRoomNotifyMode(roomId: string, mode: RoomNotifyMode): Record<string, RoomNotifyMode> {
  const next = { ...readAllRoomNotifyModes() };
  if (mode === 'all') {
    delete next[roomId];
  } else {
    next[roomId] = mode;
  }
  try {
    window.localStorage.setItem(ROOM_NOTIFY_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function getMutedStoryUsers(): string[] {
  try {
    const raw = window.localStorage.getItem(MUTED_STORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string' && x.length > 0);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function toggleMutedStoryUser(slug: string): string[] {
  const current = getMutedStoryUsers();
  const next = current.includes(slug)
    ? current.filter((x) => x !== slug)
    : [...current, slug];
  try {
    window.localStorage.setItem(MUTED_STORIES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

/**
 * Removes all user-scoped drafts, offline outbox entries, PIN lock state,
 * notification mute rules, and cached per-UID keys from localStorage on sign-out.
 */
export function clearSensitiveLocalData(): void {
  try {
    const staticKeys = [
      DRAFTS_KEY,
      QUIET_HOURS_KEY,
      PIN_LOCK_KEY,
      ROOM_NOTIFY_KEY,
      MUTED_STORIES_KEY,
      'skynet_offline_outbox_v1',
    ];
    for (const key of staticKeys) {
      window.localStorage.removeItem(key);
    }
    const dynamicPrefixes = [
      'skynet_avatar_',
      'skynet_seen_stories_',
      'skynet_pending_handle_',
    ];
    const toRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key && dynamicPrefixes.some((prefix) => key.startsWith(prefix))) {
        toRemove.push(key);
      }
    }
    for (const key of toRemove) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}


