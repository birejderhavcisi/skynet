import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedItem } from '../../types';
import { RichMessageText } from '../RichMessageText';

interface SavedItemsModalProps {
  items: SavedItem[];
  onClose: () => void;
  onAddNote: (text: string) => void;
  onDeleteItem: (itemId: string) => void;
  onOpenSource?: (item: SavedItem) => void;
  initialTab?: 'all' | 'note' | 'star';
}

function formatSavedTime(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}.${month} ${hhmm}`;
}

export function SavedItemsModal({
  items,
  onClose,
  onAddNote,
  onDeleteItem,
  onOpenSource,
  initialTab = 'all',
}: SavedItemsModalProps) {
  const [tab, setTab] = useState<'all' | 'note' | 'star'>(initialTab);
  const [noteInput, setNoteInput] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filtered = items.filter((item) => tab === 'all' || item.kind === tab);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = noteInput.trim();
    if (!cleaned) return;
    onAddNote(cleaned);
    setNoteInput('');
  };

  const starCount = items.filter((i) => i.kind === 'star').length;
  const noteCount = items.filter((i) => i.kind === 'note').length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kendime Notlar ve Yıldızlı Mesajlar"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[440px] max-h-[85dvh] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-highlight-yellow/15 text-highlight-yellow flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[16px] font-semibold text-white truncate">
                Kendime Notlar & Yıldızlılar
              </h2>
              <p className="text-[11px] text-on-surface-variant truncate">
                {noteCount} not · {starCount} yıldızlı mesaj
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full bg-surface-container border border-outline-variant">
          {(
            [
              { id: 'all', label: 'Tümü' },
              { id: 'note', label: 'Notlarım' },
              { id: 'star', label: 'Yıldızlılar' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-1.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                tab === t.id ? 'bg-primary text-white' : 'text-on-surface-variant hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar flex flex-col gap-2.5 min-h-[160px] pr-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center gap-2">
              <Star className="w-7 h-7 text-on-surface-variant" />
              <p className="text-[13px] font-medium text-white">Henüz kayıt yok</p>
              <p className="text-[12px] text-on-surface-variant max-w-xs">
                Aşağıdan kendine hızlı not bırakabilir veya sohbetlerdeki mesajlara dokunup yıldızlayabilirsin.
              </p>
            </div>
          ) : (
            filtered.map((item) => (
              <div
                key={item.id}
                className="rounded-[18px] bg-surface-container border border-outline-variant p-3.5 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-on-surface-variant min-w-0">
                    {item.kind === 'star' ? (
                      <Star className="w-3.5 h-3.5 text-highlight-yellow fill-highlight-yellow shrink-0" />
                    ) : (
                      <Bookmark className="w-3.5 h-3.5 text-primary shrink-0" />
                    )}
                    <span className="truncate font-medium text-white/90">
                      {item.kind === 'star'
                        ? `${item.sourceLabel || 'Sohbet'}${item.authorName ? ` · ${item.authorName}` : ''}`
                        : 'Kendime Not'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[10px] text-on-surface-variant tabular-nums">
                      {formatSavedTime(item.createdAtMs)}
                    </span>
                    {item.kind === 'star' && item.sourceId && onOpenSource && (
                      <button
                        type="button"
                        onClick={() => {
                          onOpenSource(item);
                          onClose();
                        }}
                        aria-label="Sohbete git"
                        className="w-7 h-7 rounded-full hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      aria-label="Sil"
                      className="w-7 h-7 rounded-full hover:bg-primary/15 flex items-center justify-center text-on-surface-variant hover:text-primary cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[13px] text-white/95 leading-relaxed whitespace-pre-wrap break-words">
                  <RichMessageText text={item.text} />
                </p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1 border-t border-outline-variant/60">
          <input
            type="text"
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Kendine hızlı bir not yaz..."
            maxLength={1000}
            className="flex-1 min-w-0 rounded-full bg-surface-container border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
          />
          <button
            type="submit"
            disabled={!noteInput.trim()}
            aria-label="Not ekle"
            className="w-10 h-10 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
