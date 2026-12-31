import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Forward,
  Heart,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Mic,
  MoreHorizontal,
  MoreVertical,
  Phone,
  PhoneMissed,
  Pin,
  Plus,
  Search,
  Send,
  Smile,
  Square,
  Star,
  Timer,
  Trash2,
  User,
  Video,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  ChatThreadSummary,
  MessageQuote,
  PinnedMessageSummary,
  RouteName,
} from '../types';
import { EmojiPickerPopover } from '../components/EmojiPickerPopover';
import { HighlightText } from '../components/HighlightText';
import { RichMessageText } from '../components/RichMessageText';
import { DeleteConfirmModal, MessageActionSheet } from '../components/MessageActionSheet';
import { LinkPreviewCard } from '../components/LinkPreviewCard';
import { SwipeToReplyBubble } from '../components/SwipeToReplyBubble';
import { ReactionDetailsModal } from '../components/modals/ReactionDetailsModal';
import {
  MentionAutocomplete,
  getFilteredMentionUsers,
} from '../components/MentionAutocomplete';
import type { CloudDirectoryUser } from '../components/modals/NewChatModal';
import { SharedMediaModal } from '../components/modals/SharedMediaModal';
import { ImageCaptionModal } from '../components/modals/ImageCaptionModal';
import { MediaAlbumBubble } from '../components/MediaAlbumBubble';
import { SafeImage } from '../components/SkyNetLogo';
import { VoiceMessagePlayer } from '../components/VoiceMessagePlayer';
import { getDraft, setDraft } from '../utils/preferences';
import {
  DISAPPEARING_OPTIONS,
  buildLocationMapUrl,
  formatDisappearingLabel,
  getMentionQueryAtCursor,
  getMessageDateLabel,
  isSameCalendarDay,
} from '../utils/chatLogic';
import {
  MAX_DOC_BYTES,
  MAX_DOC_DATA_CHARS,
  downloadDocument,
  readFileAsDataUrl,
} from '../utils/files';
import { compressImageForChat } from '../utils/image';
import { MAX_VOICE_SECONDS, useVoiceRecorder } from '../utils/voice';

interface ActiveChatViewProps {
  chat: ChatThreadSummary;
  messages: ChatMessage[];
  onBack: () => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
  onSendMessage: (chatId: string, msg: ChatMessage) => void;
  onToggleReaction?: (chatId: string, msgId: string, reaction: 'like' | 'dislike') => void;
  onToggleEmojiReaction?: (chatId: string, msgId: string, emoji: string) => void;
  onEditMessage?: (chatId: string, msgId: string, newText: string) => void;
  onDeleteMessage?: (chatId: string, msgId: string) => void;
  onDeleteMessageForMe?: (chatId: string, msgId: string) => void;
  onPinMessage?: (chatId: string, pinned: PinnedMessageSummary | null) => void;
  onClearChat?: (chatId: string) => void;
  onStartCall: (mode: 'audio' | 'video', contactSlug: string) => void;
  onShowToast: (msg: string) => void;
  disableAutoReply?: boolean;
  peerTyping?: boolean;
  presenceLabel?: string;
  onTypingChange?: (isTyping: boolean) => void;
  isBlocked?: boolean;
  onUnblock?: () => void;
  hasMoreMessages?: boolean;
  onLoadMoreMessages?: () => void;
  readReceiptsEnabled?: boolean;
  peerLastReadMs?: number;
  onChangeDisappearingTimer?: (chatId: string, seconds: number) => void;
  onForwardMessage?: (msg: ChatMessage, sourceLabel: string) => void;
  starredMessageIds?: Set<string>;
  onToggleStarMessage?: (msg: ChatMessage, sourceLabel: string) => void;
  chatWallpaperClass?: string;
  onDraftChange?: (key: string, value: string) => void;
  initialUnreadCount?: number;
  currentHandle?: string;
  onMentionClick?: (handle: string) => void;
  cloudUsers?: CloudDirectoryUser[];
  currentUid?: string | null;
  currentName?: string;
  currentAvatar?: string;
}

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getMessagePreview(msg: ChatMessage): string {
  return (
    msg.text ||
    msg.docName ||
    msg.locationTitle ||
    (msg.type === 'voice' ? 'Sesli mesaj' : 'Fotoğraf')
  );
}

