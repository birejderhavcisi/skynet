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

export type AutoLockDelayOption = 0 | 1 | 5 | 15 | 30 | -1;

export const AUTO_LOCK_OPTIONS: { value: AutoLockDelayOption; label: string }[] = [
  { value: 0, label: 'Hemen' },
  { value: 1, label: '1 dk' },
  { value: 5, label: '5 dk' },
  { value: 15, label: '15 dk' },
  { value: 30, label: '30 dk' },
  { value: -1, label: 'Kapalı' },
];

export const PIN_MAX_FAILED_ATTEMPTS = 5;
export const PIN_LOCKOUT_DURATION_MS = 30_000;

export interface PinLockState {
  enabled: boolean;
  hash: string;
  salt: string;
  ownerUid?: string;
  biometricEnabled?: boolean;
  biometricCredentialId?: string;
  autoLockMinutes?: AutoLockDelayOption;
  requireOnRelogin?: boolean;
  preferBiometricOnOpen?: boolean;
  failedAttempts?: number;
  lockedUntilMs?: number;
}

const VALID_AUTO_LOCK_VALUES = new Set<number>([0, 1, 5, 15, 30, -1]);

function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function normalizePinLockState(parsed: Partial<PinLockState>): PinLockState | null {
  const hasPin = typeof parsed.hash === 'string' && parsed.hash.length > 0 && typeof parsed.salt === 'string' && parsed.salt.length > 0;
  const hasBio = Boolean(parsed.biometricEnabled) && typeof parsed.biometricCredentialId === 'string' && parsed.biometricCredentialId.length > 0;
  if (!parsed.enabled || (!hasPin && !hasBio)) return null;
  const autoLockMinutes =
    typeof parsed.autoLockMinutes === 'number' && VALID_AUTO_LOCK_VALUES.has(parsed.autoLockMinutes)
      ? (parsed.autoLockMinutes as AutoLockDelayOption)
      : 1;
  return {
    enabled: true,
    hash: hasPin ? parsed.hash! : '',
    salt: hasPin ? parsed.salt! : '',
    ownerUid: typeof parsed.ownerUid === 'string' && parsed.ownerUid.length > 0 ? parsed.ownerUid : undefined,
    biometricEnabled: hasBio,
    biometricCredentialId: hasBio ? parsed.biometricCredentialId : undefined,
    autoLockMinutes,
    requireOnRelogin: parsed.requireOnRelogin !== false,
    preferBiometricOnOpen: parsed.preferBiometricOnOpen !== false,
    failedAttempts:
      typeof parsed.failedAttempts === 'number' && Number.isFinite(parsed.failedAttempts) && parsed.failedAttempts > 0
        ? Math.floor(parsed.failedAttempts)
        : 0,
    lockedUntilMs:
      typeof parsed.lockedUntilMs === 'number' && Number.isFinite(parsed.lockedUntilMs)
        ? parsed.lockedUntilMs
        : undefined,
  };
}

function persistPinLockState(state: PinLockState | null): void {
  try {
    if (!state) {
      window.localStorage.removeItem(PIN_LOCK_KEY);
    } else {
      window.localStorage.setItem(PIN_LOCK_KEY, JSON.stringify(state));
    }
  } catch {
    // ignore storage errors
  }
}

export function hasConfiguredPin(state: PinLockState | null | undefined): boolean {
  return Boolean(state && state.enabled && state.hash.length > 0 && state.salt.length > 0);
}

export function hasConfiguredBiometric(state: PinLockState | null | undefined): boolean {
  return Boolean(state && state.enabled && state.biometricEnabled && state.biometricCredentialId);
}

export function formatAutoLockLabel(value: AutoLockDelayOption | undefined): string {
  const target = value ?? 1;
  return AUTO_LOCK_OPTIONS.find((opt) => opt.value === target)?.label || '1 dk';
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
    return normalizePinLockState(parsed);
  } catch {
    // ignore storage errors
  }
  return null;
}

export async function savePinLock(
  pin: string,
  existing?: PinLockState | null,
  ownerUid?: string
): Promise<PinLockState> {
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
  const state: PinLockState = {
    enabled: true,
    hash,
    salt,
    ownerUid: ownerUid || existing?.ownerUid,
    biometricEnabled: Boolean(existing?.biometricEnabled && existing?.biometricCredentialId),
    biometricCredentialId: existing?.biometricCredentialId,
    autoLockMinutes: existing?.autoLockMinutes ?? 1,
    requireOnRelogin: existing?.requireOnRelogin !== false,
    preferBiometricOnOpen: existing?.preferBiometricOnOpen !== false,
    failedAttempts: 0,
    lockedUntilMs: undefined,
  };
  persistPinLockState(state);
  return state;
}

