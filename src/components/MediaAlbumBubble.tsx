import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { SafeImage } from './SkyNetLogo';

interface MediaAlbumBubbleProps {
  urls: string[];
  label?: string;
}

export function MediaAlbumBubble({ urls, label }: MediaAlbumBubbleProps) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const items = urls.filter(Boolean).slice(0, 4);

  useEffect(() => {
    if (viewerIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewerIndex(null);
      else if (e.key === 'ArrowRight') setViewerIndex((i) => (i === null ? null : (i + 1) % items.length));
      else if (e.key === 'ArrowLeft')
        setViewerIndex((i) => (i === null ? null : (i - 1 + items.length) % items.length));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewerIndex, items.length]);

  if (items.length === 0) return null;

  return (
    <>
      <div
        className={`w-60 sm:w-72 rounded-[20px] overflow-hidden border border-outline-variant bg-surface-container grid gap-1 p-1 ${
          items.length === 2 ? 'grid-cols-2' : 'grid-cols-2'
        }`}
      >
        {items.map((url, idx) => (
          <button
            key={`${url.slice(0, 24)}-${idx}`}
            type="button"
            onClick={() => setViewerIndex(idx)}
            className={`relative overflow-hidden rounded-[14px] bg-background hover:opacity-95 transition-opacity cursor-pointer ${
              items.length === 3 && idx === 0 ? 'col-span-2 h-36' : 'h-28 sm:h-32'
            }`}
          >
            <SafeImage
              src={url}
              alt={`${label || 'Albüm'} ${idx + 1}`}
              fallbackLabel={`${idx + 1}`}
              className="w-full h-full object-cover"
            />
            {idx === items.length - 1 && (
              <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-[10px] font-semibold text-white">
                {items.length} foto
              </span>
            )}
          </button>
        ))}
      </div>

      {viewerIndex !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Fotoğraf albümü"
          onClick={(e) => {
            if (e.target === e.currentTarget) setViewerIndex(null);
          }}
          className="fixed inset-0 z-[70] bg-black/92 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setViewerIndex(null)}
            aria-label="Kapat"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-surface-container border border-outline-variant text-white flex items-center justify-center hover:border-primary cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <span className="absolute top-5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-surface-container/90 border border-outline-variant text-[12px] text-white tabular-nums">
            {viewerIndex + 1} / {items.length}
          </span>
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => setViewerIndex((viewerIndex - 1 + items.length) % items.length)}
              aria-label="Önceki fotoğraf"
              className="absolute left-3 sm:left-6 w-10 h-10 rounded-full bg-surface-container border border-outline-variant text-white flex items-center justify-center hover:border-primary cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <img
            src={items[viewerIndex]}
            alt={`${label || 'Fotoğraf'} ${viewerIndex + 1}`}
            className="max-h-[82dvh] max-w-[90vw] rounded-[20px] object-contain border border-outline-variant shadow-2xl"
          />
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => setViewerIndex((viewerIndex + 1) % items.length)}
              aria-label="Sonraki fotoğraf"
              className="absolute right-3 sm:right-6 w-10 h-10 rounded-full bg-surface-container border border-outline-variant text-white flex items-center justify-center hover:border-primary cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
    </>
  );
}
