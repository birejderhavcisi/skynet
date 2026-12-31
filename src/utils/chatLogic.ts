import type { PollOption } from '../types';

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Computes the next poll options and per-user vote map when `voterUid` picks `optionIndex`.
 * Clicking the same option again toggles the vote off cleanly.
 */
export function applyPollVote(
  options: PollOption[],
  existingVotes: Record<string, number> | undefined,
  voterUid: string,
  optionIndex: number
): {
  pollOptions: PollOption[];
  pollVotes: Record<string, number>;
  pollSelectedIndex: number | undefined;
} {
  const safeVotes: Record<string, number> = { ...(existingVotes ?? {}) };
  const prevIdx =
    typeof safeVotes[voterUid] === 'number' ? safeVotes[voterUid] : undefined;

  if (optionIndex < 0 || optionIndex >= options.length) {
    return {
      pollOptions: options,
      pollVotes: safeVotes,
      pollSelectedIndex: prevIdx,
    };
  }

  let nextSelected: number | undefined;
  const nextOptions = options.map((opt) => ({ ...opt }));

  if (prevIdx === optionIndex) {
    delete safeVotes[voterUid];
    nextOptions[optionIndex].votes = Math.max(0, nextOptions[optionIndex].votes - 1);
    nextSelected = undefined;
  } else {
    if (prevIdx !== undefined && prevIdx >= 0 && prevIdx < nextOptions.length) {
      nextOptions[prevIdx].votes = Math.max(0, nextOptions[prevIdx].votes - 1);
    }
    nextOptions[optionIndex].votes = Math.max(0, nextOptions[optionIndex].votes) + 1;
    safeVotes[voterUid] = optionIndex;
    nextSelected = optionIndex;
  }

  return {
    pollOptions: nextOptions,
    pollVotes: safeVotes,
    pollSelectedIndex: nextSelected,
  };
}

/**
 * Toggles an emoji reaction for `actorUid` using an authoritative per-user map
 * so reactions survive reloads without double-counting.
 */
export function toggleUserReaction(
  existingReactionUsers: Record<string, string[]> | undefined,
  actorUid: string,
  emoji: string
): {
  reactions: Record<string, number>;
  reactionUsers: Record<string, string[]>;
  myReactions: string[];
} {
  const nextUsers: Record<string, string[]> = {};
  if (existingReactionUsers) {
    for (const [key, list] of Object.entries(existingReactionUsers)) {
      if (Array.isArray(list)) {
        const cleaned = Array.from(new Set(list.filter((x) => typeof x === 'string' && x)));
        if (cleaned.length > 0) nextUsers[key] = cleaned;
      }
    }
  }

  const currentList = nextUsers[emoji] ?? [];
  if (currentList.includes(actorUid)) {
    const filtered = currentList.filter((u) => u !== actorUid);
    if (filtered.length > 0) nextUsers[emoji] = filtered;
    else delete nextUsers[emoji];
  } else {
    nextUsers[emoji] = [...currentList, actorUid];
  }

  const reactions: Record<string, number> = {};
  const myReactions: string[] = [];
  for (const [key, list] of Object.entries(nextUsers)) {
    reactions[key] = list.length;
    if (list.includes(actorUid)) myReactions.push(key);
  }

  return { reactions, reactionUsers: nextUsers, myReactions };
}

/**
 * Derives `myReactions` from stored `reactionUsers` map for a viewer UID.
 */
export function getMyReactionsFromMap(
  reactionUsers: Record<string, string[]> | undefined,
  myUid: string
): string[] {
  if (!reactionUsers || !myUid) return [];
  const mine: string[] = [];
  for (const [emoji, list] of Object.entries(reactionUsers)) {
    if (Array.isArray(list) && list.includes(myUid)) {
      mine.push(emoji);
    }
  }
  return mine;
}

/**
 * Checks whether a story is still live using its explicit expiresAtMs (6/12/24h)
 * or falling back to the default 24-hour window from createdAtMs.
 */
