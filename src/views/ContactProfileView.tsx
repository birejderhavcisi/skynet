import { useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  BellOff,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Hash,
  Heart,
  Link2,
  MessageCircle,
  Phone,
  Play,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import type { ContactProfile, Room, RouteName, SharedMediaItem, StoryItem } from '../types';
import { RoomIcon, SafeImage } from '../components/SkyNetLogo';
import { downloadDocument } from '../utils/files';
import { normalizeProfileUrl } from '../utils/chatLogic';

interface ContactProfileViewProps {
  contact: ContactProfile;
  commonRooms: Room[];
  stories?: StoryItem[];
  highlights?: StoryItem[];
  hasUnseenStory?: boolean;
  onOpenStory?: (itemIndex?: number) => void;
  onOpenHighlight?: (item: StoryItem) => void;
  sharedMedia?: SharedMediaItem[];
  sharedDocs?: { id: string; name: string; meta: string; data?: string }[];
  isBlocked: boolean;
  muted?: boolean;
  onToggleMute?: () => void;
  onToggleMediaLike?: (msgId: string) => void;
  onBack: () => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
  onStartCall: (mode: 'audio' | 'video', contactSlug: string) => void;
  onToggleBlock: (handle: string) => void;
  onShowToast: (msg: string) => void;
}

export function ContactProfileView({
  contact,
  commonRooms,
  stories = [],
  highlights = [],
  hasUnseenStory = false,
  onOpenStory,
  onOpenHighlight,
  sharedMedia,
  sharedDocs,
  isBlocked,
  muted = false,
  onToggleMute,
  onToggleMediaLike,
  onBack,
  onNavigate,
  onStartCall,
  onToggleBlock,
  onShowToast,
}: ContactProfileViewProps) {
  const [tab, setTab] = useState<'media' | 'docs' | 'rooms'>('media');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);

  const media = sharedMedia ?? [];
  const docs = sharedDocs ?? [];

  const activeItem = lightboxIdx !== null ? media[lightboxIdx] : null;

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight')
        setLightboxIdx((i) => (i === null ? null : (i + 1) % media.length));
      if (e.key === 'ArrowLeft')
        setLightboxIdx((i) =>
          i === null ? null : (i - 1 + media.length) % media.length
        );
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, media.length]);

  const toggleLike = (id: string) => {
    if (onToggleMediaLike) {
      onToggleMediaLike(id);
    }
  };

  const cleanHandle = contact.handle.split('·')[0].trim();

  return (
    <div className="skynet-page-in flex-1 flex flex-col min-h-screen bg-background text-white">
      {/* Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between px-4 sm:px-6 h-16 bg-background/85 backdrop-blur-md border-b border-outline-variant">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Geri"
            className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-surface-container active:scale-95 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[16px] font-semibold text-white">Kişi Bilgisi</h1>
        </div>

        <button
          type="button"
          onClick={() => {
            if (onToggleMute) {
              onToggleMute();
            }
          }}
          aria-label={muted ? 'Bildirimleri aç' : 'Sessize al'}
          className="w-10 h-10 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-white hover:border-primary transition-colors cursor-pointer"
        >
          {muted ? (
            <BellOff className="w-[18px] h-[18px] text-primary" />
          ) : (
            <Bell className="w-[18px] h-[18px]" />
          )}
        </button>
      </header>

      <div className="flex-1 w-full max-w-3xl mx-auto px-5 sm:px-8 py-8 flex flex-col gap-7 pb-14">
        {/* Hero */}
        <section className="flex flex-col items-center text-center gap-4">
          {stories.length > 0 && onOpenStory ? (
            <button
              type="button"
              onClick={() => onOpenStory(0)}
              aria-label={`${contact.name} hikayesini görüntüle`}
              className={`group relative p-1 rounded-full bg-gradient-to-tr active:scale-95 transition-transform cursor-pointer ${
                hasUnseenStory
                  ? 'from-primary via-highlight-yellow to-primary'
                  : 'from-outline to-outline-variant'
              }`}
            >
              <div className="p-1 rounded-full bg-background">
                <SafeImage
                  src={contact.avatar}
                  alt={contact.name}
                  fallbackLabel={contact.name}
                  className="w-28 h-28 rounded-full object-cover"
                />
              </div>
              {contact.online && (
                <span className="absolute bottom-2 right-2 w-4 h-4 rounded-full bg-status-connected border-[3px] border-background" />
              )}
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary text-white text-[10px] font-semibold shadow-lg whitespace-nowrap">
                <Play className="w-2.5 h-2.5 fill-current" />
                <span>Hikaye ({stories.length})</span>
              </span>
            </button>
          ) : (
            <div className="relative p-1 rounded-full border border-outline-variant">
              <div className="p-1 rounded-full bg-background">
                <SafeImage
                  src={contact.avatar}
                  alt={contact.name}
                  fallbackLabel={contact.name}
                  className="w-28 h-28 rounded-full object-cover"
                />
              </div>
              {contact.online && (
                <span className="absolute bottom-2 right-2 w-4 h-4 rounded-full bg-status-connected border-[3px] border-background" />
              )}
            </div>
          )}

          <div className="flex flex-col items-center gap-1">
            <h2 className="text-[22px] font-semibold text-white">
              {contact.name}
            </h2>
            <p className="text-[13px] text-on-surface-variant">{contact.handle}</p>
            {contact.statusNote && (
              <p className="mt-1 px-3 py-1 rounded-full bg-surface-container border border-outline-variant text-[12px] text-highlight-yellow max-w-sm">
                “{contact.statusNote}”
              </p>
            )}
            <p className="text-[14px] text-white/85 max-w-md mt-1">
              {contact.bio}
            </p>
            {(() => {
              const safeUrl = normalizeProfileUrl(contact.profileLink);
              const tags = contact.interests ?? [];
              if (!safeUrl && tags.length === 0) return null;
              return (
                <div className="flex flex-col items-center gap-2 mt-2 max-w-md">
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-[12px] font-medium text-primary transition-colors max-w-full"
                    >
                      <Link2 className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{safeUrl.replace(/^https?:\/\/(www\.)?/i, '')}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                    </a>
                  )}
                  {tags.length > 0 && (
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2.5 py-1 rounded-full bg-surface-container border border-outline-variant text-[11px] font-medium text-white/85"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>

          {/* 3 Quick Actions */}
          <div className="grid grid-cols-3 gap-3 w-full max-w-sm mt-1">
            <button
              type="button"
              onClick={() => onStartCall('audio', contact.slug)}
              className="flex flex-col items-center gap-2 py-3.5 rounded-[20px] bg-surface-container border border-outline-variant hover:border-primary active:scale-95 transition-all cursor-pointer"
            >
              <Phone className="w-5 h-5 text-white" />
              <span className="text-[12px] font-medium text-white whitespace-nowrap">
                Sesli Ara
              </span>
            </button>
            <button
              type="button"
              onClick={() => onStartCall('video', contact.slug)}
              className="flex flex-col items-center gap-2 py-3.5 rounded-[20px] bg-surface-container border border-outline-variant hover:border-primary active:scale-95 transition-all cursor-pointer"
            >
              <Video className="w-5 h-5 text-primary" />
              <span className="text-[12px] font-medium text-white whitespace-nowrap">
                Görüntülü
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('chat-thread', contact.slug)}
              className="flex flex-col items-center gap-2 py-3.5 rounded-[20px] bg-primary hover:bg-primary-hover text-white active:scale-95 transition-all cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" />
              <span className="text-[12px] font-medium whitespace-nowrap">
                Mesaj At
              </span>
            </button>
          </div>
        </section>

        {/* Contact Stories Strip */}
        {stories.length > 0 && onOpenStory && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-[14px] font-semibold text-white">
                Hikayeler ({stories.length})
              </h3>
              <button
                type="button"
                onClick={() => onOpenStory(0)}
                className="text-[12px] font-medium text-primary hover:underline cursor-pointer"
              >
                Tümünü izle
              </button>
            </div>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {stories.map((story, idx) => (
                <button
                  key={story.id}
                  type="button"
                  onClick={() => onOpenStory(idx)}
                  className="group relative w-[108px] aspect-[9/14] shrink-0 rounded-[18px] overflow-hidden border border-outline-variant hover:border-primary transition-colors bg-surface-container text-left cursor-pointer"
                >
                  <SafeImage
                    src={story.media}
                    alt={story.caption || `${contact.name} hikayesi`}
                    fallbackLabel={contact.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/90 via-black/40 to-transparent"
                  />
                  <span className="absolute top-2 left-2 w-6 h-6 rounded-full bg-black/55 backdrop-blur-sm text-white flex items-center justify-center">
                    <Play className="w-3 h-3 fill-current ml-0.5" />
                  </span>
                  <div className="absolute inset-x-2 bottom-2 flex flex-col gap-0.5">
                    {story.caption && (
                      <p className="text-[11px] font-medium text-white line-clamp-2 leading-[14px]">
                        {story.caption}
                      </p>
                    )}
                    <span className="text-[10px] text-white/75 tabular-nums">
                      {story.time}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Contact Highlights Strip */}
        {highlights.length > 0 && onOpenHighlight && (
          <section className="flex flex-col gap-3">
            <h3 className="text-[14px] font-semibold text-white px-1 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-highlight-yellow" />
              <span>Öne Çıkanlar ({highlights.length})</span>
            </h3>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {highlights.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenHighlight(item)}
                  className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] cursor-pointer group"
                >
                  <span className="p-0.5 rounded-full bg-gradient-to-tr from-highlight-yellow to-primary">
                    <span className="block p-0.5 rounded-full bg-background">
                      <SafeImage
                        src={item.media}
                        alt={item.highlightTitle || item.caption || 'Öne çıkan hikaye'}
                        fallbackLabel={contact.name}
                        className="w-14 h-14 rounded-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </span>
                  </span>
                  <span className="text-[11px] text-white/85 truncate max-w-full">
                    {item.highlightTitle || item.caption || 'Öne Çıkan'}
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Tabs */}
        <section className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-2 p-1 rounded-full bg-surface-container border border-outline-variant">
            {(
              [
                { id: 'media', label: `Medya (${media.length})` },
                { id: 'docs', label: `Belgeler (${docs.length})` },
                { id: 'rooms', label: `Odalar (${commonRooms.length})` },
              ] as const
            ).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`py-2 rounded-full text-[12px] sm:text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-surface-container-high text-white'
                      : 'text-on-surface-variant hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          {tab === 'media' && (
            media.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-on-surface-variant rounded-[20px] bg-surface-container border border-outline-variant">
                Bu sohbette henüz paylaşılan medya yok.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {media.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLightboxIdx(idx)}
                    className="group relative aspect-square rounded-[20px] overflow-hidden border border-outline-variant bg-surface-container cursor-pointer"
                  >
                    <SafeImage
                      src={item.src}
                      alt={item.alt}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    {item.liked && (
                      <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center text-primary">
                        <Heart className="w-3.5 h-3.5 fill-current" />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )
          )}

          {tab === 'docs' && (
            docs.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-on-surface-variant rounded-[20px] bg-surface-container border border-outline-variant">
                Bu sohbette henüz paylaşılan belge yok.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {docs.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center gap-3.5 p-4 rounded-[20px] bg-surface-container border border-outline-variant"
                  >
                    <span className="w-11 h-11 rounded-[14px] bg-surface-container-high text-primary flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-medium text-white truncate">
                        {doc.name}
                      </p>
                      <p className="text-[12px] text-on-surface-variant">
                        {doc.meta}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadDocument(doc.name, doc.data, onShowToast)}
                      aria-label="İndir"
                      className="w-9 h-9 rounded-full bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )
          )}

          {tab === 'rooms' && (
            commonRooms.length === 0 ? (
              <div className="py-10 text-center text-[13px] text-on-surface-variant rounded-[20px] bg-surface-container border border-outline-variant">
                Henüz ortak oda yok.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                {commonRooms.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() =>
                      onNavigate(room.joined ? 'room-thread' : 'join-room', room.id)
                    }
                    className="flex items-center gap-3.5 p-4 rounded-[20px] bg-surface-container border border-outline-variant hover:border-primary transition-colors text-left cursor-pointer"
                  >
                    <span className="w-11 h-11 rounded-full bg-surface-container-high text-highlight-yellow flex items-center justify-center shrink-0">
                      {room.icon ? (
                        <RoomIcon icon={room.icon} className="w-5 h-5" />
                      ) : (
                        <Hash className="w-5 h-5" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-semibold text-white truncate">
                        {room.tag}
                      </p>
                      <p className="text-[12px] text-on-surface-variant truncate">
                        {room.description}
                      </p>
                    </div>
                    <span className="text-[12px] text-on-surface-variant tabular-nums shrink-0">
                      {room.activeCount} aktif
                    </span>
                  </button>
                ))}
              </div>
            )
          )}
        </section>

        {/* Block Toggle */}
        <section className="pt-2">
          <button
            type="button"
            onClick={() => {
              if (isBlocked) onToggleBlock(cleanHandle);
              else setBlockConfirmOpen(true);
            }}
            className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-full border text-[14px] font-semibold transition-colors cursor-pointer ${
              isBlocked
                ? 'bg-surface-container-high border-status-connected text-status-connected'
                : 'bg-surface-container border-outline-variant text-primary hover:border-primary'
            }`}
          >
            <Ban className="w-4 h-4" />
            <span>
              {isBlocked ? 'Engeli Kaldır' : `${contact.name} Kişisini Engelle`}
            </span>
          </button>
        </section>
      </div>

      {/* Block Confirm Modal */}
      {blockConfirmOpen && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Kişiyi engelle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBlockConfirmOpen(false);
          }}
          className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="skynet-modal-in w-full max-w-[340px] rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-4 text-center">
            <h2 className="text-[17px] font-semibold text-white">
              {contact.name} engellensin mi?
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              Engellediğin kişiyle mesajlaşamaz ve arama alamazsın. İstediğin zaman engeli kaldırabilirsin.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setBlockConfirmOpen(false)}
                className="py-2.5 rounded-full bg-surface-container border border-outline-variant text-white text-[13px] font-medium cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  setBlockConfirmOpen(false);
                  onToggleBlock(cleanHandle);
                }}
                className="py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
              >
                Engelle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Media Lightbox */}
      {activeItem && lightboxIdx !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Medya Önizleme"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxIdx(null);
          }}
          className="skynet-backdrop-in fixed inset-0 z-50 bg-black/95 flex flex-col justify-between p-4 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[14px] font-semibold text-white">
                {activeItem.alt}
              </p>
              <p className="text-[12px] text-on-surface-variant">
                {activeItem.date}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLightboxIdx(null)}
              aria-label="Kapat"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="relative flex-1 flex items-center justify-center my-4 min-h-0">
            <button
              type="button"
              onClick={() =>
                setLightboxIdx((lightboxIdx - 1 + media.length) % media.length)
              }
              aria-label="Önceki"
              className="absolute left-0 sm:left-4 w-11 h-11 rounded-full bg-black/50 hover:bg-black/80 flex items-center justify-center text-white cursor-pointer z-10"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <SafeImage
              src={activeItem.src}
              alt={activeItem.alt}
              className="max-w-full max-h-[70vh] rounded-[20px] object-contain"
            />

            <button
              type="button"
              onClick={() => setLightboxIdx((lightboxIdx + 1) % media.length)}
              aria-label="Sonraki"
              className="absolute right-0 sm:right-4 w-11 h-11 rounded-full bg-black/50 hover:bg-black/80 flex items-center justify-center text-white cursor-pointer z-10"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => toggleLike(activeItem.id)}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                activeItem.liked
                  ? 'bg-primary text-white'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <Heart className={`w-4 h-4 ${activeItem.liked ? 'fill-current' : ''}`} />
              <span>{activeItem.liked ? 'Beğenildi' : 'Beğen'}</span>
            </button>
            <button
              type="button"
              onClick={() => downloadDocument(activeItem.alt, activeItem.src, onShowToast)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-[13px] font-medium transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Kaydet</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
