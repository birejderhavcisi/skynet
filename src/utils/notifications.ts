export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isIosSafariNotStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    Boolean((navigator as { standalone?: boolean }).standalone);
  return !standalone;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
    osc.onended = () => {
      void ctx.close().catch(() => {});
    };
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}

async function getReadyServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing && existing.active) return existing;

    const ready = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 2500)),
    ]);
    return ready ?? existing ?? null;
  } catch {
    return null;
  }
}

export type BrowserNotificationKind = 'dm' | 'room' | 'call' | 'invite' | 'system';

export interface BrowserNotificationPayload {
  title: string;
  body: string;
  tag?: string;
  icon?: string;
  kind?: BrowserNotificationKind;
  targetRoute?: 'chat-thread' | 'room-thread' | 'chats' | 'rooms' | 'home';
  targetId?: string;
  requireInteraction?: boolean;
}

function formatNotificationBody(raw: string): string {
  const cleaned = (raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return 'Yeni bildirim';
  if (cleaned.length > 140) return `${cleaned.slice(0, 137)}…`;
  return cleaned;
}

function resolveNotificationIcon(icon?: string): string {
  if (
    icon &&
    !icon.startsWith('/src/assets/images/avatar_') &&
    (icon.startsWith('https://') || icon.startsWith('http://') || icon.startsWith('/')) &&
    icon.length <= 500
  ) {
    return icon;
  }
  return '/pwa-192x192.png';
}

function buildNotificationActions(kind: BrowserNotificationKind): { action: string; title: string }[] {
  if (kind === 'call') {
    return [
      { action: 'open', title: 'Aramaya Dön' },
      { action: 'dismiss', title: 'Kapat' },
    ];
  }
  if (kind === 'dm' || kind === 'room' || kind === 'invite') {
    return [
      { action: 'open', title: 'Aç' },
      { action: 'dismiss', title: 'Kapat' },
    ];
  }
  return [];
}

export async function showBrowserNotification(
  titleOrPayload: string | BrowserNotificationPayload,
  bodyArg?: string,
  tagArg?: string
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') return false;

  const payload: BrowserNotificationPayload =
    typeof titleOrPayload === 'string'
      ? { title: titleOrPayload, body: bodyArg || '', tag: tagArg, kind: 'system' }
      : titleOrPayload;

  const kind: BrowserNotificationKind = payload.kind || 'system';
  const cleanTitle = (payload.title || 'SkyNet').trim().slice(0, 64) || 'SkyNet';
  const cleanBody = formatNotificationBody(payload.body);
  const groupTag = payload.tag
    ? `skynet-${kind}-${payload.tag}`
    : `skynet-${kind}-default`;
  const icon = resolveNotificationIcon(payload.icon);
  const actions = buildNotificationActions(kind);
  const deepUrl =
    payload.targetRoute && payload.targetId
      ? `/?open=${encodeURIComponent(payload.targetRoute)}&id=${encodeURIComponent(payload.targetId)}`
      : '/';

  const options: NotificationOptions & {
    renotify?: boolean;
    vibrate?: number[];
    timestamp?: number;
    actions?: { action: string; title: string }[];
  } = {
    body: cleanBody,
    icon,
    badge: '/pwa-192x192.png',
    tag: groupTag,
    renotify: true,
    lang: 'tr',
    dir: 'ltr',
    timestamp: Date.now(),
    vibrate: kind === 'call' ? [240, 100, 240, 100, 240] : [120, 60, 120],
    silent: false,
    requireInteraction: Boolean(payload.requireInteraction || kind === 'call'),
    ...(actions.length > 0 ? { actions } : {}),
    data: {
      url: deepUrl,
      tag: groupTag,
      kind,
      targetRoute: payload.targetRoute,
      targetId: payload.targetId,
    },
  };

  try {
    const reg = await getReadyServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(cleanTitle, options);
      return true;
    }
  } catch {
    // Fall through to standard Notification constructor where allowed
  }

  try {
    const notif = new Notification(cleanTitle, {
      body: cleanBody,
      icon,
      badge: '/pwa-192x192.png',
      tag: groupTag,
      lang: 'tr',
      dir: 'ltr',
      silent: false,
      requireInteraction: Boolean(payload.requireInteraction || kind === 'call'),
    });
    notif.onclick = () => {
      window.focus();
      notif.close();
      if (payload.targetRoute && payload.targetId) {
        window.postMessage(
          {
            type: 'SKYNET_NOTIFICATION_CLICK',
            data: { targetRoute: payload.targetRoute, targetId: payload.targetId, kind },
          },
          window.location.origin
        );
      }
    };
    return true;
  } catch {
    return false;
  }
}