export function isStoryActive(
  createdAtMs: number,
  nowMs = Date.now(),
  expiresAtMs?: number
): boolean {
  if (typeof expiresAtMs === 'number' && Number.isFinite(expiresAtMs) && expiresAtMs > 0) {
    return nowMs <= expiresAtMs;
  }
  if (!createdAtMs || !Number.isFinite(createdAtMs)) return true;
  return nowMs - createdAtMs <= STORY_TTL_MS;
}

/**
 * Checks whether a peer is blocked by either UID or normalized @handle.
 */
export function isPeerBlocked(
  blockedList: string[],
  peerUid?: string,
  peerHandle?: string
): boolean {
  if (!blockedList || blockedList.length === 0) return false;
  const normalizedHandle = peerHandle
    ? peerHandle.split('·')[0].trim().toLowerCase()
    : '';
  return blockedList.some((entry) => {
    const val = entry.trim();
    if (!val) return false;
    if (peerUid && val === peerUid) return true;
    if (normalizedHandle && val.toLowerCase() === normalizedHandle) return true;
    return false;
  });
}

/**
 * Generates a short readable uppercase room invite code.
 */
export function generateInviteCode(seed = Math.random()): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  let state = Math.abs(seed * 1000000) || Date.now();
  for (let i = 0; i < 6; i++) {
    state = (state * 1664525 + 1013904223) % 4294967296;
    out += chars[Math.floor((state / 4294967296) * chars.length)];
  }
  return out;
}

/**
 * Validates room join code for private rooms. Public rooms allow joining by tag or empty/matching code.
 */
export function validateRoomJoinCode(
  privacy: 'public' | 'private',
  expectedInviteCode: string | undefined,
  roomTag: string,
  enteredCode: string
): boolean {
  const cleaned = enteredCode.trim();
  if (!cleaned) return false;
  if (privacy === 'public') {
    return (
      cleaned.toLowerCase() === roomTag.trim().toLowerCase() ||
      (Boolean(expectedInviteCode) && cleaned.toUpperCase() === expectedInviteCode!.trim().toUpperCase())
    );
  }
  if (!expectedInviteCode) return false;
  return cleaned.toUpperCase() === expectedInviteCode.trim().toUpperCase();
}

/**
 * Builds an OpenStreetMap URL for a shared location message.
 */
