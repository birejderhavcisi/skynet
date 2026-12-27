import { useState } from 'react';
import { Send, Trash2, X } from 'lucide-react';

interface ImageCaptionModalProps {
  images: string[];
  onRemoveImage: (index: number) => void;
  onCancel: () => void;
  onSend: (caption: string) => void;
}

export function ImageCaptionModal({
  images,
  onRemoveImage,
  onCancel,
  onSend,
}: ImageCaptionModalProps) {
  const [caption, setCaption] = useState('');

  if (images.length === 0) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSend(caption.trim());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Fotoğraf Gönder"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="skynet-modal-in w-full max-w-[440px] rounded-[28px] bg-surface-elevated border border-outline-variant shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-5 py-4 border-b border-outline-variant flex items-center justify-between">
          <h3 className="text-[15px] font-semibold text-white">
            {images.length > 1 ? `${images.length} Fotoğraf Gönder` : 'Fotoğraf Gönder'}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Kapat"
            className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3">
          {images.length === 1 ? (
            <div className="relative rounded-[20px] overflow-hidden border border-outline-variant bg-black/40 max-h-[300px] flex items-center justify-center">
              <img
                src={images[0]}
                alt="Seçilen fotoğraf"
                className="w-full max-h-[300px] object-contain"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {images.map((src, idx) => (
                <div
                  key={idx}
                  className="relative aspect-square rounded-[16px] overflow-hidden border border-outline-variant bg-black/40"
                >
                  <img
                    src={src}
                    alt={`Fotoğraf ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveImage(idx)}
                    aria-label={`Fotoğraf ${idx + 1} kaldır`}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 text-white hover:bg-primary flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              autoFocus
              maxLength={300}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Açıklama ekle (isteğe bağlı)..."
              className="flex-1 rounded-full bg-surface-container border border-outline-variant px-4 py-2.5 text-[14px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              aria-label="Gönder"
              className="w-11 h-11 rounded-full bg-primary hover:bg-primary-hover text-white flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
