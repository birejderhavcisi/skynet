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
 * Checks whether a story timestamp is still within the 24-hour live window.
 */
export function isStoryActive(createdAtMs: number, nowMs = Date.now()): boolean {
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



