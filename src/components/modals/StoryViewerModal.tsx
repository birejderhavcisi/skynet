import { useEffect, useRef, useState } from 'react';
import { Archive, Bell, BellOff, Eye, Heart, MapPin, Pause, Play, Send, Sparkles, Star, Trash2, X } from 'lucide-react';
import type { StoryItem, StoryUser } from '../../types';
import { SafeImage } from '../SkyNetLogo';

export interface StoryViewerDirectoryEntry {
  uid: string;
  name: string;
  handle: string;
  avatar: string;
}

interface StoryViewerModalProps {
  stories: StoryUser[];
  initialUserIndex: number;
  initialItemIndex?: number;
  currentUid?: string | null;
  viewerDirectory?: StoryViewerDirectoryEntry[];
  onClose: () => void;
  onMarkSeen: (storyItemId: string) => void;
  onStoryView?: (storyId: string) => void;
  onOpenProfile: (slug: string, isSelf?: boolean) => void;
  onReplyStory?: (user: StoryUser, item: StoryItem, text: string) => void;
  onReactStory?: (user: StoryUser, item: StoryItem, emoji: string) => void;
  onDeleteStory?: (storyId: string) => void;
  onToggleHighlight?: (storyId: string, isHighlight: boolean, title?: string) => void;
  onArchiveStory?: (storyId: string) => void;
  mutedStoryUsers?: string[];
  onToggleMuteUser?: (slug: string) => void;
  onShowToast: (msg: string) => void;
}

const STORY_DURATION_MS = 5000;
const REACTION_EMOJIS = ['🔥', '❤️', '😂', '😍', '👏'];

