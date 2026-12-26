import { useState } from 'react';
import { X } from 'lucide-react';

interface EmojiPickerPopoverProps {
  onSelect: (emoji: string) => void;
  onClose: () => void;
}

const CATEGORIES: { id: string; label: string; emojis: string[] }[] = [
  {
    id: 'freq',
    label: 'Sık',
    emojis: ['😂', '❤️', '🔥', '👍', '😍', '🙏', '👏', '😎', '🤩', '🥳', '💯', '✨', '🎉', '😢', '🤔', '😉'],
  },
  {
    id: 'faces',
    label: 'Yüzler',
    emojis: ['😀', '😃', '😄', '😁', '😅', '🤣', '😊', '😇', '🙂', '🙃', '😌', '😘', '😋', '😜', '🤪', '🤨', '🧐', '🤓', '😏', '😒', '😔', '😭', '😡', '🤯'],
  },
  {
    id: 'gestures',
    label: 'Jest',
    emojis: ['👋', '🤝', '✌️', '🤞', '🤟', '🤘', '👌', '🤌', '👈', '👉', '👆', '👇', '✋', '🙌', '🫶', '💪'],
  },
  {
    id: 'hearts',
    label: 'Kalp',
    emojis: ['❤️', '🩷', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '❣️', '💕', '💞', '💓', '💗', '💖'],
  },
  {
    id: 'objects',
    label: 'Diğer',
    emojis: ['⚡', '🌟', '🌙', '☀️', '🌈', '🎵', '🎧', '🎮', '☕', '🍕', '🚀', '💎', '🏆', '📸', '📌', '✅'],
  },
];

export function EmojiPickerPopover({ onSelect, onClose }: EmojiPickerPopoverProps) {
  const [tab, setTab] = useState('freq');
  const active = CATEGORIES.find((c) => c.id === tab) ?? CATEGORIES[0];

  return (
    <div
      role="dialog"
      aria-label="Emoji seçici"
      className="skynet-dropdown-in absolute bottom-full left-0 mb-2 z-40 w-[290px] sm:w-[320px] rounded-[22px] bg-surface-elevated border border-outline-variant shadow-2xl p-3 flex flex-col gap-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setTab(cat.id)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                tab === cat.id
                  ? 'bg-primary text-white'
                  : 'text-on-surface-variant hover:text-white hover:bg-surface-container'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Emoji panelini kapat"
          className="w-7 h-7 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white hover:bg-surface-container shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-8 gap-1 max-h-[176px] overflow-y-auto no-scrollbar">
        {active.emojis.map((emoji, idx) => (
          <button
            key={`${emoji}-${idx}`}
            type="button"
            onClick={() => onSelect(emoji)}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[20px] hover:bg-surface-container-high active:scale-90 transition-transform cursor-pointer"
          >
            {emoji}
          </button>
        ))}
      </div>
    </div>
  );
}
