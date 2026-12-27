import type { ChatMessage } from '../types';

function formatMessageExportBody(msg: ChatMessage): string {
  const parts: string[] = [];
  if (msg.type === 'image' || msg.type === 'layered-image') {
    const count = msg.mediaUrls && msg.mediaUrls.length > 0 ? msg.mediaUrls.length : 1;
    parts.push(count > 1 ? `[${count} Fotoğraf Albümü]` : '[Fotoğraf]');
  } else if (msg.type === 'voice') {
    parts.push(`[Sesli Mesaj ${msg.voiceDuration || ''}]`.trim());
  } else if (msg.type === 'document') {
    parts.push(`[Dosya: ${msg.docName || 'Belge'}${msg.docSize ? ` (${msg.docSize})` : ''}]`);
  } else if (msg.type === 'location') {
    parts.push(`[Konum: ${msg.locationTitle || 'Paylaşılan Konum'}${msg.locationSubtitle ? ` — ${msg.locationSubtitle}` : ''}]`);
  } else if (msg.type === 'poll') {
    const opts = (msg.pollOptions ?? []).map((o) => `${o.label} (${o.votes})`).join(', ');
    parts.push(`[Anket: ${msg.pollQuestion || ''}] ${opts}`.trim());
  }
  if (msg.text) {
    parts.push(msg.text);
  }
  return parts.join(' ').trim() || '[Mesaj]';
}

export function sanitizeExportFilename(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_\-]+/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || 'skynet_sohbet';
}

export function formatChatAsTxt(
  title: string,
  messages: ChatMessage[],
  myLabel = 'Sen'
): string {
  const exportedAt = new Date().toLocaleString('tr-TR');
  const lines: string[] = [
    `SkyNet Sohbet Yedeği: ${title}`,
    `Dışa Aktarma Tarihi: ${exportedAt}`,
    `Toplam Mesaj: ${messages.length}`,
    '----------------------------------------',
    '',
  ];
  for (const msg of messages) {
    const datePrefix =
      typeof msg.createdAtMs === 'number' && msg.createdAtMs > 0
        ? new Date(msg.createdAtMs).toLocaleDateString('tr-TR')
        : '';
    const stamp = [datePrefix, msg.time].filter(Boolean).join(' ');
    const author =
      msg.sender === 'system'
        ? 'Sistem'
        : msg.sender === 'me'
          ? myLabel
          : msg.authorName || title;
    const body = formatMessageExportBody(msg);
    const quotePrefix = msg.quote
      ? `[Yanıt → ${msg.quote.author}: "${msg.quote.text.slice(0, 80)}"] `
      : '';
    const editedSuffix = msg.edited ? ' (düzenlendi)' : '';
    lines.push(`[${stamp}] ${author}: ${quotePrefix}${body}${editedSuffix}`);
  }
  return lines.join('\n');
}

export function formatChatAsJson(
  title: string,
  messages: ChatMessage[],
  myLabel = 'Sen'
): string {
  const payload = {
    app: 'SkyNet',
    title,
    exportedAt: new Date().toISOString(),
    messageCount: messages.length,
    messages: messages.map((msg) => ({
      id: msg.id,
      type: msg.type,
      author:
        msg.sender === 'system'
          ? 'Sistem'
          : msg.sender === 'me'
            ? myLabel
            : msg.authorName || title,
      sender: msg.sender,
      text: msg.text ?? null,
      summary: formatMessageExportBody(msg),
      time: msg.time,
      createdAtMs: msg.createdAtMs ?? null,
      edited: Boolean(msg.edited),
      quote: msg.quote ?? null,
      reactions: msg.reactions ?? null,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface BulkExportEntry {
  kind: 'dm' | 'room';
  title: string;
  messages: ChatMessage[];
}

export function formatBulkBackupAsTxt(
  entries: BulkExportEntry[],
  myLabel = 'Sen'
): string {
  const exportedAt = new Date().toLocaleString('tr-TR');
  const totalMessages = entries.reduce((sum, e) => sum + e.messages.length, 0);
  const sections: string[] = [
    'SkyNet Tam Sohbet ve Oda Yedeği',
    `Dışa Aktarma Tarihi: ${exportedAt}`,
    `Toplam Kayıt: ${entries.length} (${totalMessages} mesaj)`,
    '========================================',
  ];
  for (const entry of entries) {
    const label = entry.kind === 'room' ? `Oda: ${entry.title}` : `Sohbet: ${entry.title}`;
    sections.push('', formatChatAsTxt(label, entry.messages, myLabel));
  }
  return sections.join('\n');
}

export function formatBulkBackupAsJson(
  entries: BulkExportEntry[],
  myLabel = 'Sen'
): string {
  const payload = {
    app: 'SkyNet',
    exportedAt: new Date().toISOString(),
    conversationCount: entries.length,
    totalMessageCount: entries.reduce((sum, e) => sum + e.messages.length, 0),
    conversations: entries.map((entry) => ({
      kind: entry.kind,
      title: entry.title,
      messageCount: entry.messages.length,
      messages: entry.messages.map((msg) => ({
        id: msg.id,
        type: msg.type,
        author:
          msg.sender === 'system'
            ? 'Sistem'
            : msg.sender === 'me'
              ? myLabel
              : msg.authorName || entry.title,
        sender: msg.sender,
        text: msg.text ?? null,
        summary: formatMessageExportBody(msg),
        time: msg.time,
        createdAtMs: msg.createdAtMs ?? null,
        edited: Boolean(msg.edited),
        quote: msg.quote ?? null,
        reactions: msg.reactions ?? null,
      })),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

