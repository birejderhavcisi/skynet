import { useState } from 'react';
import {
  BookOpen,
  Code2,
  ExternalLink,
  Globe,
  MapPin,
  Music,
  Play,
  Share2,
} from 'lucide-react';
import { extractFirstLinkPreview, type LinkPreviewMeta } from '../utils/chatLogic';

interface LinkPreviewCardProps {
  text?: string;
  isMe?: boolean;
}

const ACCENT_STYLES: Record<
  LinkPreviewMeta['accent'],
  { bar: string; badgeBg: string; iconColor: string }
> = {
  youtube: {
    bar: 'border-l-red-500',
    badgeBg: 'bg-red-500/20',
    iconColor: 'text-red-400',
  },
  github: {
    bar: 'border-l-slate-300',
    badgeBg: 'bg-white/15',
    iconColor: 'text-white',
  },
  social: {
    bar: 'border-l-pink-400',
    badgeBg: 'bg-pink-500/20',
    iconColor: 'text-pink-300',
  },
  music: {
    bar: 'border-l-emerald-400',
    badgeBg: 'bg-emerald-500/20',
    iconColor: 'text-emerald-300',
  },
  map: {
    bar: 'border-l-sky-400',
    badgeBg: 'bg-sky-500/20',
    iconColor: 'text-sky-300',
  },
  wiki: {
    bar: 'border-l-amber-300',
    badgeBg: 'bg-amber-400/20',
    iconColor: 'text-amber-300',
  },
  web: {
    bar: 'border-l-primary',
    badgeBg: 'bg-primary/20',
    iconColor: 'text-primary',
  },
};

function AccentIcon({ accent, className }: { accent: LinkPreviewMeta['accent']; className: string }) {
  switch (accent) {
    case 'youtube':
      return <Play className={className} />;
    case 'github':
      return <Code2 className={className} />;
    case 'social':
      return <Share2 className={className} />;
    case 'music':
      return <Music className={className} />;
    case 'map':
      return <MapPin className={className} />;
    case 'wiki':
      return <BookOpen className={className} />;
    default:
      return <Globe className={className} />;
  }
}

export function LinkPreviewCard({ text, isMe = false }: LinkPreviewCardProps) {
  const [faviconBroken, setFaviconBroken] = useState(false);
  const preview = extractFirstLinkPreview(text);
  if (!preview) return null;
  const style = ACCENT_STYLES[preview.accent];

  return (
    <a
      href={preview.href}
      target="_blank"
      rel="noopener noreferrer"
      data-no-swipe="true"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className={`mt-2 flex items-center gap-2.5 p-2.5 rounded-[12px] border border-l-[3px] transition-opacity hover:opacity-90 active:scale-[0.99] max-w-[260px] ${
        style.bar
      } ${
        isMe
          ? 'bg-black/25 border-white/15 text-white'
          : 'bg-background/70 border-outline-variant text-white'
      }`}
    >
      <span
        className={`w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0 overflow-hidden ${style.badgeBg}`}
      >
        {!faviconBroken && preview.accent === 'web' ? (
          <img
            src={preview.faviconUrl}
            alt=""
            className="w-5 h-5 object-contain"
            onError={() => setFaviconBroken(true)}
          />
        ) : (
          <AccentIcon accent={preview.accent} className={`w-4 h-4 ${style.iconColor}`} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] uppercase tracking-wide opacity-70 truncate">
          {preview.siteName}
        </p>
        <p className="text-[12px] font-semibold leading-tight truncate">
          {preview.title}
        </p>
        <p className="text-[11px] opacity-75 truncate">{preview.subtitle}</p>
      </div>
      <ExternalLink className="w-3.5 h-3.5 opacity-65 shrink-0" />
    </a>
  );
}