export function buildLocationMapUrl(
  locationTitle?: string,
  locationSubtitle?: string
): string {
  const combined = `${locationSubtitle || ''} ${locationTitle || ''}`.trim();
  const coordMatch = combined.match(/(-?\d{1,3}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/);
  if (coordMatch) {
    const lat = coordMatch[1];
    const lng = coordMatch[2];
    return `https://www.openstreetmap.org/?mlat=${encodeURIComponent(lat)}&mlon=${encodeURIComponent(lng)}#map=16/${encodeURIComponent(lat)}/${encodeURIComponent(lng)}`;
  }
  const query = encodeURIComponent(locationTitle || locationSubtitle || 'İstanbul');
  return `https://www.openstreetmap.org/search?query=${query}`;
}

/**
 * Computes whether a DM thread's latest message sent by me has been read by the peer.
 */
export function computeDmReadStatus(params: {
  myUid: string;
  peerUid: string;
  lastSenderId?: string;
  lastMessageAtMs: number;
  peerLastReadMs: number;
  readReceiptsEnabled: boolean;
}): 'sent' | 'read' {
  if (!params.readReceiptsEnabled) return 'sent';
  if (!params.lastSenderId || params.lastSenderId !== params.myUid) return 'sent';
  if (!params.lastMessageAtMs || !params.peerLastReadMs) return 'sent';
  return params.peerLastReadMs >= params.lastMessageAtMs ? 'read' : 'sent';
}

export const DISAPPEARING_OPTIONS: { seconds: number; label: string; shortLabel: string }[] = [
  { seconds: 0, label: 'Kapalı', shortLabel: '' },
  { seconds: 3600, label: '1 saat', shortLabel: '1 sa' },
  { seconds: 86400, label: '24 saat', shortLabel: '24 sa' },
  { seconds: 604800, label: '7 gün', shortLabel: '7 gün' },
];

/**
 * Returns true if a message has an expiration timestamp in the past.
 */
export function isMessageExpired(expiresAtMs: number | undefined, nowMs = Date.now()): boolean {
  if (typeof expiresAtMs !== 'number' || !Number.isFinite(expiresAtMs) || expiresAtMs <= 0) {
    return false;
  }
  return expiresAtMs <= nowMs;
}

/**
 * Returns a concise Turkish label for a disappearing-message timer duration in seconds.
 */
export function formatDisappearingLabel(seconds: number | undefined): string {
  if (!seconds || seconds <= 0) return 'Kapalı';
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))} dk`;
  if (seconds <= 86400) return `${Math.round(seconds / 3600)} saat`;
  return `${Math.round(seconds / 86400)} gün`;
}

/**
 * Validates and normalizes a permanent username handle chosen during onboarding.
 */
export function normalizeDesiredHandle(raw: string): { ok: true; handle: string } | { ok: false; error: string } {
  const stripped = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!stripped) {
    return { ok: false, error: 'Kullanıcı adı boş bırakılamaz.' };
  }
  const cleaned = stripped.replace(/[^a-z0-9_.-]/g, '');
  if (cleaned !== stripped) {
    return { ok: false, error: 'Yalnızca küçük harf, rakam ve _ . - karakterleri kullanılabilir.' };
  }
  if (cleaned.length < 3) {
    return { ok: false, error: 'Kullanıcı adı en az 3 karakter olmalı.' };
  }
  if (cleaned.length > 28) {
    return { ok: false, error: 'Kullanıcı adı en fazla 28 karakter olabilir.' };
  }
  return { ok: true, handle: `@${cleaned}` };
}

export type TextSegment =
  | { type: 'text'; value: string }
  | { type: 'link'; value: string; href: string };

const URL_CANDIDATE_REGEX = /((?:https?:\/\/|www\.)[^\s<>"']+)/gi;

function trimTrailingUrlPunctuation(raw: string): { url: string; trailing: string } {
  let url = raw;
  let trailing = '';
  while (url.length > 0) {
    const ch = url[url.length - 1];
    if (/[.,!?;:]/.test(ch)) {
      trailing = ch + trailing;
      url = url.slice(0, -1);
      continue;
    }
    if (ch === ')' || ch === ']' || ch === '}') {
      const openCh = ch === ')' ? '(' : ch === ']' ? '[' : '{';
      const opens = (url.match(new RegExp(`\\${openCh}`, 'g')) || []).length;
      const closes = (url.match(new RegExp(`\\${ch}`, 'g')) || []).length;
      if (closes > opens) {
        trailing = ch + trailing;
        url = url.slice(0, -1);
        continue;
      }
    }
    break;
  }
  return { url, trailing };
}

function toSafeHttpHref(rawUrl: string): string | null {
  const candidate = rawUrl.toLowerCase().startsWith('www.') ? `https://${rawUrl}` : rawUrl;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Splits message text into plain text segments and validated http(s) link segments.
 */
export function splitTextWithLinks(text: string): TextSegment[] {
  if (!text) return [];
  const segments: TextSegment[] = [];
  const pushText = (val: string) => {
    if (!val) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.type === 'text') {
      prev.value += val;
    } else {
      segments.push({ type: 'text', value: val });
    }
  };
  let lastIndex = 0;
  URL_CANDIDATE_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = URL_CANDIDATE_REGEX.exec(text)) !== null) {
    const matchStart = match.index;
    const rawMatch = match[0];

    if (matchStart > lastIndex) {
      pushText(text.slice(lastIndex, matchStart));
    }

    const { url, trailing } = trimTrailingUrlPunctuation(rawMatch);
    const safeHref = url ? toSafeHttpHref(url) : null;
    if (safeHref) {
      segments.push({ type: 'link', value: url, href: safeHref });
      pushText(trailing);
    } else {
      pushText(rawMatch);
    }

    lastIndex = matchStart + rawMatch.length;
  }

  if (lastIndex < text.length) {
    pushText(text.slice(lastIndex));
  }

  return segments;
}

