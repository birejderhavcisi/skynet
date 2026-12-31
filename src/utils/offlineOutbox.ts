import type { ChatMessage } from '../types';

export interface OutboxItem {
  id: string;
  scope: 'dm' | 'room';
  targetId: string;
  msg: ChatMessage;
  createdAtMs: number;
}

const OUTBOX_KEY = 'skynet_offline_outbox_v1';
const MAX_OUTBOX_ITEMS = 60;

export function loadOutbox(): OutboxItem[] {
  try {
    const raw = window.localStorage.getItem(OUTBOX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OutboxItem =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as OutboxItem).id === 'string' &&
            ((item as OutboxItem).scope === 'dm' || (item as OutboxItem).scope === 'room') &&
            typeof (item as OutboxItem).targetId === 'string' &&
            (item as OutboxItem).msg &&
            typeof (item as OutboxItem).createdAtMs === 'number'
        )
    );
  } catch {
    return [];
  }
}

function saveOutbox(items: OutboxItem[]): void {
  try {
    window.localStorage.setItem(OUTBOX_KEY, JSON.stringify(items.slice(-MAX_OUTBOX_ITEMS)));
  } catch {
    // ignore storage quota errors
  }
}

export function enqueueOutboxItem(item: OutboxItem): OutboxItem[] {
  const current = loadOutbox().filter((existing) => existing.id !== item.id);
  const next = [...current, item].slice(-MAX_OUTBOX_ITEMS);
  saveOutbox(next);
  return next;
}

export function removeOutboxItem(id: string): OutboxItem[] {
  const next = loadOutbox().filter((item) => item.id !== id);
  saveOutbox(next);
  return next;
}

export function clearOutbox(): void {
  try {
    window.localStorage.removeItem(OUTBOX_KEY);
  } catch {
    // ignore storage errors
  }
}

export function isLikelyOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (!err || typeof err !== 'object') return false;
  const rec = err as { code?: unknown; message?: unknown };
  const code = typeof rec.code === 'string' ? rec.code.toLowerCase() : '';
  const msg = typeof rec.message === 'string' ? rec.message.toLowerCase() : '';
  return (
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'network-request-failed' ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch')
  );
}
