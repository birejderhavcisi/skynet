const SESSION_ID_KEY = 'skynet_device_session_id_v1';

export interface DeviceSessionInfo {
  sessionId: string;
  deviceName: string;
  browser: string;
  os: string;
  isMobile: boolean;
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '');
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateDeviceSessionId(): string {
  try {
    const existing = window.localStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created = `sess-${generateId()}`.slice(0, 64);
    window.localStorage.setItem(SESSION_ID_KEY, created);
    return created;
  } catch {
    return `sess-${generateId()}`.slice(0, 64);
  }
}

export function detectDeviceSession(): DeviceSessionInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';

  let os = 'Bilinmeyen Sistem';
  let isMobile = false;

  if (/iPhone/i.test(ua)) {
    os = 'iPhone';
    isMobile = true;
  } else if (/iPad/i.test(ua)) {
    os = 'iPad';
    isMobile = true;
  } else if (/Android/i.test(ua)) {
    os = 'Android';
    isMobile = true;
  } else if (/Windows/i.test(ua)) {
    os = 'Windows';
  } else if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'macOS';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
  }

  let browser = 'Tarayıcı';
  if (/Edg\//i.test(ua)) {
    browser = 'Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browser = 'Opera';
  } else if (/Firefox\//i.test(ua)) {
    browser = 'Firefox';
  } else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) {
    browser = 'Chrome';
  } else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) {
    browser = 'Safari';
  }

  return {
    sessionId: getOrCreateDeviceSessionId(),
    deviceName: `${os} · ${browser}`,
    browser,
    os,
    isMobile,
  };
}

export function formatSessionRelativeTime(lastActiveMs: number): string {
  if (!lastActiveMs) return 'Aktif';
  const diffMs = Math.max(0, Date.now() - lastActiveMs);
  if (diffMs < 90 * 1000) return 'Şimdi aktif';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins} dk önce`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} sa önce`;
  const days = Math.floor(hours / 24);
  return `${days} gün önce`;
}
