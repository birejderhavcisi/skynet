import { useState } from 'react';
import {
  Code2,
  Coffee,
  Gamepad2,
  Hash,
  MessageSquareText,
  Music,
  Palette,
  User,
} from 'lucide-react';
import type { RoomIconKey } from '../types';

const SKYNET_LOGO_URL = '/assets/aistudio/screen_8dfed4af.png';

export function SkyNetLogo({ className = 'w-8 h-8' }: { className?: string }) {
  const [imgFailed, setImgFailed] = useState(false);

  if (!imgFailed) {
    return (
      <img
        src={SKYNET_LOGO_URL}
        alt="SkyNet logo"
        onError={() => setImgFailed(true)}
        className={`object-contain ${className}`}
      />
    );
  }

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="20" cy="20" r="16" stroke="currentColor" strokeWidth="1.5" strokeOpacity="0.22" />
      <path
        d="M11 24.5C11 18.5 15.8 14 21.5 14C25.2 14 28.4 15.8 30 18.6"
        stroke="#FFFFFF"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M29 15.5C29 21.5 24.2 26 18.5 26C14.8 26 11.6 24.2 10 21.4"
        stroke="#FF0066"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="2.75" fill="#FFFFFF" />
    </svg>
  );
}

interface SafeImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
}: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = Boolean(src && failedSrc === src);

  if (failed || !src) {
    return (
      <div
        className={`flex items-center justify-center bg-gradient-to-br from-[#1B1E26] via-[#12141A] to-[#2B0A18] text-on-surface-variant select-none ${className}`}
        role="img"
        aria-label={alt}
      >
        {fallbackLabel ? (
          <span className="font-semibold text-sm text-white/90">
            {fallbackLabel.slice(0, 1).toUpperCase()}
          </span>
        ) : (
          <User className="w-1/2 h-1/2 opacity-70" />
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}

export function RoomIcon({
  icon,
  className = 'w-5 h-5',
}: {
  icon: RoomIconKey;
  className?: string;
}) {
  switch (icon) {
    case 'hash':
      return <Hash className={className} />;
    case 'music_note':
      return <Music className={className} />;
    case 'sports_esports':
      return <Gamepad2 className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'local_cafe':
      return <Coffee className={className} />;
    case 'forum':
    default:
      return <MessageSquareText className={className} />;
  }
}