export function ActiveChatView({
  chat,
  messages,
  onBack,
  onSendMessage,
  onToggleEmojiReaction,
  onEditMessage,
  onDeleteMessage,
  onDeleteMessageForMe,
  onPinMessage,
  onClearChat,
  onNavigate,
  onStartCall,
  onShowToast,
  peerTyping = false,
  presenceLabel,
  onTypingChange,
  isBlocked = false,
  onUnblock,
  hasMoreMessages = false,
  onLoadMoreMessages,
  readReceiptsEnabled = true,
  peerLastReadMs = 0,
  onChangeDisappearingTimer,
  onForwardMessage,
  starredMessageIds,
  onToggleStarMessage,
  chatWallpaperClass = 'chat-wallpaper-night',
  onDraftChange,
  initialUnreadCount = 0,
  currentHandle,
  onMentionClick,
  cloudUsers = [],
  currentUid = null,
  currentName = 'Sen',
  currentAvatar = '',
}: ActiveChatViewProps) {
  const draftKey = `dm:${chat.id}`;
  const capturedUnreadRef = useRef<number>(initialUnreadCount);
  useEffect(() => {
    capturedUnreadRef.current = initialUnreadCount;
  }, [chat.id]);
  const [text, setText] = useState(() => getDraft(draftKey));
  const [quote, setQuote] = useState<MessageQuote | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchIdx, setSearchMatchIdx] = useState(0);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [timerModalOpen, setTimerModalOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pendingVoice, setPendingVoice] = useState<{ audioData: string; duration: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [menuMessage, setMenuMessage] = useState<ChatMessage | null>(null);
  const [reactionDetailMessage, setReactionDetailMessage] = useState<ChatMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; label: string } | null>(null);
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [pendingImageLabels, setPendingImageLabels] = useState<string[]>([]);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);
  const [cursorPos, setCursorPos] = useState(0);
  const [mentionIdx, setMentionIdx] = useState(0);
  const [mentionDismissedToken, setMentionDismissedToken] = useState<string | null>(null);
  const [heartBurstMsgId, setHeartBurstMsgId] = useState<string | null>(null);

  useEffect(() => {
    setText(getDraft(`dm:${chat.id}`));
    setPendingVoice(null);
    setPendingImages([]);
    setPendingImageLabels([]);
    setShowScrollDown(false);
    setUnreadBelowCount(0);
    setEmojiOpen(false);
    setMentionIdx(0);
    setMentionDismissedToken(null);
  }, [chat.id]);

  const listRef = useRef<HTMLDivElement>(null);
  const headerMenuRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const typingActiveRef = useRef(false);
  const lastTypingEmitRef = useRef(0);
  const typingStopTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const heartBurstTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ msgId: string; at: number }>({ msgId: '', at: 0 });
  const touchMovedRef = useRef(false);
  const hasInitialScrollRef = useRef(false);
  const isNearBottomRef = useRef(true);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const animatedMsgIdsRef = useRef<Set<string>>(new Set());

  const mentionToken = getMentionQueryAtCursor(text, cursorPos);
  const mentionTokenKey = mentionToken ? `${mentionToken.start}:${mentionToken.query}` : null;
  const activeMentionToken =
    mentionToken && mentionTokenKey !== mentionDismissedToken ? mentionToken : null;
  const mentionMatches = activeMentionToken
    ? getFilteredMentionUsers(cloudUsers, activeMentionToken.query, currentUid)
    : [];

  useEffect(() => {
    setMentionIdx(0);
  }, [activeMentionToken?.query]);

  useEffect(() => {
    return () => {
      if (heartBurstTimerRef.current) window.clearTimeout(heartBurstTimerRef.current);
    };
  }, []);

  const insertMentionUser = (user: CloudDirectoryUser) => {
    if (!activeMentionToken) return;
    const cleanHandle = user.handle.startsWith('@') ? user.handle : `@${user.handle}`;
    const next =
      text.slice(0, activeMentionToken.start) +
      `${cleanHandle} ` +
      text.slice(activeMentionToken.end);
    const nextCursor = activeMentionToken.start + cleanHandle.length + 1;
    setText(next);
    setDraft(draftKey, next);
    onDraftChange?.(draftKey, next);
    notifyTyping(next);
    setCursorPos(nextCursor);
    setMentionDismissedToken(null);
    setMentionIdx(0);
    window.requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(nextCursor, nextCursor);
      }
    });
  };

  const triggerQuickHeart = (msg: ChatMessage, target: EventTarget | null) => {
    if (!onToggleEmojiReaction || editingId === msg.id) return;
    if (
      target instanceof Element &&
      target.closest('button, a, input, textarea, [role="button"]')
    ) {
      return;
    }
    const alreadyLiked = Boolean(
      currentUid && msg.reactionUsers?.['❤️']?.includes(currentUid)
    );
    if (!alreadyLiked) {
      onToggleEmojiReaction(chat.id, msg.id, '❤️');
    }
    setHeartBurstMsgId(msg.id);
    if (heartBurstTimerRef.current) window.clearTimeout(heartBurstTimerRef.current);
    heartBurstTimerRef.current = window.setTimeout(() => {
      setHeartBurstMsgId((cur) => (cur === msg.id ? null : cur));
    }, 700);
  };

  useEffect(() => {
    if (!headerMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target as Node)) {
        setHeaderMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHeaderMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [headerMenuOpen]);
  const onTypingChangeRef = useRef(onTypingChange);
  onTypingChangeRef.current = onTypingChange;

  const {
    isRecording,
    recordingSeconds,
    startRecording,
    cancelRecording,
    stopAndCapture,
  } = useVoiceRecorder(onShowToast);

  const emitTypingStop = () => {
    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
    if (typingActiveRef.current) {
      typingActiveRef.current = false;
      onTypingChangeRef.current?.(false);
    }
  };

  const notifyTyping = (nextValue: string) => {
    if (!onTypingChangeRef.current) return;
    if (!nextValue.trim()) {
      emitTypingStop();
      return;
    }
    const now = Date.now();
    if (!typingActiveRef.current || now - lastTypingEmitRef.current >= 3500) {
      typingActiveRef.current = true;
      lastTypingEmitRef.current = now;
      onTypingChangeRef.current(true);
    }
    if (typingStopTimerRef.current) window.clearTimeout(typingStopTimerRef.current);
    typingStopTimerRef.current = window.setTimeout(() => {
      emitTypingStop();
    }, 4500);
  };

  useEffect(() => {
    const el = listRef.current;
    if (!hasInitialScrollRef.current) {
      if (messages.length > 0) {
        messages.forEach((m) => seenMsgIdsRef.current.add(m.id));
        hasInitialScrollRef.current = true;
        if (el) el.scrollTop = el.scrollHeight;
      }
      return;
    }

    let newIncomingCount = 0;
    let hasNewMessage = false;
    let lastIsMe = false;
    messages.forEach((m) => {
      if (!seenMsgIdsRef.current.has(m.id)) {
        seenMsgIdsRef.current.add(m.id);
        hasNewMessage = true;
        if (m.sender === 'me') lastIsMe = true;
        else if (m.sender !== 'system') newIncomingCount += 1;
      }
    });

    if (el && (hasNewMessage || peerTyping)) {
      if (isNearBottomRef.current || lastIsMe) {
        const prefersReduced =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        el.scrollTo({
          top: el.scrollHeight,
          behavior: prefersReduced ? 'auto' : 'smooth',
        });
        setUnreadBelowCount(0);
      } else if (newIncomingCount > 0) {
        setUnreadBelowCount((c) => c + newIncomingCount);
      }
    }
  }, [messages, peerTyping]);

  useEffect(() => {
    return () => {
      emitTypingStop();
      if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  useEffect(() => {
    if (!previewImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewImage(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [previewImage]);

  const scrollToMessage = (msgId?: string, notFoundMsg = 'Orijinal mesaj bu görünümde bulunamadı') => {
    if (!msgId) {
      onShowToast(notFoundMsg);
      return;
    }
    const node = document.getElementById(`msg-${msgId}`);
    if (!node) {
      onShowToast(notFoundMsg);
      return;
    }
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedId(msgId);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlightedId(null), 1600);
  };

  const handleListScroll = () => {
    const el = listRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 220;
    isNearBottomRef.current = nearBottom;
    setShowScrollDown(!nearBottom);
    if (nearBottom && unreadBelowCount > 0) {
      setUnreadBelowCount(0);
    }
  };

  const scrollToBottom = () => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    isNearBottomRef.current = true;
    setShowScrollDown(false);
    setUnreadBelowCount(0);
  };

  const submitText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned) return;
    onSendMessage(chat.id, {
      id: `dm-me-${Date.now()}`,
      sender: 'me',
      text: cleaned,
      time: nowTime(),
      type: 'text',
      quote: quote ?? undefined,
    });
    setText('');
    setDraft(draftKey, '');
    onDraftChange?.(draftKey, '');
    setEmojiOpen(false);
    setQuote(null);
    emitTypingStop();
  };

  const handlePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    if (files.length > 4) {
      onShowToast('Tek mesajda en fazla 4 fotoğraf gönderebilirsin. İlk 4 fotoğraf seçildi.');
    }
    const picked = files.slice(0, 4);
    try {
      const targetLimit = picked.length === 1 ? undefined : 200000;
      const mediaUrls = await Promise.all(
        picked.map((f) => compressImageForChat(f, targetLimit))
      );
      setPendingImages(mediaUrls);
      setPendingImageLabels(picked.map((f) => f.name));
      setTrayOpen(false);
    } catch (err) {
      onShowToast(
        err instanceof Error ? err.message : 'Fotoğraf işlenemedi. Farklı bir görsel dene.'
      );
    }
  };

  const handleSendPendingImages = (caption: string) => {
    if (pendingImages.length === 0) return;
    const cleanedCaption = caption.trim();
    if (pendingImages.length === 1) {
      onSendMessage(chat.id, {
        id: `dm-img-${Date.now()}`,
        sender: 'me',
        type: 'image',
        mediaUrl: pendingImages[0],
        mediaLabel: pendingImageLabels[0] || 'Fotoğraf',
        text: cleanedCaption || undefined,
        time: nowTime(),
        quote: quote ?? undefined,
      });
      onShowToast('Fotoğraf gönderildi');
    } else {
      onSendMessage(chat.id, {
        id: `dm-img-${Date.now()}`,
        sender: 'me',
        type: 'image',
        mediaUrl: pendingImages[0],
        mediaUrls: pendingImages,
        mediaLabel: `${pendingImages.length} fotoğraf`,
        text: cleanedCaption || undefined,
        time: nowTime(),
        quote: quote ?? undefined,
      });
      onShowToast(`${pendingImages.length} fotoğraflık albüm gönderildi`);
    }
    setPendingImages([]);
    setPendingImageLabels([]);
    setQuote(null);
  };

  const handleDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_DOC_BYTES) {
      onShowToast('Belge boyutu en fazla 350 KB olabilir.');
      return;
    }
    try {
      const docData = await readFileAsDataUrl(file);
      if (docData.length > MAX_DOC_DATA_CHARS) {
        onShowToast('Belge boyutu sınırı aşıyor (en fazla 350 KB).');
        return;
      }
      const kb = Math.max(1, Math.round(file.size / 1024));
      onSendMessage(chat.id, {
        id: `dm-doc-${Date.now()}`,
        sender: 'me',
        type: 'document',
        docName: file.name,
        docSize: `${kb} KB`,
        docData,
        time: nowTime(),
      });
      setTrayOpen(false);
      onShowToast('Belge gönderildi');
    } catch {
      onShowToast('Belge okunamadı. Tekrar dene.');
    }
  };

  const sendLocation = () => {
    if (!navigator.geolocation) {
      onShowToast('Tarayıcı konum servisini desteklemiyor.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(4);
        const lng = pos.coords.longitude.toFixed(4);
        onSendMessage(chat.id, {
          id: `dm-loc-${Date.now()}`,
          sender: 'me',
          type: 'location',
          locationTitle: 'Paylaşılan Konum',
          locationSubtitle: `${lat}, ${lng}`,
          time: nowTime(),
        });
        setTrayOpen(false);
        onShowToast('Konum paylaşıldı');
      },
      () => {
        onShowToast('Konum izni alınamadı.');
      },
      { timeout: 7000 }
    );
  };

  const handleCancelRecording = () => {
    cancelRecording();
    setPendingVoice(null);
    onShowToast('Ses kaydı iptal edildi');
  };

  const handleStopToPreview = async () => {
    const captured = await stopAndCapture();
    if (!captured) return;
    setPendingVoice(captured);
  };

  const handleSendPendingVoice = () => {
    if (!pendingVoice) return;
    onSendMessage(chat.id, {
      id: `dm-voice-${Date.now()}`,
      sender: 'me',
      type: 'voice',
      voiceDuration: pendingVoice.duration,
      audioData: pendingVoice.audioData,
      time: nowTime(),
    });
    setPendingVoice(null);
    onShowToast('Sesli mesaj gönderildi');
  };

  const handleSendRecording = async () => {
    const captured = await stopAndCapture();
    if (!captured) return;
    onSendMessage(chat.id, {
      id: `dm-voice-${Date.now()}`,
      sender: 'me',
      type: 'voice',
      voiceDuration: captured.duration,
      audioData: captured.audioData,
      time: nowTime(),
    });
    onShowToast('Sesli mesaj gönderildi');
  };

  const startLongPress = (msg: ChatMessage) => {
    if (longPressTimerRef.current) window.clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = window.setTimeout(() => {
      setMenuMessage(msg);
    }, 450);
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleCopyMessage = async (msg: ChatMessage) => {
    if (!msg.text) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      onShowToast('Mesaj kopyalandı');
    } catch {
      onShowToast('Kopyalama desteklenmiyor');
    }
  };

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const matchedIds = normalizedSearch
    ? messages
        .filter(
          (m) =>
            (m.text || '').toLowerCase().includes(normalizedSearch) ||
            (m.docName || '').toLowerCase().includes(normalizedSearch) ||
            (m.locationTitle || '').toLowerCase().includes(normalizedSearch)
        )
        .map((m) => m.id)
    : [];
  const safeMatchIdx = matchedIds.length > 0 ? searchMatchIdx % matchedIds.length : 0;

  const jumpToSearchMatch = (nextIdx: number) => {
    if (matchedIds.length === 0) return;
    const wrapped = (nextIdx + matchedIds.length) % matchedIds.length;
    setSearchMatchIdx(wrapped);
    scrollToMessage(matchedIds[wrapped]);
  };

  useEffect(() => {
    setSearchMatchIdx(0);
  }, [searchQuery]);

  const visibleMessages = messages;
  const disappearingSeconds = chat.disappearingSeconds ?? 0;

  const pinnedMessage = chat.pinnedMessage ?? null;

  return (
    <div className="skynet-page-in flex-1 min-h-0 h-full max-h-dvh flex flex-col bg-background text-white overflow-hidden">
      {/* Header */}
      <header className="shrink-0 z-20 bg-surface-elevated/95 backdrop-blur-md border-b border-outline-variant">
        <div className="flex items-center justify-between gap-2 px-3 sm:px-6 h-16">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Geri"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-white hover:bg-surface-container active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('contact-profile', chat.contactSlug)}
              className="flex items-center gap-2.5 min-w-0 flex-1 rounded-full pr-2 py-1 hover:bg-surface-container transition-colors text-left cursor-pointer"
            >
              <span className="relative shrink-0">
                <SafeImage
                  src={chat.avatar}
                  alt={chat.name}
                  fallbackLabel={chat.name}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-outline-variant"
                />
                {chat.online && (
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-status-connected border-2 border-surface-elevated" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <h1 className="text-[15px] font-semibold text-white truncate">
                  {chat.name}
                </h1>
                <p
                  className={`text-[12px] truncate ${
                    peerTyping
                      ? 'text-primary font-medium'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {peerTyping
                    ? 'yazıyor...'
                    : chat.online
                      ? 'Çevrimiçi'
                      : presenceLabel || 'Çevrimdışı'}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onStartCall('audio', chat.contactSlug)}
              aria-label="Sesli ara"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white hover:bg-surface-container active:scale-95 transition-all cursor-pointer"
            >
              <Phone className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => onStartCall('video', chat.contactSlug)}
              aria-label="Görüntülü ara"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-primary hover:bg-surface-container active:scale-95 transition-all cursor-pointer"
            >
              <Video className="w-[19px] h-[19px]" />
            </button>
            <div className="relative" ref={headerMenuRef}>
              <button
                type="button"
                onClick={() => setHeaderMenuOpen((v) => !v)}
                aria-label="Sohbet seçenekleri"
                aria-expanded={headerMenuOpen}
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  headerMenuOpen || searchOpen
                    ? 'bg-surface-container-high text-primary'
                    : 'text-on-surface-variant hover:text-white hover:bg-surface-container'
                }`}
              >
                <MoreVertical className="w-[18px] h-[18px]" />
              </button>
              {headerMenuOpen && (
                <div
                  role="menu"
                  className="skynet-dropdown-in absolute right-0 mt-2 w-48 rounded-[20px] bg-surface-container border border-outline-variant shadow-2xl p-1.5 z-40 flex flex-col gap-0.5"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setSearchOpen((v) => !v);
                      if (searchOpen) setSearchQuery('');
                    }}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-[14px] text-[13px] text-white hover:bg-surface-container-high text-left cursor-pointer"
                  >
                    <Search className="w-4 h-4 text-on-surface-variant" />
                    <span>{searchOpen ? 'Aramayı Kapat' : 'Sohbette Ara'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setMediaOpen(true);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-[14px] text-[13px] text-white hover:bg-surface-container-high text-left cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-on-surface-variant" />
                    <span>Ortak Medya</span>
                  </button>
                  {onChangeDisappearingTimer && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setTimerModalOpen(true);
                      }}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-[14px] text-[13px] text-white hover:bg-surface-container-high text-left cursor-pointer"
                    >
                      <Timer className="w-4 h-4 text-highlight-yellow" />
                      <span className="truncate">
                        Süreli: {formatDisappearingLabel(disappearingSeconds)}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      onNavigate('contact-profile', chat.contactSlug);
                    }}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-[14px] text-[13px] text-white hover:bg-surface-container-high text-left cursor-pointer"
                  >
                    <User className="w-4 h-4 text-on-surface-variant" />
                    <span>Kişi Bilgisi</span>
                  </button>
                  {onClearChat && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setClearConfirmOpen(true);
                      }}
                      className="flex items-center gap-2.5 px-3 py-2.5 rounded-[14px] text-[13px] text-primary hover:bg-surface-container-high text-left cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Sohbeti Temizle</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Collapsible In-Chat Search */}
        {searchOpen && (
          <div className="skynet-dropdown-in px-4 sm:px-6 pb-3 flex items-center gap-2">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && matchedIds.length > 0) {
                    e.preventDefault();
                    jumpToSearchMatch(e.shiftKey ? safeMatchIdx - 1 : safeMatchIdx + 1);
                  }
                }}
                placeholder="Mesajlarda ara..."
                className="w-full rounded-full bg-surface-container border border-outline-variant pl-10 pr-4 py-2 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
              />
            </div>
            {normalizedSearch && (
              <span className="text-[11px] text-on-surface-variant tabular-nums shrink-0 px-1">
                {matchedIds.length === 0 ? '0' : `${safeMatchIdx + 1}/${matchedIds.length}`}
              </span>
            )}
            {matchedIds.length > 0 && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => jumpToSearchMatch(safeMatchIdx - 1)}
                  aria-label="Önceki sonuç"
                  className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant text-white flex items-center justify-center hover:border-primary cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToSearchMatch(safeMatchIdx + 1)}
                  aria-label="Sonraki sonuç"
                  className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant text-white flex items-center justify-center hover:border-primary cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(false);
              }}
              aria-label="Aramayı kapat"
              className="w-8 h-8 rounded-full bg-surface-container text-on-surface-variant hover:text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Active Disappearing Messages Indicator */}
        {disappearingSeconds > 0 && (
          <div className="px-4 sm:px-6 py-1.5 bg-highlight-yellow/10 border-t border-highlight-yellow/25 flex items-center justify-center gap-1.5 text-[11px] text-highlight-yellow">
            <Timer className="w-3.5 h-3.5 shrink-0" />
            <span>Süreli mesajlar açık · Yeni mesajlar {formatDisappearingLabel(disappearingSeconds)} sonra kaybolur</span>
          </div>
        )}

        {/* Per-Chat Pinned Message Bar */}
        {pinnedMessage && (
          <div className="skynet-dropdown-in px-4 sm:px-6 py-2 bg-surface-container/80 border-t border-outline-variant flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => scrollToMessage(pinnedMessage.id)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5 text-highlight-yellow shrink-0" />
              <p className="text-[12px] text-on-surface-variant truncate">
                <span className="font-semibold text-white">{pinnedMessage.authorName}:</span>{' '}
                {pinnedMessage.text}
              </p>
            </button>
            {onPinMessage && (
              <button
                type="button"
                onClick={() => onPinMessage(chat.id, null)}
                aria-label="Sabitlemeyi kaldır"
                className="w-7 h-7 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white hover:bg-surface-container-high shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </header>

      {/* Scrollable Message Stream */}
      <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={listRef}
        onScroll={handleListScroll}
        className={`flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-4 sm:px-6 lg:px-10 py-5 flex flex-col gap-3 ${chatWallpaperClass}`}
      >
        <div className="max-w-3xl w-full mx-auto flex flex-col gap-3">
          {hasMoreMessages && onLoadMoreMessages && !normalizedSearch && (
            <div className="flex justify-center pb-1">
              <button
                type="button"
                onClick={onLoadMoreMessages}
                className="px-4 py-1.5 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-[12px] text-on-surface-variant hover:text-white transition-colors cursor-pointer"
              >
                Daha eski mesajları yükle
              </button>
            </div>
          )}
          {visibleMessages.length === 0 ? (
            <div className="py-16 flex flex-col items-center text-center gap-3">
              <span className="w-12 h-12 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant">
                <MessageCircle className="w-5 h-5" />
              </span>
              <p className="text-[14px] text-white font-medium">
                {normalizedSearch
                  ? 'Eşleşen mesaj bulunamadı.'
                  : `${chat.name} ile ilk mesajını yaz`}
              </p>
              <p className="text-[12px] text-on-surface-variant max-w-[260px]">
                {normalizedSearch
                  ? 'Farklı bir kelime ile tekrar aramayı dene.'
                  : 'Metin, fotoğraf, belge veya sesli mesaj gönderebilirsin.'}
              </p>
            </div>
          ) : (
            (() => {
              const unreadAnchorIdx =
                capturedUnreadRef.current > 0 && visibleMessages.length > 0
                  ? Math.max(0, visibleMessages.length - capturedUnreadRef.current)
                  : -1;
              return visibleMessages.map((msg, idx) => {
                const prevMsg = idx > 0 ? visibleMessages[idx - 1] : null;
                const showDateDivider =
                  Boolean(msg.createdAtMs) &&
                  (!prevMsg?.createdAtMs ||
                    !isSameCalendarDay(prevMsg.createdAtMs, msg.createdAtMs!));
                const showUnreadDivider =
                  idx === unreadAnchorIdx && msg.sender !== 'me';
                const dateLabel = msg.createdAtMs
                  ? getMessageDateLabel(msg.createdAtMs)
                  : '';
                const dividers = (showDateDivider || showUnreadDivider) ? (
                  <div className="flex flex-col gap-2.5 my-1">
                    {showDateDivider && dateLabel && (
                      <div className="flex justify-center">
                        <span className="px-3 py-1 rounded-full bg-surface-container/90 border border-outline-variant text-[11px] font-medium text-on-surface-variant">
                          {dateLabel}
                        </span>
                      </div>
                    )}
                    {showUnreadDivider && (
                      <div className="flex items-center gap-3 py-1">
                        <span className="flex-1 h-px bg-primary/40" />
                        <span className="text-[11px] font-semibold text-primary shrink-0">
                          Okunmamış mesajlar
                        </span>
                        <span className="flex-1 h-px bg-primary/40" />
                      </div>
                    )}
                  </div>
                ) : null;

              if (msg.type === 'system' || msg.sender === 'system') {
                const lowerText = (msg.text || '').toLowerCase();
                const isMissed =
                  lowerText.includes('cevapsız') ||
                  lowerText.includes('reddedilen') ||
                  lowerText.includes('yanıtsız');
                const isVideo = lowerText.includes('görüntülü');
                return (
                  <div key={msg.id} className="flex flex-col gap-2">
                    {dividers}
                    <div
                      id={`msg-${msg.id}`}
                      className="flex justify-center py-1"
                    >
                    <div
                      className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-[12px] ${
                        isMissed
                          ? 'bg-primary/10 border-primary/35 text-primary'
                          : 'bg-surface-container border-outline-variant text-on-surface-variant'
                      }`}
                    >
                      {isMissed ? (
                        <PhoneMissed className="w-3.5 h-3.5 shrink-0" />
                      ) : isVideo ? (
                        <Video className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <Phone className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{msg.text}</span>
                      {msg.time && (
                        <span className="text-[11px] opacity-70 tabular-nums">
                          · {msg.time}
                        </span>
                      )}
                    </div>
                  </div>
                  </div>
                );
              }

              const isMe = msg.sender === 'me';
              const isPinned = pinnedMessage?.id === msg.id;
              const isHighlighted = highlightedId === msg.id;
              const isBatchLoad = !hasInitialScrollRef.current && messages.length > 1;
              const shouldAnimate =
                animatedMsgIdsRef.current.has(msg.id) ||
                (!seenMsgIdsRef.current.has(msg.id) &&
                  !isBatchLoad &&
                  (hasInitialScrollRef.current || isMe));
              if (shouldAnimate) {
                animatedMsgIdsRef.current.add(msg.id);
              }

              return (
                <div key={msg.id} className="flex flex-col gap-2">
                  {dividers}
                  <SwipeToReplyBubble
                    disabled={editingId === msg.id}
                    onReply={() =>
                      setQuote({
                        messageId: msg.id,
                        author: isMe ? 'Sen' : chat.name,
                        text: getMessagePreview(msg),
                      })
                    }
                  >
                  <div
                    id={`msg-${msg.id}`}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setMenuMessage(msg);
                  }}
                  onDoubleClick={(e) => triggerQuickHeart(msg, e.target)}
                  onTouchStart={() => {
                    touchMovedRef.current = false;
                    startLongPress(msg);
                  }}
                  onTouchEnd={(e) => {
                    clearLongPress();
                    if (touchMovedRef.current) return;
                    const now = Date.now();
                    if (lastTapRef.current.msgId === msg.id && now - lastTapRef.current.at < 320) {
                      lastTapRef.current = { msgId: '', at: 0 };
                      triggerQuickHeart(msg, e.target);
                    } else {
                      lastTapRef.current = { msgId: msg.id, at: now };
                    }
                  }}
                  onTouchMove={() => {
                    touchMovedRef.current = true;
                    clearLongPress();
                  }}
                  className={`relative flex flex-col gap-1 group rounded-[22px] transition-all duration-200 ${
                    shouldAnimate ? (isMe ? 'skynet-msg-out' : 'skynet-msg-in') : ''
                  } ${
                    isMe ? 'items-end' : 'items-start'
                  } ${isHighlighted ? 'bg-primary/10 ring-1 ring-primary/40 p-1.5 -m-1.5' : ''}`}
                >
                  {heartBurstMsgId === msg.id && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center"
                    >
                      <Heart className="w-10 h-10 text-primary fill-primary drop-shadow-[0_4px_16px_rgba(255,0,102,0.65)] animate-ping" />
                    </span>
                  )}
                  <div
                    className={`flex items-end gap-2 max-w-[85%] sm:max-w-[70%] ${
                      isMe ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    {!isMe && (
                      <SafeImage
                        src={msg.authorAvatar || chat.avatar}
                        alt={chat.name}
                        fallbackLabel={chat.name}
                        className="w-7 h-7 rounded-full object-cover shrink-0 mb-0.5"
                      />
                    )}

                    {/* Message Body */}
                    {msg.type === 'voice' ? (
                      <div
                        className={`px-3.5 py-2.5 rounded-[20px] border ${
                          isMe
                            ? 'bg-primary text-white border-primary rounded-br-[6px]'
                            : 'bg-surface-container border-outline-variant text-white rounded-bl-[6px]'
                        }`}
                      >
                        <VoiceMessagePlayer
                          audioData={msg.audioData}
                          duration={msg.voiceDuration}
                          isMe={isMe}
                          onError={onShowToast}
                        />
                      </div>
                    ) : msg.type === 'layered-image' && msg.mediaUrl ? (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImage({
                            url: msg.mediaUrl!,
                            label: msg.mediaLabel || 'Paylaşılan fotoğraf',
                          })
                        }
                        className="relative pt-2 pr-2 pb-1 text-left cursor-pointer"
                      >
                        <div
                          aria-hidden="true"
                          className="absolute inset-x-1 top-1 bottom-2 rounded-[20px] bg-surface-container-high border border-outline-variant rotate-3"
                        />
                        <div className="relative w-56 sm:w-64 h-64 rounded-[20px] overflow-hidden border border-outline-variant -rotate-2 shadow-xl bg-surface-container">
                          <SafeImage
                            src={msg.mediaUrl}
                            alt={msg.mediaLabel || 'Paylaşılan fotoğraf'}
                            fallbackLabel="F"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      </button>
                    ) : msg.type === 'image' && msg.mediaUrls && msg.mediaUrls.length > 1 ? (
                      <div className="flex flex-col gap-1.5">
                        <MediaAlbumBubble
                          urls={msg.mediaUrls}
                          label={msg.mediaLabel}
                        />
                        {msg.text && (
                          <p
                            className={`px-3.5 py-2 rounded-[16px] text-[13px] leading-[19px] whitespace-pre-wrap break-words border max-w-[260px] ${
                              isMe
                                ? 'bg-primary text-white border-primary'
                                : 'bg-surface-container border-outline-variant text-white'
                            }`}
                          >
                            <RichMessageText
                              text={msg.text}
                              query={searchQuery}
                              isMe={isMe}
                              enableMentions
                              myHandle={currentHandle}
                              onMentionClick={onMentionClick}
                            />
                          </p>
                        )}
                      </div>
                    ) : msg.type === 'image' && msg.mediaUrl ? (
                      <div className={`w-56 sm:w-64 rounded-[20px] overflow-hidden border ${
                        isMe ? 'border-primary/60 bg-primary' : 'border-outline-variant bg-surface-container'
                      }`}>
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewImage({
                              url: msg.mediaUrl!,
                              label: msg.mediaLabel || 'Fotoğraf',
                            })
                          }
                          className="w-full block hover:opacity-95 transition-opacity cursor-pointer"
                        >
                          <SafeImage
                            src={msg.mediaUrl}
                            alt={msg.mediaLabel || 'Fotoğraf'}
                            fallbackLabel="F"
                            className="w-full h-52 object-cover"
                          />
                        </button>
                        {msg.text && (
                          <p className="px-3.5 py-2 text-[13px] leading-[19px] text-white whitespace-pre-wrap break-words">
                            <RichMessageText
                              text={msg.text}
                              query={searchQuery}
                              isMe={isMe}
                              enableMentions
                              myHandle={currentHandle}
                              onMentionClick={onMentionClick}
                            />
                          </p>
                        )}
                      </div>
                    ) : msg.type === 'document' ? (
                      <button
                        type="button"
                        onClick={() => downloadDocument(msg.docName, msg.docData, onShowToast)}
                        className={`flex items-center gap-3 px-4 py-3 rounded-[20px] border text-left transition-transform active:scale-[0.98] cursor-pointer max-w-[270px] ${
                          isMe
                            ? 'bg-primary text-white border-primary rounded-br-[6px] hover:bg-primary-hover'
                            : 'bg-surface-container border-outline-variant text-white rounded-bl-[6px] hover:border-primary/60'
                        }`}
                      >
                        <span className="w-10 h-10 rounded-[12px] bg-black/20 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium truncate">
                            <HighlightText text={msg.docName || 'Belge'} query={searchQuery} />
                          </p>
                          <p className="text-[11px] opacity-80">
                            {msg.docSize || 'Dosya'} · İndir
                          </p>
                        </div>
                        <Download className="w-4 h-4 shrink-0 opacity-85" />
                      </button>
                    ) : msg.type === 'location' ? (() => {
                      const mapUrl = buildLocationMapUrl(msg.locationSubtitle);
                      const cardBody = (
                        <div className="w-56 rounded-[20px] overflow-hidden bg-surface-container border border-outline-variant hover:border-primary/60 transition-colors">
                          <div className="h-24 bg-gradient-to-br from-[#1B1E26] via-[#2B0A18] to-[#0D0F14] flex items-center justify-center">
                            <span className="w-11 h-11 rounded-full bg-primary/20 border border-primary flex items-center justify-center text-primary">
                              <MapPin className="w-5 h-5" />
                            </span>
                          </div>
                          <div className="p-3 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold text-white truncate">
                                <HighlightText text={msg.locationTitle || 'Paylaşılan Konum'} query={searchQuery} />
                              </p>
                              <p className="text-[11px] text-on-surface-variant truncate">
                                {msg.locationSubtitle}
                              </p>
                            </div>
                            {mapUrl && (
                              <ExternalLink className="w-4 h-4 text-primary shrink-0" />
                            )}
                          </div>
                        </div>
                      );
                      return mapUrl ? (
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          {cardBody}
                        </a>
                      ) : (
                        cardBody
                      );
                    })() : (
                      <div
                        className={`px-4 py-2.5 rounded-[20px] text-[14px] leading-[20px] border ${
                          isMe
                            ? 'bg-primary text-white border-primary rounded-br-[6px]'
                            : 'bg-surface-container border-outline-variant text-white rounded-bl-[6px]'
                        }`}
                      >
                        {msg.forwarded && (
                          <p
                            className={`mb-1 flex items-center gap-1 text-[11px] italic ${
                              isMe ? 'text-white/80' : 'text-on-surface-variant'
                            }`}
                          >
                            <Forward className="w-3 h-3 shrink-0" />
                            <span>
                              {msg.forwardedFrom ? `İletildi · ${msg.forwardedFrom}` : 'İletildi'}
                            </span>
                          </p>
                        )}
                        {msg.quote && (
                          <button
                            type="button"
                            onClick={() => scrollToMessage(msg.quote?.messageId)}
                            className={`w-full text-left mb-2 px-3 py-1.5 rounded-[10px] text-[12px] transition-opacity hover:opacity-90 cursor-pointer border-l-2 ${
                              isMe
                                ? 'bg-black/20 text-white/90 border-white/60'
                                : 'bg-surface-container-high text-on-surface-variant border-primary'
                            }`}
                          >
                            <span className="block font-semibold text-[11px]">
                              {msg.quote.author}
                            </span>
                            <span className="line-clamp-1">{msg.quote.text}</span>
                          </button>
                        )}
                        {editingId === msg.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const cleaned = editingText.trim();
                              if (cleaned && onEditMessage) {
                                onEditMessage(chat.id, msg.id, cleaned);
                              }
                              setEditingId(null);
                              setEditingText('');
                            }}
                            className="flex items-center gap-2 min-w-[200px]"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  setEditingId(null);
                                  setEditingText('');
                                }
                              }}
                              className="flex-1 rounded-[10px] bg-black/25 border border-white/25 px-2.5 py-1 text-[13px] text-white focus:outline-none"
                            />
                            <button
                              type="submit"
                              aria-label="Kaydet"
                              className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="İptal"
                              onClick={() => {
                                setEditingId(null);
                                setEditingText('');
                              }}
                              className="w-7 h-7 rounded-full bg-black/20 hover:bg-black/35 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </form>
                        ) : (
                          <>
                            <p className="whitespace-pre-wrap break-words">
                              <RichMessageText
                                text={msg.text || ''}
                                query={searchQuery}
                                isMe={isMe}
                                enableMentions
                                myHandle={currentHandle}
                                onMentionClick={onMentionClick}
                              />
                            </p>
                            <LinkPreviewCard text={msg.text} isMe={isMe} />
                          </>
                        )}
                      </div>
                    )}

                    {/* Subtle Menu Button on Hover / Focus */}
                    <button
                      type="button"
                      onClick={() => setMenuMessage(msg)}
                      aria-label="Mesaj işlemleri"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-on-surface-variant/60 hover:text-white hover:bg-surface-container opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 mb-0.5 cursor-pointer"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Emoji Reactions Pills */}
                  {msg.reactions &&
                    Object.entries(msg.reactions).some(([, count]) => count > 0) && (
                      <div
                        className={`flex flex-wrap items-center gap-1 px-1 ${
                          isMe ? 'justify-end pr-9' : 'justify-start pl-9'
                        }`}
                      >
                        {Object.entries(msg.reactions)
                          .filter(([, count]) => count > 0)
                          .map(([emoji, count]) => {
                            const mine = msg.myReactions?.includes(emoji);
                            return (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => setReactionDetailMessage(msg)}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] border transition-colors cursor-pointer ${
                                  mine
                                    ? 'bg-primary/20 border-primary text-white'
                                    : 'bg-surface-container border-outline-variant text-on-surface-variant hover:border-outline'
                                }`}
                              >
                                <span>{emoji}</span>
                                {count > 1 && (
                                  <span className="tabular-nums text-[11px]">{count}</span>
                                )}
                              </button>
                            );
                          })}
                      </div>
                    )}

                  {/* Clean Metadata Line */}
                  <div
                    className={`flex items-center gap-1.5 px-1 text-[11px] text-on-surface-variant ${
                      isMe ? 'pr-9' : 'pl-9'
                    }`}
                  >
                    {isPinned && <Pin className="w-3 h-3 text-highlight-yellow" />}
                    {starredMessageIds?.has(msg.id) && (
                      <Star className="w-3 h-3 text-highlight-yellow fill-highlight-yellow" aria-label="Yıldızlı mesaj" />
                    )}
                    {Boolean(msg.expiresAtMs && msg.expiresAtMs > 0) && (
                      <Clock className="w-3 h-3 text-highlight-yellow/80" aria-label="Süreli mesaj" />
                    )}
                    <span className="tabular-nums">
                      {msg.time}
                      {msg.edited ? ' · düzenlendi' : ''}
                    </span>
                    {isMe && (
                      msg.pendingOffline ? (
                        <span
                          className="inline-flex items-center gap-1 text-highlight-yellow"
                          aria-label="Çevrimdışı sırada"
                          title="Bağlantı gelince otomatik gönderilecek"
                        >
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          <span>Sırada</span>
                        </span>
                      ) : !msg.createdAtMs ? (
                        <Check
                          className="w-3.5 h-3.5 text-on-surface-variant"
                          aria-label="Gönderiliyor"
                        />
                      ) : readReceiptsEnabled &&
                        peerLastReadMs > 0 &&
                        peerLastReadMs >= msg.createdAtMs ? (
                        <CheckCheck
                          className="w-4 h-4 text-primary"
                          strokeWidth={2.25}
                          aria-label="Okundu"
                        />
                      ) : (
                        <CheckCheck
                          className="w-4 h-4 text-on-surface-variant"
                          aria-label="İletildi"
                        />
                      )
                    )}
                  </div>
                </div>
                </SwipeToReplyBubble>
                </div>
              );
            });
            })()
          )}

          {peerTyping && (
            <div className="skynet-msg-in flex items-center gap-2 pt-1">
              <SafeImage
                src={chat.avatar}
                alt={chat.name}
                fallbackLabel={chat.name}
                className="w-7 h-7 rounded-full object-cover"
              />
              <div className="px-4 py-3 rounded-[20px] rounded-bl-[6px] bg-surface-container border border-outline-variant flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-on-surface-variant animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-on-surface-variant animate-bounce [animation-delay:120ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-on-surface-variant animate-bounce [animation-delay:240ms]" />
              </div>
            </div>
          )}
        </div>
      </div>

      {showScrollDown && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="En alta in"
          className="skynet-send-pop absolute bottom-4 right-4 sm:right-8 z-20 inline-flex items-center justify-center min-w-[42px] h-[42px] px-2.5 rounded-full bg-surface-container-high/95 border border-outline-variant hover:border-primary text-white shadow-xl backdrop-blur-md cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" />
          {unreadBelowCount > 0 && (
            <span className="absolute -top-1.5 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center tabular-nums shadow">
              {unreadBelowCount > 99 ? '99+' : unreadBelowCount}
            </span>
          )}
        </button>
      )}
      </div>

      {/* Bottom Composer */}
      <div className="shrink-0 z-20 bg-surface-elevated border-t border-outline-variant px-3 sm:px-6 lg:px-10 py-3">
        <div className="max-w-3xl mx-auto flex flex-col gap-2">
          {isBlocked ? (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-[20px] bg-surface-container border border-primary/40">
              <div className="flex items-center gap-2.5 min-w-0">
                <Ban className="w-4 h-4 text-primary shrink-0" />
                <p className="text-[13px] text-white truncate">
                  Bu kişiyi engelledin. Mesaj gönderemezsin.
                </p>
              </div>
              {onUnblock && (
                <button
                  type="button"
                  onClick={onUnblock}
                  className="px-3.5 py-1.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Engeli Kaldır
                </button>
              )}
            </div>
          ) : (
          <>
          {quote && (
            <div className="skynet-dropdown-in flex items-center justify-between gap-3 px-3.5 py-2 rounded-[14px] bg-surface-container border border-outline-variant">
              <div className="min-w-0">
                <span className="block text-[11px] font-semibold text-primary">
                  {quote.author} yanıtlanıyor
                </span>
                <p className="text-[12px] text-on-surface-variant truncate">
                  {quote.text}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuote(null)}
                aria-label="Alıntıyı kapat"
                className="w-7 h-7 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {trayOpen && (
            <div className="skynet-dropdown-in grid grid-cols-3 gap-2 p-2.5 rounded-[20px] bg-surface-container border border-outline-variant">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex flex-col items-center gap-1.5 py-2.5 rounded-[14px] hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                  <ImageIcon className="w-5 h-5" />
                </span>
                <span className="text-[12px] text-white">Fotoğraf</span>
              </button>
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="flex flex-col items-center gap-1.5 py-2.5 rounded-[14px] hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </span>
                <span className="text-[12px] text-white">Belge</span>
              </button>
              <button
                type="button"
                onClick={sendLocation}
                className="flex flex-col items-center gap-1.5 py-2.5 rounded-[14px] hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="w-10 h-10 rounded-full bg-status-connected/15 text-status-connected flex items-center justify-center">
                  <MapPin className="w-5 h-5" />
                </span>
                <span className="text-[12px] text-white">Konum</span>
              </button>
            </div>
          )}

          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handlePhotoFile}
            className="hidden"
          />
          <input
            ref={docInputRef}
            type="file"
            onChange={handleDocFile}
            className="hidden"
          />

          {pendingVoice ? (
            <div className="skynet-dropdown-in flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancelRecording}
                aria-label="Kaydı sil"
                className="w-11 h-11 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
              >
                <Trash2 className="w-[18px] h-[18px]" />
              </button>
              <div className="flex-1 min-w-0 rounded-[22px] bg-surface-container border border-primary/40 px-3 py-1.5 overflow-x-auto no-scrollbar">
                <VoiceMessagePlayer
                  audioData={pendingVoice.audioData}
                  duration={pendingVoice.duration}
                  isMe={false}
                  onError={onShowToast}
                />
              </div>
              <button
                type="button"
                onClick={handleSendPendingVoice}
                aria-label="Sesli mesajı gönder"
                className="w-11 h-11 rounded-full bg-primary hover:bg-primary-hover text-white flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
              >
                <Send className="w-[18px] h-[18px]" />
              </button>
            </div>
          ) : isRecording ? (
            <div className="skynet-dropdown-in flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleCancelRecording}
                aria-label="Kaydı iptal et"
                className="w-11 h-11 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
              >
                <Trash2 className="w-[18px] h-[18px]" />
              </button>
              <div className="flex-1 h-11 rounded-full bg-surface-container border border-primary/50 px-4 flex items-center justify-between">
                <span className="flex items-center gap-2.5 text-[13px] font-medium text-white">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse" />
                  <span>
                    {recordingSeconds >= MAX_VOICE_SECONDS
                      ? 'Maks. süre doldu'
                      : 'Ses kaydediliyor'}
                  </span>
                </span>
                <span className="text-[13px] text-primary font-semibold tabular-nums">
                  {Math.floor(recordingSeconds / 60)}:
                  {String(recordingSeconds % 60).padStart(2, '0')} / 0:{MAX_VOICE_SECONDS}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleStopToPreview()}
                aria-label="Durdur ve önizle"
                title="Durdur ve önizle"
                className="w-11 h-11 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-white flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => void handleSendRecording()}
                aria-label="Sesli mesajı gönder"
                className="w-11 h-11 rounded-full bg-primary hover:bg-primary-hover text-white flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
              >
                <Send className="w-[18px] h-[18px]" />
              </button>
            </div>
          ) : (
            <div className="relative">
              {activeMentionToken && mentionMatches.length > 0 && !emojiOpen && (
                <MentionAutocomplete
                  query={activeMentionToken.query}
                  users={cloudUsers}
                  currentUid={currentUid}
                  activeIndex={Math.min(mentionIdx, mentionMatches.length - 1)}
                  onHoverIndex={setMentionIdx}
                  onSelect={insertMentionUser}
                  onClose={() => setMentionDismissedToken(mentionTokenKey)}
                />
              )}
              {emojiOpen && (
                <EmojiPickerPopover
                  onClose={() => setEmojiOpen(false)}
                  onSelect={(emoji) => {
                    const next = text + emoji;
                    setText(next);
                    setCursorPos(next.length);
                    setDraft(draftKey, next);
                    onDraftChange?.(draftKey, next);
                    notifyTyping(next);
                    textareaRef.current?.focus();
                  }}
                />
              )}
              <form onSubmit={submitText} className="flex items-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEmojiOpen(false);
                    setTrayOpen((v) => !v);
                  }}
                  aria-label="Ekler"
                  className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                    trayOpen
                      ? 'bg-primary text-white rotate-45'
                      : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white'
                  }`}
                >
                  <Plus className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTrayOpen(false);
                    setEmojiOpen((v) => !v);
                  }}
                  aria-label="Emoji seç"
                  className={`w-10 h-11 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                    emojiOpen
                      ? 'bg-primary/20 text-primary border border-primary/50'
                      : 'bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white'
                  }`}
                >
                  <Smile className="w-5 h-5" />
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={text}
                  onChange={(e) => {
                    const val = e.target.value;
                    setText(val);
                    setCursorPos(e.target.selectionStart ?? val.length);
                    setMentionDismissedToken(null);
                    setDraft(draftKey, val);
                    onDraftChange?.(draftKey, val);
                    notifyTyping(val);
                  }}
                  onClick={(e) => setCursorPos(e.currentTarget.selectionStart ?? text.length)}
                  onKeyUp={(e) => setCursorPos(e.currentTarget.selectionStart ?? text.length)}
                  onBlur={emitTypingStop}
                  onKeyDown={(e) => {
                    if (activeMentionToken && mentionMatches.length > 0 && !emojiOpen) {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setMentionIdx((i) => (i + 1) % mentionMatches.length);
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setMentionIdx((i) => (i - 1 + mentionMatches.length) % mentionMatches.length);
                        return;
                      }
                      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
                        e.preventDefault();
                        const chosen = mentionMatches[Math.min(mentionIdx, mentionMatches.length - 1)];
                        if (chosen) insertMentionUser(chosen);
                        return;
                      }
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        setMentionDismissedToken(mentionTokenKey);
                        return;
                      }
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      submitText();
                    }
                  }}
                  placeholder="Mesaj yaz... (@etiketle)"
                  className="flex-1 max-h-[120px] resize-none overflow-y-auto no-scrollbar rounded-[22px] bg-surface-container border border-outline-variant px-4 py-3 text-[14px] leading-[20px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />

                {text.trim() ? (
                  <button
                    key="send"
                    type="submit"
                    aria-label="Gönder"
                    className="skynet-send-pop w-11 h-11 rounded-full bg-primary hover:bg-primary-hover text-white flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
                  >
                    <Send className="w-[18px] h-[18px]" />
                  </button>
                ) : (
                  <button
                    key="mic"
                    type="button"
                    onClick={() => void startRecording()}
                    aria-label="Sesli mesaj kaydet"
                    className="skynet-send-pop w-11 h-11 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white hover:border-primary flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer"
                  >
                    <Mic className="w-[18px] h-[18px]" />
                  </button>
                )}
              </form>
            </div>
          )}
          </>
          )}
        </div>
      </div>

      {/* Action Sheet */}
      {menuMessage && (
        <MessageActionSheet
          message={menuMessage}
          isPinned={pinnedMessage?.id === menuMessage.id}
          isStarred={Boolean(starredMessageIds?.has(menuMessage.id))}
          canEdit={menuMessage.sender === 'me' && menuMessage.type === 'text' && Boolean(onEditMessage)}
          canDelete={Boolean(onDeleteMessage || onDeleteMessageForMe)}
          onClose={() => setMenuMessage(null)}
          onReact={(emoji) => onToggleEmojiReaction?.(chat.id, menuMessage.id, emoji)}
          onReply={() =>
            setQuote({
              messageId: menuMessage.id,
              author: menuMessage.sender === 'me' ? 'Sen' : chat.name,
              text: getMessagePreview(menuMessage),
            })
          }
          onPinToggle={() => {
            if (!onPinMessage) return;
            if (pinnedMessage?.id === menuMessage.id) {
              onPinMessage(chat.id, null);
            } else {
              onPinMessage(chat.id, {
                id: menuMessage.id,
                text: getMessagePreview(menuMessage).slice(0, 180),
                authorName: menuMessage.sender === 'me' ? 'Sen' : chat.name,
              });
            }
          }}
          onToggleStar={
            onToggleStarMessage
              ? () => onToggleStarMessage(menuMessage, chat.name)
              : undefined
          }
          onForward={
            onForwardMessage
              ? () => onForwardMessage(menuMessage, menuMessage.sender === 'me' ? 'Sen' : chat.name)
              : undefined
          }
          onCopy={() => void handleCopyMessage(menuMessage)}
          onEdit={() => {
            setEditingId(menuMessage.id);
            setEditingText(menuMessage.text || '');
          }}
          onViewReactions={() => setReactionDetailMessage(menuMessage)}
          onRequestDelete={() => setDeleteTarget(menuMessage)}
        />
      )}

      {/* Reaction Details Modal */}
      {reactionDetailMessage && (
        <ReactionDetailsModal
          message={
            messages.find((m) => m.id === reactionDetailMessage.id) ||
            reactionDetailMessage
          }
          users={cloudUsers}
          currentUid={currentUid}
          currentName={currentName}
          currentAvatar={currentAvatar}
          onToggleReaction={(emoji) =>
            onToggleEmojiReaction?.(chat.id, reactionDetailMessage.id, emoji)
          }
          onOpenProfile={(uid) => onNavigate('contact-profile', uid)}
          onClose={() => setReactionDetailMessage(null)}
        />
      )}

      {/* Shared Media Gallery Modal */}
      {mediaOpen && (
        <SharedMediaModal
          title={chat.name}
          messages={messages}
          onClose={() => setMediaOpen(false)}
          onPreviewImage={(url, label) => {
            setMediaOpen(false);
            setPreviewImage({ url, label });
          }}
          onShowToast={onShowToast}
        />
      )}

      {/* Disappearing Message Timer Modal */}
      {timerModalOpen && onChangeDisappearingTimer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Süreli Mesajlar"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTimerModalOpen(false);
          }}
          className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="skynet-sheet-up w-full max-w-[360px] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Timer className="w-5 h-5 text-highlight-yellow" />
                <h2 className="text-[16px] font-semibold text-white">Süreli Mesajlar</h2>
              </div>
              <button
                type="button"
                onClick={() => setTimerModalOpen(false)}
                aria-label="Kapat"
                className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-[12px] text-on-surface-variant leading-relaxed">
              Açık olduğunda bu sohbette gönderilen yeni mesajlar seçilen süre sonunda otomatik olarak kaybolur.
            </p>
            <div className="flex flex-col gap-2">
              {DISAPPEARING_OPTIONS.map((opt) => {
                const active = disappearingSeconds === opt.seconds;
                return (
                  <button
                    key={opt.seconds}
                    type="button"
                    onClick={() => {
                      onChangeDisappearingTimer(chat.id, opt.seconds);
                      setTimerModalOpen(false);
                    }}
                    className={`flex items-center justify-between px-4 py-3 rounded-[16px] border text-[13px] font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary/15 border-primary text-white'
                        : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <Check className="w-4 h-4 text-primary" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <DeleteConfirmModal
          previewText={getMessagePreview(deleteTarget)}
          canDeleteForEveryone={deleteTarget.sender === 'me' && Boolean(onDeleteMessage)}
          onCancel={() => setDeleteTarget(null)}
          onDeleteForMe={() => {
            onDeleteMessageForMe?.(chat.id, deleteTarget.id);
            setDeleteTarget(null);
          }}
          onDeleteForEveryone={() => {
            onDeleteMessage?.(chat.id, deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
      )}

      {/* Clear Chat Confirmation */}
      {clearConfirmOpen && onClearChat && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Sohbeti Temizle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setClearConfirmOpen(false);
          }}
          className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="skynet-modal-in w-full max-w-[340px] rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-4 text-center">
            <h2 className="text-[17px] font-semibold text-white">
              Sohbeti temizlemek istiyor musun?
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              Mevcut mesajlar yalnızca senin görünümünden gizlenir.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setClearConfirmOpen(false)}
                className="py-2.5 rounded-full bg-surface-container border border-outline-variant text-white text-[13px] font-medium cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  setClearConfirmOpen(false);
                  onClearChat(chat.id);
                }}
                className="py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
              >
                Temizle
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {previewImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Görsel Önizleme"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewImage(null);
          }}
          className="skynet-backdrop-in fixed inset-0 z-[70] bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4 gap-4"
        >
          <div className="w-full max-w-3xl flex items-center justify-between gap-3">
            <p className="text-[13px] text-white/90 truncate">{previewImage.label}</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadDocument(previewImage.label, previewImage.url, onShowToast)}
                aria-label="Görseli indir"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Kapat"
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <img
            src={previewImage.url}
            alt={previewImage.label}
            className="skynet-modal-in max-w-full max-h-[80dvh] rounded-[16px] object-contain border border-white/10"
          />
        </div>
      )}

      {/* Photo Preview & Caption Modal */}
      {pendingImages.length > 0 && (
        <ImageCaptionModal
          images={pendingImages}
          onRemoveImage={(idx) => {
            setPendingImages((prev) => prev.filter((_, i) => i !== idx));
            setPendingImageLabels((prev) => prev.filter((_, i) => i !== idx));
          }}
          onCancel={() => {
            setPendingImages([]);
            setPendingImageLabels([]);
          }}
          onSend={handleSendPendingImages}
        />
      )}
    </div>
  );
}