export function StoryViewerModal({
  stories,
  initialUserIndex,
  initialItemIndex = 0,
  currentUid,
  viewerDirectory = [],
  onClose,
  onMarkSeen,
  onStoryView,
  onOpenProfile,
  onReplyStory,
  onReactStory,
  onDeleteStory,
  onToggleHighlight,
  onArchiveStory,
  mutedStoryUsers = [],
  onToggleMuteUser,
  onShowToast,
}: StoryViewerModalProps) {
  const [userIdx, setUserIdx] = useState(() =>
    Math.min(Math.max(0, initialUserIndex), Math.max(0, stories.length - 1))
  );
  const [itemIdx, setItemIdx] = useState(() => {
    const safeUser = stories[Math.min(Math.max(0, initialUserIndex), Math.max(0, stories.length - 1))];
    const maxItem = Math.max(0, (safeUser?.items.length ?? 1) - 1);
    return Math.min(Math.max(0, initialItemIndex), maxItem);
  });
  const [manualPause, setManualPause] = useState(false);
  const [inputFocused, setInputFocused] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [viewersOpen, setViewersOpen] = useState(false);
  const [viewersTab, setViewersTab] = useState<'viewers' | 'reactions'>('viewers');
  const [highlightSheetOpen, setHighlightSheetOpen] = useState(false);
  const [highlightTitleDraft, setHighlightTitleDraft] = useState('');
  const isPaused = manualPause || inputFocused || deleteConfirmOpen || viewersOpen || highlightSheetOpen;
  const [replyText, setReplyText] = useState('');
  const [floatingEmojis, setFloatingEmojis] = useState<
    { id: number; emoji: string }[]
  >([]);
  const activeBarRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; active: boolean; pointerId: number | null }>({
    x: 0,
    y: 0,
    active: false,
    pointerId: null,
  });
  const suppressTapRef = useRef(false);
  const lastTickRef = useRef<number>(performance.now());
  const elapsedRef = useRef<number>(0);
  const emojiTimersRef = useRef<number[]>([]);
  const handleNextRef = useRef<() => void>(() => {});
  const handlePrevRef = useRef<() => void>(() => {});
  const onMarkSeenRef = useRef(onMarkSeen);
  onMarkSeenRef.current = onMarkSeen;
  const onStoryViewRef = useRef(onStoryView);
  onStoryViewRef.current = onStoryView;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Keep indices inside bounds if stories list shrinks (e.g. after deleting an item)
  const safeUserIdx = Math.min(Math.max(0, userIdx), Math.max(0, stories.length - 1));
  const currentUser = stories[safeUserIdx];
  const safeItemIdx = Math.min(
    Math.max(0, itemIdx),
    Math.max(0, (currentUser?.items.length ?? 1) - 1)
  );
  const currentItem = currentUser?.items[safeItemIdx];
  const currentUserIsSelf = Boolean(currentUser?.isSelf);
  const currentItemId = currentItem?.id ?? '';

  const setBarWidth = (pct: number) => {
    if (activeBarRef.current) {
      activeBarRef.current.style.width = `${Math.min(100, Math.max(0, pct))}%`;
    }
  };

  useEffect(() => {
    if (stories.length === 0) {
      onCloseRef.current();
    } else if (safeUserIdx !== userIdx) {
      setUserIdx(safeUserIdx);
      setItemIdx(0);
    } else if (currentUser && safeItemIdx !== itemIdx) {
      setItemIdx(safeItemIdx);
    }
  }, [stories.length, safeUserIdx, userIdx, safeItemIdx, itemIdx, currentUser]);

  useEffect(() => {
    const timers = emojiTimersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  useEffect(() => {
    if (currentItemId) {
      onMarkSeenRef.current(currentItemId);
      if (!currentUserIsSelf && onStoryViewRef.current) {
        onStoryViewRef.current(currentItemId);
      }
    }
    elapsedRef.current = 0;
    lastTickRef.current = performance.now();
    setBarWidth(0);
    setDeleteConfirmOpen(false);
    setViewersOpen(false);
  }, [safeUserIdx, safeItemIdx, currentUserIsSelf, currentItemId]);

  const handleNext = () => {
    if (!currentUser) return;
    if (safeItemIdx < currentUser.items.length - 1) {
      setItemIdx(safeItemIdx + 1);
    } else if (safeUserIdx < stories.length - 1) {
      setUserIdx(safeUserIdx + 1);
      setItemIdx(0);
    } else {
      onCloseRef.current();
    }
  };

  const handlePrev = () => {
    if (elapsedRef.current > 1200) {
      elapsedRef.current = 0;
      lastTickRef.current = performance.now();
      setBarWidth(0);
      return;
    }
    if (safeItemIdx > 0) {
      setItemIdx(safeItemIdx - 1);
    } else if (safeUserIdx > 0) {
      const prevUser = stories[safeUserIdx - 1];
      setUserIdx(safeUserIdx - 1);
      setItemIdx(Math.max(0, prevUser.items.length - 1));
    } else {
      elapsedRef.current = 0;
      setBarWidth(0);
    }
  };

  handleNextRef.current = handleNext;
  handlePrevRef.current = handlePrev;

  useEffect(() => {
    if (isPaused || !currentItemId) return;
    let rafId = 0;
    lastTickRef.current = performance.now();
    const tick = (now: number) => {
      elapsedRef.current += now - lastTickRef.current;
      const pct = Math.min(100, (elapsedRef.current / STORY_DURATION_MS) * 100);
      setBarWidth(pct);
      if (elapsedRef.current >= STORY_DURATION_MS) {
        handleNextRef.current();
        return;
      }
      lastTickRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, safeUserIdx, safeItemIdx, currentItemId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (viewersOpen) setViewersOpen(false);
        else if (deleteConfirmOpen) setDeleteConfirmOpen(false);
        else onCloseRef.current();
      }
      if (!deleteConfirmOpen && !viewersOpen) {
        if (e.key === 'ArrowRight') handleNextRef.current();
        if (e.key === 'ArrowLeft') handlePrevRef.current();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [deleteConfirmOpen, viewersOpen]);

  if (!currentUser || !currentItem) return null;

  const resetCardTransform = () => {
    if (cardRef.current) {
      cardRef.current.style.transition = 'transform 180ms ease-out, opacity 180ms ease-out';
      cardRef.current.style.transform = '';
      cardRef.current.style.opacity = '';
    }
  };

  const handleGestureStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewersOpen || deleteConfirmOpen || inputFocused) return;
    const target = e.target as HTMLElement;
    if (target.closest('input, form, textarea, [data-no-swipe="true"]')) return;
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      active: true,
      pointerId: e.pointerId,
    };
    suppressTapRef.current = false;
    if (cardRef.current) {
      cardRef.current.style.transition = 'none';
    }
  };

  const handleGestureMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start.active || (start.pointerId !== null && e.pointerId !== start.pointerId)) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > 12 || Math.abs(dy) > 12) {
      suppressTapRef.current = true;
    }
    if (cardRef.current) {
      if (dy > 10 && Math.abs(dy) > Math.abs(dx)) {
        const clampedY = Math.min(dy, 220);
        const fade = Math.max(0.45, 1 - clampedY / 360);
        cardRef.current.style.transform = `translate3d(0, ${clampedY}px, 0) scale(${Math.max(0.92, 1 - clampedY / 1600)})`;
        cardRef.current.style.opacity = String(fade);
      } else if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        const clampedX = Math.max(-72, Math.min(72, dx * 0.45));
        cardRef.current.style.transform = `translate3d(${clampedX}px, 0, 0)`;
        cardRef.current.style.opacity = '1';
      }
    }
  };

  const handleGestureEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    if (!start.active) return;
    dragStartRef.current.active = false;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (dy > 85 && Math.abs(dy) > Math.abs(dx)) {
      if (cardRef.current) {
        cardRef.current.style.transition = 'transform 160ms ease-in, opacity 160ms ease-in';
        cardRef.current.style.transform = 'translate3d(0, 140px, 0) scale(0.94)';
        cardRef.current.style.opacity = '0';
      }
      window.setTimeout(() => onCloseRef.current(), 110);
      return;
    }
    resetCardTransform();
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.15) {
      if (dx < 0) {
        handleNextRef.current();
      } else {
        if (safeItemIdx > 0) {
          setItemIdx(safeItemIdx - 1);
        } else if (safeUserIdx > 0) {
          const prevUser = stories[safeUserIdx - 1];
          setUserIdx(safeUserIdx - 1);
          setItemIdx(Math.max(0, prevUser.items.length - 1));
        } else {
          elapsedRef.current = 0;
          setBarWidth(0);
        }
      }
    }
  };

  const triggerEmoji = (emoji: string) => {
    const id = Date.now() + Math.random();
    setFloatingEmojis((prev) => [...prev, { id, emoji }]);
    if (onReactStory) {
      onReactStory(currentUser, currentItem, emoji);
    } else {
      onShowToast(`${emoji} tepkisi gönderildi`);
    }
    const timer = window.setTimeout(() => {
      setFloatingEmojis((prev) => prev.filter((item) => item.id !== id));
    }, 950);
    emojiTimersRef.current.push(timer);
  };

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = replyText.trim();
    if (!cleaned) return;
    setReplyText('');
    if (onReplyStory && !currentUser.isSelf) {
      onReplyStory(currentUser, currentItem, cleaned);
    } else {
      onShowToast('Kendi hikayene yanıt gönderilemez');
    }
  };

  const handleConfirmDelete = () => {
    if (!onDeleteStory) return;
    const idToDelete = currentItem.id;
    setDeleteConfirmOpen(false);
    onDeleteStory(idToDelete);
    if (currentUser.items.length <= 1 && stories.length <= 1) {
      onCloseRef.current();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hikaye Görüntüleyici"
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-4 lg:p-6"
    >
      <div
        ref={cardRef}
        onPointerDown={handleGestureStart}
        onPointerMove={handleGestureMove}
        onPointerUp={handleGestureEnd}
        onPointerCancel={() => {
          dragStartRef.current.active = false;
          resetCardTransform();
        }}
        className="skynet-modal-in relative w-full h-full sm:max-w-[420px] sm:h-[88vh] sm:rounded-[28px] bg-background flex flex-col justify-between overflow-hidden sm:border sm:border-outline-variant shadow-2xl touch-none select-none"
      >
        {/* Full-Bleed Story Media */}
        <SafeImage
          src={currentItem.media}
          alt={`${currentUser.name} hikayesi`}
          fallbackLabel={currentUser.name}
          className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
        />

        {/* Readability Scrims */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/80 via-black/35 to-transparent z-10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-60 bg-gradient-to-t from-black/90 via-black/50 to-transparent z-10"
        />

        {/* Tap Zones */}
        <div className="absolute inset-0 z-10 grid grid-cols-3">
          <button
            type="button"
            onClick={() => {
              if (suppressTapRef.current) return;
              handlePrev();
            }}
            aria-label="Önceki hikaye"
            className="col-span-1 h-full focus:outline-none cursor-pointer"
          />
          <button
            type="button"
            onClick={() => {
              if (suppressTapRef.current) return;
              handleNext();
            }}
            aria-label="Sonraki hikaye"
            className="col-span-2 h-full focus:outline-none cursor-pointer"
          />
        </div>

        {/* Top Progress & Header */}
        <div className="relative z-20 px-4 pt-4 flex flex-col gap-3 pointer-events-none">
          <div className="flex items-center gap-1.5">
            {currentUser.items.map((item, idx) => (
              <div
                key={item.id}
                className="flex-1 h-[2.5px] rounded-full bg-white/30 overflow-hidden"
              >
                <div
                  ref={idx === safeItemIdx ? activeBarRef : undefined}
                  className="h-full bg-white rounded-full will-change-[width]"
                  style={{
                    width: idx < safeItemIdx ? '100%' : '0%',
                  }}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenProfile(currentUser.slug, currentUser.isSelf);
              }}
              className="flex items-center gap-2.5 min-w-0 rounded-full pr-2.5 py-0.5 hover:bg-white/10 transition-all cursor-pointer"
            >
              <SafeImage
                src={currentUser.avatar}
                alt={currentUser.name}
                fallbackLabel={currentUser.name}
                className="w-9 h-9 rounded-full object-cover ring-1 ring-white/30 shrink-0"
              />
              <div className="min-w-0 flex flex-col text-left">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-semibold text-white truncate">
                    {currentUser.name}
                  </span>
                  <span className="text-[12px] text-white/75 shrink-0">
                    {currentItem.time}
                  </span>
                  {currentItem.audience === 'close_friends' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/25 border border-emerald-400/50 text-[10px] font-semibold text-emerald-200 shrink-0">
                      <Star className="w-2.5 h-2.5 fill-current" />
                      <span>Yakın</span>
                    </span>
                  )}
                </div>
                {currentItem.music && (
                  <span className="text-[12px] text-white/75 truncate">
                    {currentItem.music}
                  </span>
                )}
              </div>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              {currentUser.isSelf && onToggleHighlight && (
                <button
                  type="button"
                  onClick={() => {
                    setHighlightTitleDraft(currentItem.highlightTitle || '');
                    setHighlightSheetOpen(true);
                  }}
                  aria-label={currentItem.isHighlight ? 'Öne çıkanlardan kaldır' : 'Öne çıkar'}
                  title={currentItem.isHighlight ? 'Öne çıkanlardan kaldır' : 'Öne çıkar'}
                  className={`w-9 h-9 rounded-full backdrop-blur-sm flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                    currentItem.isHighlight
                      ? 'bg-highlight-yellow text-background'
                      : 'bg-black/45 text-white hover:bg-highlight-yellow hover:text-background'
                  }`}
                >
                  <Sparkles className="w-[16px] h-[16px]" />
                </button>
              )}
              {currentUser.isSelf && onArchiveStory && !currentItem.archived && (
                <button
                  type="button"
                  onClick={() => onArchiveStory(currentItem.id)}
                  aria-label="Hikayeyi arşivle"
                  title="Arşivle"
                  className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center text-white hover:bg-white/20 active:scale-95 transition-all cursor-pointer"
                >
                  <Archive className="w-[16px] h-[16px]" />
                </button>
              )}
              {!currentUser.isSelf && onToggleMuteUser && (() => {
                const isUserMuted = mutedStoryUsers.includes(currentUser.slug);
                return (
                  <button
                    type="button"
                    onClick={() => onToggleMuteUser(currentUser.slug)}
                    aria-label={isUserMuted ? 'Hikaye sesini aç' : 'Hikayelerini sessize al'}
                    title={isUserMuted ? 'Hikayeleri sessizden çıkar' : 'Hikayelerini sessize al'}
                    className={`w-9 h-9 rounded-full backdrop-blur-sm flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                      isUserMuted
                        ? 'bg-primary/80 text-white hover:bg-primary'
                        : 'bg-black/45 text-white hover:bg-white/20'
                    }`}
                  >
                    {isUserMuted ? (
                      <BellOff className="w-[16px] h-[16px]" />
                    ) : (
                      <Bell className="w-[16px] h-[16px]" />
                    )}
                  </button>
                );
              })()}
              {currentUser.isSelf && onDeleteStory && (
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(true)}
                  aria-label="Hikayeyi sil"
                  className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center text-white hover:bg-primary hover:text-white active:scale-95 transition-all cursor-pointer"
                >
                  <Trash2 className="w-[16px] h-[16px]" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setManualPause((p) => !p)}
                aria-label={manualPause ? 'Devam et' : 'Duraklat'}
                className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/65 active:scale-95 transition-all cursor-pointer"
              >
                {manualPause ? (
                  <Play className="w-[18px] h-[18px]" />
                ) : (
                  <Pause className="w-[18px] h-[18px]" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Kapat"
                className="w-10 h-10 rounded-full bg-black/45 backdrop-blur-sm flex items-center justify-center text-white hover:bg-black/65 active:scale-95 transition-all cursor-pointer"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            </div>
          </div>
        </div>

        {/* Floating Reactions */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-28 z-30 flex justify-center"
        >
          {floatingEmojis.map((item) => (
            <span
              key={item.id}
              className="story-float-emoji text-3xl select-none absolute"
            >
              {item.emoji}
            </span>
          ))}
        </div>

        {/* Bottom Caption, Emoji Reactions & Reply */}
        <div className="relative z-20 px-4 pb-6 flex flex-col gap-3">
          {(currentItem.location || currentItem.caption) && (
            <div className="flex flex-col items-start gap-1.5">
              {currentItem.location && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[12px] text-white/90">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  <span>{currentItem.location}</span>
                </span>
              )}
              {currentItem.caption && (
                <p className="text-[14px] leading-[20px] text-white drop-shadow">
                  {currentItem.caption}
                </p>
              )}
            </div>
          )}

          {!currentUser.isSelf ? (
            <>
              <div className="flex items-center justify-between gap-1 px-1">
                {REACTION_EMOJIS.map((emoji) => {
                  const count = currentItem.reactions?.[emoji] ?? 0;
                  const mine =
                    currentUid && currentItem.reactionUsers?.[emoji]?.includes(currentUid);
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => triggerEmoji(emoji)}
                      className={`relative h-10 min-w-[40px] px-2 rounded-full backdrop-blur-md border flex items-center justify-center gap-1 text-lg hover:scale-110 active:scale-90 transition-all cursor-pointer ${
                        mine
                          ? 'bg-primary/35 border-primary text-white'
                          : 'bg-white/10 border-white/15 text-white'
                      }`}
                    >
                      <span>{emoji}</span>
                      {count > 0 && (
                        <span className="text-[11px] font-semibold tabular-nums text-white/95">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <form onSubmit={handleReplySubmit} className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  placeholder="Hikayeye yanıt ver..."
                  className="flex-1 rounded-full bg-black/50 backdrop-blur-md border border-white/25 px-4 py-2.5 text-[13px] text-white placeholder:text-white/65 focus:outline-none focus:border-primary"
                />
                <button
                  type="submit"
                  aria-label="Yanıt gönder"
                  className="w-10 h-10 rounded-full bg-primary text-white flex items-center justify-center shrink-0 hover:bg-primary-hover active:scale-95 transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setViewersOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-black/55 backdrop-blur-md border border-white/20 hover:border-primary text-[13px] font-medium text-white cursor-pointer"
              >
                <Eye className="w-4 h-4 text-primary" />
                <span className="tabular-nums">
                  {currentItem.viewerIds?.filter((id) => id !== currentUid).length ?? 0} görüntüleyen
                </span>
              </button>
              {currentItem.reactions && Object.keys(currentItem.reactions).length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  {Object.entries(currentItem.reactions)
                    .filter(([, count]) => count > 0)
                    .map(([emoji, count]) => (
                      <span
                        key={emoji}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 backdrop-blur-md text-[12px] text-white tabular-nums"
                      >
                        <span>{emoji}</span>
                        <span>{count}</span>
                      </span>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Viewers & Reactions Sheet for Self Stories */}
        {viewersOpen && currentUser.isSelf && (() => {
          const viewerUids = (currentItem.viewerIds ?? []).filter((id) => id !== currentUid);
          const dirMap = new Map(viewerDirectory.map((d) => [d.uid, d]));
          const reactionByUser = new Map<string, string[]>();
          if (currentItem.reactionUsers) {
            Object.entries(currentItem.reactionUsers).forEach(([emoji, list]) => {
              list.forEach((uidVal) => {
                if (uidVal === currentUid) return;
                const prev = reactionByUser.get(uidVal) ?? [];
                reactionByUser.set(uidVal, [...prev, emoji]);
              });
            });
          }
          const reactorRows = Array.from(reactionByUser.entries()).map(([uidVal, emojis]) => ({
            uid: uidVal,
            emojis,
          }));
          const activeRows =
            viewersTab === 'viewers'
              ? viewerUids.map((uidVal) => ({
                  uid: uidVal,
                  emojis: reactionByUser.get(uidVal) ?? [],
                }))
              : reactorRows;
          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Hikaye görüntüleyenler ve tepkiler"
              onClick={(e) => {
                if (e.target === e.currentTarget) setViewersOpen(false);
              }}
              className="skynet-backdrop-in absolute inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-end"
            >
              <div className="skynet-sheet-up w-full max-h-[68%] rounded-t-[28px] bg-surface-elevated border-t border-outline-variant p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 bg-surface-container border border-outline-variant rounded-full p-1">
                    <button
                      type="button"
                      onClick={() => setViewersTab('viewers')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold transition-all cursor-pointer tabular-nums ${
                        viewersTab === 'viewers'
                          ? 'bg-primary text-white'
                          : 'text-on-surface-variant hover:text-white'
                      }`}
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Görüntüleyenler ({viewerUids.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewersTab('reactions')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-semibold transition-all cursor-pointer tabular-nums ${
                        viewersTab === 'reactions'
                          ? 'bg-primary text-white'
                          : 'text-on-surface-variant hover:text-white'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span>Tepkiler ({reactorRows.length})</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setViewersOpen(false)}
                    aria-label="Kapat"
                    className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {activeRows.length === 0 ? (
                  <p className="text-[13px] text-on-surface-variant py-6 text-center">
                    {viewersTab === 'viewers'
                      ? 'Bu hikayeyi henüz kimse görüntülemedi.'
                      : 'Bu hikayeye henüz tepki verilmedi.'}
                  </p>
                ) : (
                  <div className="flex flex-col gap-2 overflow-y-auto pr-1">
                    {activeRows.map(({ uid: rowUid, emojis }) => {
                      const info = dirMap.get(rowUid);
                      return (
                        <button
                          key={rowUid}
                          type="button"
                          onClick={() => {
                            setViewersOpen(false);
                            onClose();
                            onOpenProfile(rowUid, false);
                          }}
                          className="flex items-center gap-3 p-2.5 rounded-[18px] bg-surface-container border border-outline-variant hover:border-primary text-left cursor-pointer"
                        >
                          <SafeImage
                            src={info?.avatar || ''}
                            alt={info?.name || 'Üye'}
                            fallbackLabel={info?.name || 'Üye'}
                            className="w-10 h-10 rounded-full object-cover shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-semibold text-white truncate">
                              {info?.name || 'SkyNet Üyesi'}
                            </p>
                            {info?.handle && (
                              <p className="text-[11px] text-on-surface-variant truncate">
                                {info.handle}
                              </p>
                            )}
                          </div>
                          {emojis.length > 0 && (
                            <span className="text-base shrink-0">{emojis.join(' ')}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* Delete Story Confirm Overlay */}
        {deleteConfirmOpen && (
          <div
            role="alertdialog"
            aria-modal="true"
            aria-label="Hikayeyi sil"
            className="skynet-backdrop-in absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <div className="skynet-modal-in w-full max-w-[300px] rounded-[24px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-4 text-center">
              <div className="flex flex-col gap-1">
                <h3 className="text-[16px] font-semibold text-white">
                  Bu hikayeyi silmek istiyor musun?
                </h3>
                <p className="text-[12px] text-on-surface-variant">
                  Bu işlem geri alınamaz.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(false)}
                  className="py-2.5 rounded-full bg-surface-container border border-outline-variant text-white text-[13px] font-medium cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  className="py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
                >
                  Sil
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Highlight Title Modal */}
        {highlightSheetOpen && currentUser.isSelf && onToggleHighlight && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Öne Çıkar"
            onClick={(e) => {
              if (e.target === e.currentTarget) setHighlightSheetOpen(false);
            }}
            className="skynet-backdrop-in absolute inset-0 z-40 bg-black/75 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onToggleHighlight(currentItem.id, true, highlightTitleDraft.trim().slice(0, 40));
                setHighlightSheetOpen(false);
              }}
              className="skynet-modal-in w-full max-w-[320px] rounded-[24px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-3.5"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-highlight-yellow" />
                  <span>Profilde Öne Çıkar</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setHighlightSheetOpen(false)}
                  aria-label="Kapat"
                  className="w-7 h-7 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                maxLength={40}
                value={highlightTitleDraft}
                onChange={(e) => setHighlightTitleDraft(e.target.value)}
                placeholder="Başlık (ör. Seyahat, Gece...)"
                className="w-full rounded-full bg-background border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
              />
              <div className="grid grid-cols-2 gap-2">
                {currentItem.isHighlight ? (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleHighlight(currentItem.id, false, '');
                      setHighlightSheetOpen(false);
                    }}
                    className="py-2.5 rounded-full bg-surface-container border border-outline-variant text-primary text-[13px] font-medium cursor-pointer"
                  >
                    Kaldır
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setHighlightSheetOpen(false)}
                    className="py-2.5 rounded-full bg-surface-container border border-outline-variant text-white text-[13px] font-medium cursor-pointer"
                  >
                    Vazgeç
                  </button>
                )}
                <button
                  type="submit"
                  className="py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
                >
                  {currentItem.isHighlight ? 'Güncelle' : 'Öne Çıkar'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
