import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { Room, RoomIconKey } from '../../types';
import { RoomIcon } from '../SkyNetLogo';

interface CreateRoomModalProps {
  onClose: () => void;
  onCreate: (room: Room) => void;
}

const ICON_OPTIONS: RoomIconKey[] = [
  'forum',
  'music_note',
  'sports_esports',
  'palette',
  'code',
  'local_cafe',
];

export function CreateRoomModal({ onClose, onCreate }: CreateRoomModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState<RoomIconKey>('forum');
  const [privacy, setPrivacy] = useState<'public' | 'private'>('public');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const rawTag = name.trim().replace(/^#+/, '');
    if (!rawTag) return;
    const asciiSlug = rawTag
      .toLowerCase()
      .replace(/ç/g, 'c')
      .replace(/ğ/g, 'g')
      .replace(/ı/g, 'i')
      .replace(/ö/g, 'o')
      .replace(/ş/g, 's')
      .replace(/ü/g, 'u')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'oda';
    const room: Room = {
      id: `${asciiSlug}-${Date.now()}`,
      tag: `#${rawTag.toLowerCase().replace(/\s+/g, '-')}`,
      description:
        description.trim() ||
        (privacy === 'private'
          ? 'Özel davetli sohbet odası'
          : 'Yeni kurulan sohbet odası'),
      activeCount: 1,
      icon,
      joined: true,
      isNew: true,
      lastActivity: 'Az önce kuruldu',
      category: 'popular',
      privacy,
    };
    onCreate(room);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Yeni Oda Kur"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[400px] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[16px] font-semibold text-white">Yeni Oda Kur</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white active:scale-95 transition-all cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-room-name"
              className="text-[12px] text-on-surface-variant px-1"
            >
              Oda Adı
            </label>
            <input
              id="new-room-name"
              type="text"
              required
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="#gece-kuslari"
              className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="new-room-desc"
              className="text-[12px] text-on-surface-variant px-1"
            >
              Konu / Açıklama
            </label>
            <input
              id="new-room-desc"
              type="text"
              maxLength={60}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Bu odada neler konuşulacak?"
              className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[12px] text-on-surface-variant px-1">
              Oda İkonu
            </span>
            <div className="flex items-center gap-2 flex-wrap">
              {ICON_OPTIONS.map((key) => {
                const active = icon === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setIcon(key)}
                    aria-label={`İkon ${key}`}
                    className={`w-10 h-10 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      active
                        ? 'bg-surface-container-high border-2 border-primary text-white'
                        : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white'
                    }`}
                  >
                    <RoomIcon icon={key} className="w-[18px] h-[18px]" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPrivacy('public')}
              className={`py-2.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                privacy === 'public'
                  ? 'bg-surface-container-high border border-primary text-white'
                  : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white'
              }`}
            >
              Herkese Açık
            </button>
            <button
              type="button"
              onClick={() => setPrivacy('private')}
              className={`py-2.5 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                privacy === 'private'
                  ? 'bg-surface-container-high border border-primary text-white'
                  : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white'
              }`}
            >
              Davet Kodu ile
            </button>
          </div>

          <button
            type="submit"
            className="w-full rounded-full bg-primary hover:bg-primary-hover text-white font-semibold text-[14px] py-3 active:scale-[0.98] transition-all cursor-pointer"
          >
            Odayı Kur
          </button>
        </form>
      </div>
    </div>
  );
}
