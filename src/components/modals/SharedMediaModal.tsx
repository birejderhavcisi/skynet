import { useEffect, useState } from 'react';
import { Image as ImageIcon, Mic, X } from 'lucide-react';
import type { ChatMessage } from '../../types';
import { SafeImage } from '../SkyNetLogo';
import { VoiceMessagePlayer } from '../VoiceMessagePlayer';

interface SharedMediaModalProps {
  title: string;
  messages: ChatMessage[];
  onClose: () => void;
  onPreviewImage: (url: string, label: string) => void;
  onShowToast: (msg: string) => void;
}

export function SharedMediaModal({
  title,
  messages,
  onClose,
  onPreviewImage,
  onShowToast,
}: SharedMediaModalProps) {
  const [tab, setTab] = useState<'images' | 'voices'>('images');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const images = messages.filter(
    (m) => (m.type === 'image' || m.type === 'layered-image') && Boolean(m.mediaUrl)
  );
  const voices = messages.filter((m) => m.type === 'voice');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ortak Medya ve Sesler"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="skynet-sheet-up w-full max-w-[460px] max-h-[85dvh] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-4 shadow-2xl">
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-white truncate">Ortak Medya</h2>
            <p className="text-[12px] text-on-surface-variant truncate">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-[18px] h-[18px]" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-surface-container border border-outline-variant shrink-0">
          <button
            type="button"
            onClick={() => setTab('images')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
              tab === 'images' ? 'bg-primary text-white' : 'text-on-surface-variant hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>Görseller ({images.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('voices')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
              tab === 'voices' ? 'bg-primary text-white' : 'text-on-surface-variant hover:text-white'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>Sesler ({voices.length})</span>
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar pb-2">
          {tab === 'images' ? (
            images.length === 0 ? (
              <div className="py-12 text-center flex flex-col items-center gap-2 text-on-surface-variant">
                <ImageIcon className="w-8 h-8 opacity-60" />
                <p className="text-[13px]">Henüz paylaşılan görsel yok.</p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {images.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onPreviewImage(m.mediaUrl!, m.mediaLabel || 'Paylaşılan fotoğraf')}
                    className="relative aspect-square rounded-[14px] overflow-hidden bg-surface-container border border-outline-variant hover:border-primary transition-colors cursor-pointer group"
                  >
                    <SafeImage
                      src={m.mediaUrl!}
                      alt={m.mediaLabel || 'Fotoğraf'}
                      fallbackLabel="F"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded-full bg-black/65 text-[10px] text-white tabular-nums">
                      {m.time}
                    </span>
                  </button>
                ))}
              </div>
            )
          ) : voices.length === 0 ? (
            <div className="py-12 text-center flex flex-col items-center gap-2 text-on-surface-variant">
              <Mic className="w-8 h-8 opacity-60" />
              <p className="text-[13px]">Henüz paylaşılan sesli mesaj yok.</p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {voices.map((m) => {
                const isMe = m.sender === 'me';
                return (
                  <div
                    key={m.id}
                    className="p-3 rounded-[18px] bg-surface-container border border-outline-variant flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between text-[11px] text-on-surface-variant">
                      <span className="font-medium text-white">
                        {isMe ? 'Sen' : m.authorName || 'Üye'}
                      </span>
                      <span className="tabular-nums">{m.time}</span>
                    </div>
                    <VoiceMessagePlayer
                      audioData={m.audioData}
                      duration={m.voiceDuration}
                      isMe={false}
                      onError={onShowToast}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
