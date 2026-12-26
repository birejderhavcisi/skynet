import React from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { SafeImage } from './SkyNetLogo';

interface IncomingCallModalProps {
  callerName: string;
  callerAvatar?: string;
  mode: 'audio' | 'video';
  onAccept: () => void;
  onDecline: () => void;
}

export const IncomingCallModal: React.FC<IncomingCallModalProps> = ({
  callerName,
  callerAvatar,
  mode,
  onAccept,
  onDecline,
}) => {
  const initial = (callerName || 'K').trim().charAt(0).toUpperCase();

  return (
    <div
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-md p-4 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={`${callerName} arıyor`}
    >
      <div className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#12121a]/95 p-6 shadow-2xl shadow-purple-950/40 text-center skynet-modal-in">
        <div className="relative mx-auto mb-4 h-24 w-24">
          <span className="absolute inset-0 rounded-full bg-purple-500/30 animate-ping" />
          <div className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border-2 border-purple-400/70 bg-gradient-to-br from-purple-600/40 to-fuchsia-600/30 text-3xl font-bold text-white">
            {callerAvatar ? (
              <SafeImage
                src={callerAvatar}
                alt={callerName}
                className="h-full w-full object-cover"
              />
            ) : (
              initial
            )}
          </div>
        </div>

        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-purple-300/90">
          {mode === 'video' ? 'Gelen Görüntülü Arama' : 'Gelen Sesli Arama'}
        </p>
        <h2 className="mt-1.5 text-xl font-bold text-white truncate">
          {callerName}
        </h2>
        <p className="mt-1 text-xs text-white/50">
          SkyNet üzerinden şifreli bağlantı kuruluyor
        </p>

        <div className="mt-6 flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={onDecline}
            className="flex flex-col items-center gap-2 group focus:outline-none"
            aria-label="Aramayı reddet"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/90 text-white shadow-lg shadow-rose-900/50 transition-transform group-hover:scale-105 group-active:scale-95">
              <PhoneOff className="h-6 w-6" />
            </span>
            <span className="text-xs font-medium text-white/75">Reddet</span>
          </button>

          <button
            type="button"
            onClick={onAccept}
            className="flex flex-col items-center gap-2 group focus:outline-none"
            aria-label="Aramayı kabul et"
          >
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/90 text-white shadow-lg shadow-emerald-900/50 transition-transform group-hover:scale-105 group-active:scale-95">
              {mode === 'video' ? (
                <Video className="h-6 w-6" />
              ) : (
                <Phone className="h-6 w-6" />
              )}
            </span>
            <span className="text-xs font-medium text-white/75">Kabul Et</span>
          </button>
        </div>
      </div>
    </div>
  );
};