/**
 * Returns true when two epoch-ms timestamps fall on the same local calendar day.
 */
export function isSameCalendarDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Formats a concise Turkish date divider label for chat timelines.
 */
export function getMessageDateLabel(createdAtMs: number, nowMs = Date.now()): string {
  if (!createdAtMs || !Number.isFinite(createdAtMs)) return '';
  if (isSameCalendarDay(createdAtMs, nowMs)) return 'Bugün';
  const yesterday = new Date(nowMs);
  yesterday.setDate(yesterday.getDate() - 1);
  if (isSameCalendarDay(createdAtMs, yesterday.getTime())) return 'Dün';
  const d = new Date(createdAtMs);
  const months = [
    'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık',
  ];
  const nowYear = new Date(nowMs).getFullYear();
  return d.getFullYear() === nowYear
    ? `${d.getDate()} ${months[d.getMonth()]}`
    : `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

/**
 * Checks whether a local time HH:MM window (including overnight ranges like 23:00-08:00) is active.
 */
export function isQuietHoursActive(
  config: { enabled: boolean; start: string; end: string },
  now: Date = new Date()
): boolean {
  if (!config.enabled) return false;
  const parseMinutes = (hhmm: string): number | null => {
    const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    if (!match) return null;
    const h = Number(match[1]);
    const m = Number(match[2]);
    if (h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
  };
  const startMin = parseMinutes(config.start);
  const endMin = parseMinutes(config.end);
  if (startMin === null || endMin === null || startMin === endMin) return false;
  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (startMin < endMin) {
    return nowMin >= startMin && nowMin < endMin;
  }
  return nowMin >= startMin || nowMin < endMin;
}

/**
 * Checks whether an individual story item has been seen locally or recorded in Firestore viewerIds.
 * Ignores legacy user-level `story-*` keys so newly posted stories always display an unseen ring.
 */
export function isStoryItemSeen(
  item: { id: string; viewerIds?: string[] },
  seenIds: string[],
  currentUid?: string | null
): boolean {
  if (!item.id) return true;
  if (seenIds.includes(item.id)) return true;
  if (currentUid && Array.isArray(item.viewerIds) && item.viewerIds.includes(currentUid)) {
    return true;
  }
  return false;
}

export function hasUnseenStoryItems(
  items: { id: string; viewerIds?: string[] }[],
  seenIds: string[],
  currentUid?: string | null
): boolean {
  return items.some((item) => !isStoryItemSeen(item, seenIds, currentUid));
}

export function getFirstUnseenStoryIndex(
  items: { id: string; viewerIds?: string[] }[],
  seenIds: string[],
  currentUid?: string | null
): number {
  const idx = items.findIndex((item) => !isStoryItemSeen(item, seenIds, currentUid));
  return idx >= 0 ? idx : 0;
}

export interface LinkPreviewMeta {
  href: string;
  domain: string;
  title: string;
  subtitle: string;
  siteName: string;
  faviconUrl: string;
  accent: 'youtube' | 'github' | 'social' | 'music' | 'map' | 'wiki' | 'web';
}

function prettifySlug(raw: string): string {
  try {
    return decodeURIComponent(raw)
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  } catch {
    return raw.replace(/[-_]+/g, ' ').trim();
  }
}

/**
 * Extracts safe, client-side link preview metadata from the first valid http(s) URL in text.
 * Never performs remote fetches or raw HTML rendering.
 */
export function extractFirstLinkPreview(text: string | undefined): LinkPreviewMeta | null {
  if (!text) return null;
  const linkSeg = splitTextWithLinks(text).find((s) => s.type === 'link');
  if (!linkSeg || linkSeg.type !== 'link') return null;

  try {
    const parsed = new URL(linkSeg.href);
    const domain = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    const parts = parsed.pathname.split('/').filter(Boolean);
    let accent: LinkPreviewMeta['accent'] = 'web';
    let siteName = domain;
    let title = domain;
    let subtitle = parsed.pathname !== '/' ? decodeURIComponent(parsed.pathname).slice(0, 72) : 'Bağlantıyı aç';

    if (domain.includes('youtube.com') || domain === 'youtu.be') {
      accent = 'youtube';
      siteName = 'YouTube';
      title = parsed.searchParams.get('v')
        ? `Video · ${parsed.searchParams.get('v')}`
        : parts[0]
          ? prettifySlug(parts[0])
          : 'YouTube Video';
      subtitle = 'Videoyu tarayıcıda aç';
    } else if (domain.includes('github.com')) {
      accent = 'github';
      siteName = 'GitHub';
      title = parts.length >= 2 ? `${parts[0]}/${parts[1]}` : parts[0] || 'GitHub';
      subtitle = parts.length > 2 ? prettifySlug(parts.slice(2).join(' / ')) : 'Depo veya proje';
    } else if (domain.includes('instagram.com') || domain === 'x.com' || domain.includes('twitter.com') || domain.includes('tiktok.com')) {
      accent = 'social';
      siteName = domain.includes('instagram')
        ? 'Instagram'
        : domain.includes('tiktok')
          ? 'TikTok'
          : 'X';
      title = parts[0] ? prettifySlug(parts[0]) : siteName;
      subtitle = parts.length > 1 ? 'Gönderiyi görüntüle' : 'Profili veya paylaşımı aç';
    } else if (domain.includes('spotify.com')) {
      accent = 'music';
      siteName = 'Spotify';
      title = parts[0] ? `${prettifySlug(parts[0])}` : 'Spotify';
      subtitle = 'Spotify üzerinde dinle';
    } else if (domain.includes('openstreetmap.org') || domain.includes('maps.google') || (domain.includes('google.') && parsed.pathname.includes('/maps'))) {
      accent = 'map';
      siteName = 'Harita';
      title = parsed.searchParams.get('query') || parsed.searchParams.get('q') || 'Konum Bağlantısı';
      subtitle = 'Konumu haritada aç';
    } else if (domain.includes('wikipedia.org')) {
      accent = 'wiki';
      siteName = 'Wikipedia';
      title = parts.length >= 2 ? prettifySlug(parts[parts.length - 1]) : 'Wikipedia';
      subtitle = 'Ansiklopedi maddesi';
    } else {
      const last = parts[parts.length - 1];
      if (last && last.length >= 2) {
        const cleaned = prettifySlug(last);
        title = cleaned.charAt(0).toUpperCase() + cleaned.slice(1).slice(0, 64);
      }
      subtitle = domain;
    }

    return {
      href: parsed.href,
      domain,
      title: title.slice(0, 80),
      subtitle: subtitle.slice(0, 80),
      siteName,
      faviconUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
      accent,
    };
  } catch {
    return null;
  }
}

/**
 * Returns room members (excluding the sender) whose lastReadAtMs covers the message timestamp.
 */
export function getRoomMessageReaders<T extends { uid: string; lastReadAtMs: number }>(
  members: T[],
  messageCreatedAtMs: number | undefined,
  senderUid?: string | null
): T[] {
  if (!messageCreatedAtMs || messageCreatedAtMs <= 0) return [];
  return members.filter(
    (m) =>
      m.uid !== senderUid &&
      typeof m.lastReadAtMs === 'number' &&
      m.lastReadAtMs >= messageCreatedAtMs
  );
}

/**
 * Extracts an active @mention token immediately before the cursor in a message composer.
 */
export function getMentionQueryAtCursor(
  text: string,
  cursorPos: number
): { query: string; start: number; end: number } | null {
  if (!text || cursorPos < 1) return null;
  const clamped = Math.min(cursorPos, text.length);
  const before = text.slice(0, clamped);
  const match = /(?:^|\s)@([a-zA-Z0-9_.-]{0,24})$/.exec(before);
  if (!match) return null;
  const query = match[1];
  const start = clamped - query.length - 1;
  if (start < 0 || text[start] !== '@') return null;
  return { query, start, end: clamped };
}

/**
 * Returns true if the message text explicitly mentions the given @handle (case-insensitive boundary match).
 */
export function doesTextMentionHandle(
  text: string | undefined,
  myHandle: string | undefined
): boolean {
  if (!text || !myHandle) return false;
  const clean = myHandle.trim().replace(/^@+/, '').toLowerCase();
  if (!clean) return false;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?:^|[^a-zA-Z0-9_.-])@${escaped}(?=$|[^a-zA-Z0-9_.-])`, 'i');
  return re.test(text);
}