export function saveLockPreferences(
  current: PinLockState | null,
  patch: Partial<
    Pick<
      PinLockState,
      | 'ownerUid'
      | 'biometricEnabled'
      | 'biometricCredentialId'
      | 'autoLockMinutes'
      | 'requireOnRelogin'
      | 'preferBiometricOnOpen'
      | 'failedAttempts'
      | 'lockedUntilMs'
    >
  >
): PinLockState | null {
  const merged: Partial<PinLockState> = {
    enabled: true,
    hash: current?.hash ?? '',
    salt: current?.salt ?? '',
    ownerUid: patch.ownerUid !== undefined ? patch.ownerUid : current?.ownerUid,
    biometricEnabled: patch.biometricEnabled !== undefined ? patch.biometricEnabled : current?.biometricEnabled,
    biometricCredentialId:
      patch.biometricCredentialId !== undefined ? patch.biometricCredentialId : current?.biometricCredentialId,
    autoLockMinutes: patch.autoLockMinutes !== undefined ? patch.autoLockMinutes : current?.autoLockMinutes ?? 1,
    requireOnRelogin: patch.requireOnRelogin !== undefined ? patch.requireOnRelogin : current?.requireOnRelogin !== false,
    preferBiometricOnOpen:
      patch.preferBiometricOnOpen !== undefined
        ? patch.preferBiometricOnOpen
        : current?.preferBiometricOnOpen !== false,
    failedAttempts: patch.failedAttempts !== undefined ? patch.failedAttempts : current?.failedAttempts ?? 0,
    lockedUntilMs: 'lockedUntilMs' in patch ? patch.lockedUntilMs : current?.lockedUntilMs,
  };
  const normalized = normalizePinLockState(merged);
  persistPinLockState(normalized);
  return normalized;
}

export async function verifyPinLock(pin: string, state: PinLockState): Promise<boolean> {
  if (!hasConfiguredPin(state)) return false;
  const computed = await hashPin(pin, state.salt);
  return computed === state.hash;
}

export function recordPinFailure(state: PinLockState): PinLockState {
  const nextAttempts = (state.failedAttempts ?? 0) + 1;
  const shouldLockOut = nextAttempts >= PIN_MAX_FAILED_ATTEMPTS;
  const next: PinLockState = {
    ...state,
    failedAttempts: shouldLockOut ? 0 : nextAttempts,
    lockedUntilMs: shouldLockOut ? Date.now() + PIN_LOCKOUT_DURATION_MS : undefined,
  };
  persistPinLockState(next);
  return next;
}

export function resetPinFailures(state: PinLockState): PinLockState {
  if (!state.failedAttempts && !state.lockedUntilMs) return state;
  const next: PinLockState = {
    ...state,
    failedAttempts: 0,
    lockedUntilMs: undefined,
  };
  persistPinLockState(next);
  return next;
}

export function clearPinLock(): void {
  persistPinLockState(null);
}

export async function isBiometricSupported(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      !('PublicKeyCredential' in window) ||
      !navigator.credentials ||
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function registerBiometricCredential(
  uid: string,
  displayName: string
): Promise<{ ok: true; credentialId: string } | { ok: false; error: string }> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return {
      ok: false,
      error: 'Bu cihaz veya tarayıcı yerleşik biyometrik doğrulamayı desteklemiyor.',
    };
  }
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const userBytes = new TextEncoder().encode(uid).slice(0, 64);
    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: { name: 'SkyNet' },
        user: {
          id: userBytes,
          name: displayName || uid,
          displayName: displayName || 'SkyNet Kullanıcısı',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 60_000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;
    if (!credential || !credential.rawId) {
      return { ok: false, error: 'Biyometrik kayıt oluşturulamadı.' };
    }
    return { ok: true, credentialId: bufferToBase64Url(credential.rawId) };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'NotAllowedError') {
      return { ok: false, error: 'Biyometrik doğrulama iptal edildi veya izin verilmedi.' };
    }
    if (name === 'SecurityError') {
      return { ok: false, error: 'Bu pencere/alan adında biyometrik doğrulamaya tarayıcı izin vermiyor.' };
    }
    return { ok: false, error: 'Biyometrik doğrulama etkinleştirilemedi.' };
  }
}

export async function verifyBiometricCredential(
  credentialId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supported = await isBiometricSupported();
  if (!supported) {
    return {
      ok: false,
      error: 'Biyometrik doğrulama bu cihazda kullanılamıyor. PIN ile devam et.',
    };
  }
  try {
    const challenge = new Uint8Array(32);
    crypto.getRandomValues(challenge);
    const idBytes = base64UrlToUint8Array(credentialId);
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [
          {
            id: idBytes as BufferSource,
            type: 'public-key',
          },
        ],
        userVerification: 'required',
        timeout: 60_000,
      },
    });
    if (!assertion) {
      return { ok: false, error: 'Biyometrik doğrulama başarısız oldu.' };
    }
    return { ok: true };
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'NotAllowedError') {
      return { ok: false, error: 'Biyometrik doğrulama iptal edildi.' };
    }
    if (name === 'SecurityError') {
      return { ok: false, error: 'Biyometrik doğrulamaya bu pencerede izin verilmiyor.' };
    }
    return { ok: false, error: 'Biyometrik doğrulama tamamlanamadı.' };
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
 * Removes all user-scoped drafts, offline outbox entries, notification mute rules,
 * and cached per-UID keys from localStorage on sign-out.
 * Preserves the salted device lock hash / WebAuthn credential descriptor ONLY when
 * `preserveDeviceLock` is true AND the user enabled `requireOnRelogin`.
 */
export function clearSensitiveLocalData(options?: { preserveDeviceLock?: boolean }): void {
  try {
    const currentLock = options?.preserveDeviceLock ? getSavedPinLock() : null;
    const keepLock = Boolean(currentLock && currentLock.requireOnRelogin !== false);
    const staticKeys = [
      DRAFTS_KEY,
      QUIET_HOURS_KEY,
      ROOM_NOTIFY_KEY,
      MUTED_STORIES_KEY,
      'skynet_offline_outbox_v1',
    ];
    if (!keepLock) {
      staticKeys.push(PIN_LOCK_KEY);
    }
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