export type CallQualityLevel = 'good' | 'fair' | 'poor';

/**
 * Classifies WebRTC call quality from round-trip time (ms) and packet loss percentage.
 */
export function classifyCallQuality(
  rttMs: number | null,
  packetLossPct: number | null
): CallQualityLevel {
  if (
    (packetLossPct !== null && packetLossPct >= 8) ||
    (rttMs !== null && rttMs >= 350)
  ) {
    return 'poor';
  }
  if (
    (packetLossPct !== null && packetLossPct >= 2.5) ||
    (rttMs !== null && rttMs >= 160)
  ) {
    return 'fair';
  }
  return 'good';
}

/**
 * Safely validates and normalizes a personal profile link to https/http, rejecting dangerous schemes.
 */
export function normalizeProfileUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.href.slice(0, 200);
  } catch {
    return null;
  }
}

/**
 * Normalizes interest tags (strips leading #, trims, deduplicates case-insensitively, caps at 8 tags x 24 chars).
 */
export function normalizeInterestTags(raw: string[] | string | undefined): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(/[,;\n]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const cleaned = item.trim().replace(/^#+/, '').replace(/\s+/g, ' ').slice(0, 24);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
    if (out.length >= 8) break;
  }
  return out;
}

/**
 * Computes an expiration timestamp for quick timed mute presets ('1h' | '8h' | 'morning').
 */
export function computeTimedMuteUntilMs(
  preset: '1h' | '8h' | 'morning',
  nowMs = Date.now()
): number {
  if (preset === '1h') return nowMs + 60 * 60 * 1000;
  if (preset === '8h') return nowMs + 8 * 60 * 60 * 1000;
  const next = new Date(nowMs);
  next.setMinutes(0, 0, 0);
  if (next.getHours() >= 8) {
    next.setDate(next.getDate() + 1);
  }
  next.setHours(8);
  return next.getTime();
}

export function isTimedMuteActive(untilMs: number | undefined, nowMs = Date.now()): boolean {
  return typeof untilMs === 'number' && Number.isFinite(untilMs) && untilMs > nowMs;
}

export function formatMuteUntilLabel(untilMs: number | undefined, nowMs = Date.now()): string {
  if (!isTimedMuteActive(untilMs, nowMs) || !untilMs) return '';
  const diffMin = Math.max(1, Math.round((untilMs - nowMs) / 60000));
  if (diffMin < 60) return `${diffMin} dk kaldı`;
  const d = new Date(untilMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}’e kadar sessizde`;
}

/**
 * Inserts/promotes a pinned message in a bounded room pinned list (newest first, deduplicated by id).
 */
export function mergePinnedMessages<T extends { id: string }>(
  current: T[] | undefined,
  next: T,
  maxItems = 10
): T[] {
  const rest = (current ?? []).filter((item) => item.id !== next.id);
  return [next, ...rest].slice(0, maxItems);
}

export function removePinnedMessage<T extends { id: string }>(
  current: T[] | undefined,
  msgId: string
): T[] {
  return (current ?? []).filter((item) => item.id !== msgId);
}

/**
 * Filters call history to missed and declined calls only.
 */
export function filterMissedCalls<T extends { status: string }>(calls: T[]): T[] {
  return calls.filter((c) => c.status === 'missed' || c.status === 'declined');
}





