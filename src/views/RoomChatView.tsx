import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  BarChart3,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Clock,
  Copy,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Forward,
  Hash,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Link2,
  LogOut,
  MapPin,
  Megaphone,
  Mic,
  MoreHorizontal,
  Pencil,
  Pin,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Send,
  Settings,
  Shield,
  Smile,
  Square,
  Star,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  ChatMessage,
  MessageQuote,
  PinnedMessageSummary,
  Room,
  RoomIconKey,
  RoomJoinRequest,
  RoomMemberRead,
  RoomModLog,
  RouteName,
} from '../types';
import type { CloudDirectoryUser } from '../components/modals/NewChatModal';
import { EmojiPickerPopover } from '../components/EmojiPickerPopover';
import { HighlightText } from '../components/HighlightText';
import { LinkPreviewCard } from '../components/LinkPreviewCard';
import {
  MentionAutocomplete,
  getFilteredMentionUsers,
} from '../components/MentionAutocomplete';
import { MediaAlbumBubble } from '../components/MediaAlbumBubble';
import { RichMessageText } from '../components/RichMessageText';
import { SwipeToReplyBubble } from '../components/SwipeToReplyBubble';
import { DeleteConfirmModal, MessageActionSheet } from '../components/MessageActionSheet';
import { InviteMembersModal } from '../components/modals/InviteMembersModal';
import { ImageCaptionModal } from '../components/modals/ImageCaptionModal';
import { ReactionDetailsModal } from '../components/modals/ReactionDetailsModal';
import { RoomReadersModal } from '../components/modals/RoomReadersModal';
import { SharedMediaModal } from '../components/modals/SharedMediaModal';
import { RoomIcon, SafeImage } from '../components/SkyNetLogo';
import { VoiceMessagePlayer } from '../components/VoiceMessagePlayer';
import {
  buildLocationMapUrl,
  getMentionQueryAtCursor,
  getMessageDateLabel,
  getRoomMessageReaders,
  isPeerBlocked,
  isSameCalendarDay,
} from '../utils/chatLogic';
import { getDraft, setDraft, type RoomNotifyMode } from '../utils/preferences';
import {
  MAX_DOC_BYTES,
  MAX_DOC_DATA_CHARS,
  downloadDocument,
  readFileAsDataUrl,
} from '../utils/files';
import { compressImageForChat } from '../utils/image';
import { MAX_VOICE_SECONDS, useVoiceRecorder } from '../utils/voice';

const ROOM_ICON_OPTIONS: { key: RoomIconKey; label: string }[] = [
  { key: 'hash', label: '#' },
  { key: 'forum', label: 'Sohbet' },
  { key: 'music_note', label: 'Müzik' },
  { key: 'sports_esports', label: 'Oyun' },
  { key: 'palette', label: 'Sanat' },
  { key: 'code', label: 'Kod' },
  { key: 'local_cafe', label: 'Kafe' },
];

function copyTextWithFallback(
  value: string,
  successMsg: string,
  onShowToast: (msg: string) => void
) {
  const execFallback = () => {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(textarea);
      onShowToast(ok ? successMsg : value);
    } catch {
      onShowToast(value);
    }
  };
  if (navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(value).then(() => onShowToast(successMsg)).catch(execFallback);
  } else {
    execFallback();
  }
}

interface RoomChatViewProps {
  room: Room;
  messages: ChatMessage[];
  cloudUsers?: CloudDirectoryUser[];
  currentUid?: string | null;
  isOwner?: boolean;
  muted?: boolean;
  onToggleMute?: () => void;
  notifyMode?: RoomNotifyMode;
  onChangeNotifyMode?: (mode: RoomNotifyMode) => void;
  onUpdateRoom?: (
    roomId: string,
    patch: {
      tag?: string;
      description?: string;
      icon?: RoomIconKey;
      privacy?: 'public' | 'private';
      requireApproval?: boolean;
      rules?: string;
      announcement?: string;
      slowModeSeconds?: number;
    }
  ) => void;
  onDeleteRoom?: (roomId: string) => void;
  hasMoreMessages?: boolean;
  onLoadMoreMessages?: () => void;
  blockedUsers?: string[];
  onBack: () => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
  onSendMessage: (roomId: string, msg: ChatMessage) => void;
  onToggleEmojiReaction?: (roomId: string, msgId: string, emoji: string) => void;
  onEditMessage?: (roomId: string, msgId: string, newText: string) => void;
  onDeleteMessage?: (roomId: string, msgId: string) => void;
  onDeleteMessageForMe?: (roomId: string, msgId: string) => void;
  onPinMessage?: (roomId: string, pinned: PinnedMessageSummary | null, removeId?: string) => void;
  onVotePoll: (roomId: string, msgId: string, optionIndex: number) => void;
  onOpenPollModal: () => void;
  onInviteMember?: (roomId: string, member: CloudDirectoryUser) => void;
  onBulkInviteMembers?: (roomId: string, memberUids: string[]) => void;
  onLeaveRoom: (roomId: string) => void;
  onShowToast: (msg: string) => void;
  roomInvitesEnabled?: boolean;
  disableAutoReply?: boolean;
  typingUsers?: { uid: string; name: string; avatar: string }[];
  onTypingChange?: (isTyping: boolean) => void;
  onRemoveMember?: (roomId: string, memberUid: string) => void;
  onRegenerateInviteCode?: (roomId: string) => Promise<void> | void;
  onToggleModerator?: (roomId: string, memberUid: string) => void;
  onTransferOwnership?: (roomId: string, newOwnerUid: string) => void;
  onForwardMessage?: (msg: ChatMessage, sourceLabel: string) => void;
  starredMessageIds?: Set<string>;
  onToggleStarMessage?: (msg: ChatMessage, sourceLabel: string) => void;
  chatWallpaperClass?: string;
  onDraftChange?: (key: string, value: string) => void;
  currentHandle?: string;
  currentUser?: { uid: string; name: string; handle: string; avatar: string };
  initialUnreadCount?: number;
  onBanMember?: (roomId: string, memberUid: string) => void;
  onUnbanMember?: (roomId: string, memberUid: string) => void;
  onToggleMuteMember?: (roomId: string, memberUid: string) => void;
  modLogs?: RoomModLog[];
  roomMembers?: RoomMemberRead[];
  joinRequests?: RoomJoinRequest[];
  onApproveJoinRequest?: (req: RoomJoinRequest) => void;
  onRejectJoinRequest?: (reqUid: string) => void;
}

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getMessagePreview(msg: ChatMessage): string {
  return (
    msg.pollQuestion ||
    msg.text ||
    msg.docName ||
    msg.locationTitle ||
    (msg.type === 'voice' ? 'Sesli mesaj' : 'Fotoğraf')
  );
}

export function RoomChatView({
  room,
  messages,
  cloudUsers = [],
  currentUid,
  isOwner = false,
  muted = false,
  onToggleMute,
  notifyMode,
  onChangeNotifyMode,
  onUpdateRoom,
  onDeleteRoom,
  hasMoreMessages = false,
  onLoadMoreMessages,
  blockedUsers = [],
  onBack,
  onNavigate,
  onSendMessage,
  onToggleEmojiReaction,
  onEditMessage,
  onDeleteMessage,
  onDeleteMessageForMe,
  onPinMessage,
  onVotePoll,
  onOpenPollModal,
  onInviteMember,
  onBulkInviteMembers,
  onLeaveRoom,
  onShowToast,
  roomInvitesEnabled = true,
  typingUsers = [],
  onTypingChange,
  onRemoveMember,
  onRegenerateInviteCode,
  onToggleModerator,
  onTransferOwnership,
  onForwardMessage,
  starredMessageIds,
  onToggleStarMessage,
  chatWallpaperClass = 'chat-wallpaper-night',
  onDraftChange,
  currentHandle,
  currentUser,
  initialUnreadCount = 0,
  onBanMember,
  onUnbanMember,
  onToggleMuteMember,
  modLogs = [],
  roomMembers = [],
  joinRequests = [],
  onApproveJoinRequest,
  onRejectJoinRequest,
}: RoomChatViewProps) {
  const draftKey = `room:${room.id}`;
  const capturedUnreadRef = useRef<number>(initialUnreadCount);
  const [text, setText] = useState(() => getDraft(draftKey));
  const [quote, setQuote] = useState<MessageQuote | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchIdx, setSearchMatchIdx] = useState(0);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [rotatingCode, setRotatingCode] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pendingVoice, setPendingVoice] = useState<{ audioData: string; duration: string } | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoTab, setInfoTab] = useState<'info' | 'members'>('info');
  const [memberFilter, setMemberFilter] = useState<'all' | 'online' | 'invite'>('all');
  const [invitedUids, setInvitedUids] = useState<string[]>([]);
  const [editingRoom, setEditingRoom] = useState(false);
  const [draftTag, setDraftTag] = useState(room.tag);
  const [draftDesc, setDraftDesc] = useState(room.description);
  const [draftIcon, setDraftIcon] = useState<RoomIconKey>(room.icon);
  const [draftPrivacy, setDraftPrivacy] = useState<'public' | 'private'>(room.privacy);
  const [draftRequireApproval, setDraftRequireApproval] = useState<boolean>(Boolean(room.requireApproval));
  const [draftRules, setDraftRules] = useState(room.rules ?? '');
  const [draftAnnouncement, setDraftAnnouncement] = useState(room.announcement ?? '');
  const [draftSlowMode, setDraftSlowMode] = useState<number>(room.slowModeSeconds ?? 0);
  const [announcementDismissed, setAnnouncementDismissed] = useState(false);
  const [slowModeLeft, setSlowModeLeft] = useState(0);
  const [transferConfirmUid, setTransferConfirmUid] = useState<string | null>(null);
  const [deleteRoomConfirmOpen, setDeleteRoomConfirmOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [menuMessage, setMenuMessage] = useState<ChatMessage | null>(null);
  const [reactionDetailMessage, setReactionDetailMessage] = useState<ChatMessage | null>(null);
  const [readersModalMessage, setReadersModalMessage] = useState<ChatMessage | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatMessage | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState<{ url: string; label: string } | null>(null);
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [pendingImageLabels, setPendingImageLabels] = useState<string[]>([]);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const [unreadBelowCount, setUnreadBelowCount] = useState(0);
  const [modLogsOpen, setModLogsOpen] = useState(false);
  const [joinRequestsOpen, setJoinRequestsOpen] = useState(true);

  useEffect(() => {
    capturedUnreadRef.current = initialUnreadCount;
    setText(getDraft(`room:${room.id}`));
    setPendingVoice(null);
    setPendingImages([]);
    setPendingImageLabels([]);
    setShowScrollDown(false);
    setUnreadBelowCount(0);
    setModLogsOpen(false);
    setEmojiOpen(false);
    setTransferConfirmUid(null);
    setAnnouncementDismissed(false);
    setSlowModeLeft(0);
  }, [room.id]);

  useEffect(() => {
    setAnnouncementDismissed(false);
  }, [room.announcement]);

  useEffect(() => {
    if (editingRoom) return;
    setDraftTag(room.tag);
    setDraftDesc(room.description);
    setDraftIcon(room.icon);
    setDraftPrivacy(room.privacy);
    setDraftRequireApproval(Boolean(room.requireApproval));
    setDraftRules(room.rules ?? '');
    setDraftAnnouncement(room.announcement ?? '');
    setDraftSlowMode(room.slowModeSeconds ?? 0);
  }, [
    editingRoom,
    room.tag,
    room.description,
    room.icon,
    room.privacy,
    room.requireApproval,
    room.rules,
    room.announcement,
    room.slowModeSeconds,
  ]);

  useEffect(() => {
    const activeSlow = room.slowModeSeconds ?? 0;
    setSlowModeLeft((prev) => (activeSlow <= 0 ? 0 : Math.min(prev, activeSlow)));
  }, [room.slowModeSeconds]);

  useEffect(() => {
    if (slowModeLeft <= 0) return;
    const t = window.setTimeout(() => {
      setSlowModeLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [slowModeLeft]);

  const handleMentionClick = (rawHandle: string) => {
    const normalized = rawHandle.trim().toLowerCase();
    if (!normalized) return;
    if (currentHandle && currentHandle.trim().toLowerCase() === normalized) {
      onNavigate('profile');
      return;
    }
    const target = cloudUsers.find((u) => u.handle.trim().toLowerCase() === normalized);
    if (target) {
      onNavigate('contact-profile', target.uid);
    } else {
      onShowToast('Kullanıcı profili bulunamadı.');
    }
  };

  const [cursorPos, setCursorPos] = useState(0);
  const [mentionIdx, setMentionIdx] = useState(0);
  const [mentionDismissedToken, setMentionDismissedToken] = useState<string | null>(null);
  const [heartBurstMsgId, setHeartBurstMsgId] = useState<string | null>(null);
  const [pinnedListOpen, setPinnedListOpen] = useState(false);

  const mentionToken = getMentionQueryAtCursor(text, cursorPos);
  const mentionTokenKey = mentionToken ? `${mentionToken.start}:${mentionToken.query}` : null;
  const activeMentionToken =
    mentionToken && mentionTokenKey !== mentionDismissedToken ? mentionToken : null;
  const mentionCandidates = activeMentionToken
    ? getFilteredMentionUsers(cloudUsers, activeMentionToken.query, currentUid)
    : [];

  useEffect(() => {
    setMentionIdx(0);
  }, [activeMentionToken?.query]);

  const listRef = useRef<HTMLDivElement>(null);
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
  const onTypingChangeRef = useRef(onTypingChange);
  onTypingChangeRef.current = onTypingChange;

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
      onToggleEmojiReaction(room.id, msg.id, '❤️');
    }
    setHeartBurstMsgId(msg.id);
    if (heartBurstTimerRef.current) window.clearTimeout(heartBurstTimerRef.current);
    heartBurstTimerRef.current = window.setTimeout(() => {
      setHeartBurstMsgId((cur) => (cur === msg.id ? null : cur));
    }, 700);
  };

  const {
    isRecording,
    recordingSeconds,
    startRecording,
    cancelRecording,
    stopAndCapture,
  } = useVoiceRecorder(onShowToast);

  const typingLabel =
    typingUsers.length === 1
      ? `${typingUsers[0].name} yazıyor...`
      : typingUsers.length > 1
        ? `${typingUsers[0].name} ve ${typingUsers.length - 1} kişi daha yazıyor...`
        : '';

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

    if (el && (hasNewMessage || typingUsers.length > 0)) {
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
  }, [messages, typingUsers.length]);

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
    if (!infoOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [infoOpen]);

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
    const node = document.getElementById(`room-msg-${msgId}`);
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

  const startSlowModeCooldown = () => {
    const secs = room.slowModeSeconds ?? 0;
    const ownerOrMod =
      isOwner ||
      (Boolean(currentUid) && room.ownerId === currentUid) ||
      Boolean(currentUid && room.moderatorIds?.includes(currentUid));
    if (secs > 0 && !ownerOrMod) {
      setSlowModeLeft(secs);
    }
  };

  const submitText = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = text.trim();
    if (!cleaned) return;
    if (slowModeLeft > 0) {
      onShowToast(`Yavaş mod aktif · ${slowModeLeft} saniye bekle`);
      return;
    }
    onSendMessage(room.id, {
      id: `rm-me-${Date.now()}`,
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
    startSlowModeCooldown();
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
    if (slowModeLeft > 0) {
      onShowToast(`Yavaş mod aktif · ${slowModeLeft} saniye bekle`);
      return;
    }
    const cleanedCaption = caption.trim();
    if (pendingImages.length === 1) {
      onSendMessage(room.id, {
        id: `rm-img-${Date.now()}`,
        sender: 'me',
        type: 'image',
        mediaUrl: pendingImages[0],
        mediaLabel: pendingImageLabels[0] || 'Fotoğraf',
        text: cleanedCaption || undefined,
        time: nowTime(),
        quote: quote ?? undefined,
      });
      onShowToast('Fotoğraf odaya gönderildi');
    } else {
      onSendMessage(room.id, {
        id: `rm-img-${Date.now()}`,
        sender: 'me',
        type: 'image',
        mediaUrl: pendingImages[0],
        mediaUrls: pendingImages,
        mediaLabel: `${pendingImages.length} fotoğraf`,
        text: cleanedCaption || undefined,
        time: nowTime(),
        quote: quote ?? undefined,
      });
      onShowToast(`${pendingImages.length} fotoğraflık albüm odaya gönderildi`);
    }
    setPendingImages([]);
    setPendingImageLabels([]);
    setQuote(null);
    startSlowModeCooldown();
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
      onSendMessage(room.id, {
        id: `rm-doc-${Date.now()}`,
        sender: 'me',
        type: 'document',
        docName: file.name,
        docSize: `${kb} KB`,
        docData,
        time: nowTime(),
      });
      setTrayOpen(false);
      onShowToast('Belge odaya gönderildi');
    } catch {
      onShowToast('Belge okunamadı. Tekrar dene.');
    }
  };

  const handleLocation = () => {
    if (!navigator.geolocation) {
      onShowToast('Tarayıcı konum servisini desteklemiyor.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(4);
        const lng = pos.coords.longitude.toFixed(4);
        onSendMessage(room.id, {
          id: `rm-loc-${Date.now()}`,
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
    onSendMessage(room.id, {
      id: `rm-voice-${Date.now()}`,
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
    onSendMessage(room.id, {
      id: `rm-voice-${Date.now()}`,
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

  const unblockedMessages = blockedUsers.length
    ? messages.filter((m) => {
        if (m.sender === 'me' || m.sender === 'system' || m.type === 'system') return true;
        return !isPeerBlocked(blockedUsers, m.authorSlug, m.authorName);
      })
    : messages;

  const normalizedSearch = searchQuery.trim().toLowerCase();
  const matchedIds = normalizedSearch
    ? unblockedMessages
        .filter(
          (m) =>
            (m.text || '').toLowerCase().includes(normalizedSearch) ||
            (m.authorName || '').toLowerCase().includes(normalizedSearch) ||
            (m.pollQuestion || '').toLowerCase().includes(normalizedSearch)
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

  const visibleMessages = unblockedMessages;

  const pinnedMessage = room.pinnedMessage ?? null;
  const pinnedList =
    room.pinnedMessages && room.pinnedMessages.length > 0
      ? room.pinnedMessages
      : pinnedMessage
        ? [pinnedMessage]
        : [];
  const resolvedIsOwner = isOwner || (Boolean(currentUid) && room.ownerId === currentUid);
  const resolvedIsModerator =
    !resolvedIsOwner &&
    Boolean(currentUid && room.moderatorIds && room.moderatorIds.includes(currentUid));
  const canManageRoom = resolvedIsOwner || resolvedIsModerator;
  const isMutedInRoom = Boolean(
    currentUid && room.mutedMemberIds?.includes(currentUid) && !canManageRoom
  );
  const bannedUids = room.bannedIds ?? [];

  const memberUidSet = new Set<string>(
    [...(room.memberIds ?? []), room.ownerId].filter((id): id is string => Boolean(id))
  );
  const selfIsInRoom = Boolean(
    currentUid && (memberUidSet.has(currentUid) || resolvedIsOwner || room.joined)
  );
  type DisplayRoomMember = CloudDirectoryUser & { isSelf?: boolean };
  const resolvedRoomMembers: DisplayRoomMember[] = [];
  if (selfIsInRoom && currentUid) {
    resolvedRoomMembers.push({
      uid: currentUid,
      name: currentUser?.name || 'Sen',
      handle: currentUser?.handle || currentHandle || '',
      avatar: currentUser?.avatar || '',
      online: true,
      isSelf: true,
    });
  }
  for (const u of cloudUsers) {
    if (u.uid !== currentUid && memberUidSet.has(u.uid)) {
      resolvedRoomMembers.push(u);
    }
  }
  const roleRank = (uid: string) =>
    uid === room.ownerId ? 0 : room.moderatorIds?.includes(uid) ? 1 : 2;
  resolvedRoomMembers.sort((a, b) => {
    const rDiff = roleRank(a.uid) - roleRank(b.uid);
    if (rDiff !== 0) return rDiff;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.name.localeCompare(b.name, 'tr');
  });
  const onlineRoomMembers = resolvedRoomMembers.filter((m) => m.online);
  const invitableUsers = cloudUsers.filter(
    (u) => u.uid !== currentUid && !memberUidSet.has(u.uid)
  );
  const displayedMemberCount =
    resolvedRoomMembers.length > 0 ? resolvedRoomMembers.length : room.activeCount;
  const openMembersPanel = (filter: 'all' | 'online' | 'invite' = 'all') => {
    setInfoTab('members');
    setMemberFilter(filter);
    setInfoOpen(true);
  };
  const openInfoPanel = () => {
    setInfoTab('info');
    setInfoOpen(true);
  };

  return (
    <div className="skynet-page-in flex-1 min-h-0 h-full max-h-dvh flex flex-col bg-background text-white overflow-hidden">
      {/* Header */}
      <header className="shrink-0 z-20 bg-surface-elevated/95 backdrop-blur-md border-b border-outline-variant">
        <div className="flex items-center justify-between gap-2 px-3 sm:px-6 h-16">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={onBack}
              aria-label="Geri"
              className="w-10 h-10 rounded-full flex items-center justify-center text-white hover:bg-surface-container active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => openMembersPanel('all')}
              className="flex items-center gap-3 min-w-0 rounded-full pr-3 py-1 hover:bg-surface-container transition-colors text-left cursor-pointer"
            >
              <span className="w-10 h-10 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-highlight-yellow shrink-0">
                <RoomIcon icon={room.icon} className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-[15px] font-semibold text-white truncate">
                    {room.tag}
                  </h1>
                  {room.pinned && (
                    <Pin className="w-3.5 h-3.5 text-highlight-yellow shrink-0" />
                  )}
                </div>
                <p
                  className={`text-[12px] tabular-nums truncate ${
                    typingLabel
                      ? 'text-primary font-medium'
                      : 'text-on-surface-variant'
                  }`}
                >
                  {typingLabel ||
                    `${displayedMemberCount} üye · ${onlineRoomMembers.length} çevrimiçi`}
                </p>
              </div>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSearchOpen((v) => !v);
                if (searchOpen) setSearchQuery('');
              }}
              aria-label="Odada ara"
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                searchOpen
                  ? 'bg-surface-container-high text-primary'
                  : 'text-on-surface-variant hover:text-white hover:bg-surface-container'
              }`}
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => openMembersPanel(onlineRoomMembers.length > 0 ? 'online' : 'all')}
              aria-label={`Odadaki üyeleri gör (${displayedMemberCount} üye, ${onlineRoomMembers.length} çevrimiçi)`}
              title="Aktif üyeleri gör"
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full bg-surface-container border border-outline-variant hover:border-status-connected/60 text-white transition-colors cursor-pointer"
            >
              {resolvedRoomMembers.length > 0 && (
                <span className="hidden sm:flex items-center -space-x-2">
                  {resolvedRoomMembers.slice(0, 3).map((member) => (
                    <SafeImage
                      key={member.uid}
                      src={member.avatar}
                      alt={member.name}
                      fallbackLabel={member.name}
                      className="w-5 h-5 rounded-full object-cover border border-surface-elevated"
                    />
                  ))}
                </span>
              )}
              <Users className="w-4 h-4 sm:hidden text-status-connected" />
              <span className="w-1.5 h-1.5 rounded-full bg-status-connected shrink-0 hidden sm:inline-block" />
              <span className="text-[12px] font-semibold tabular-nums">
                {onlineRoomMembers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={openInfoPanel}
              aria-label="Oda bilgileri ve ayarlar"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white hover:bg-surface-container active:scale-95 transition-all cursor-pointer"
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>

        {/* Collapsible Search */}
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
                placeholder="Oda mesajlarında ara..."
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

        {/* Compact Room Invite Code Bar for Room Owner & Moderators */}
        {canManageRoom && (room.inviteCode || (resolvedIsOwner && onRegenerateInviteCode)) && (
          <div className="px-4 sm:px-6 py-1.5 bg-surface-container/60 border-t border-outline-variant/80 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <KeyRound className="w-3.5 h-3.5 text-highlight-yellow shrink-0" />
              <span className="text-[11px] text-on-surface-variant shrink-0">Oda Kodu:</span>
              {room.inviteCode ? (
                <span className="text-[12px] font-semibold text-highlight-yellow tracking-wider font-mono truncate">
                  {room.inviteCode}
                </span>
              ) : (
                <span className="text-[11px] text-on-surface-variant italic truncate">
                  Henüz yok
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {room.inviteCode ? (
                <button
                  type="button"
                  onClick={() =>
                    copyTextWithFallback(room.inviteCode!, 'Davet kodu kopyalandı', onShowToast)
                  }
                  aria-label="Oda kodunu kopyala"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-[11px] text-white cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Kopyala</span>
                </button>
              ) : null}
              {resolvedIsOwner && onRegenerateInviteCode && (
                <button
                  type="button"
                  disabled={rotatingCode}
                  onClick={() => {
                    setRotatingCode(true);
                    void Promise.resolve(onRegenerateInviteCode(room.id)).finally(() =>
                      setRotatingCode(false)
                    );
                  }}
                  aria-label={room.inviteCode ? 'Oda kodunu yenile' : 'Oda kodu oluştur'}
                  title={room.inviteCode ? 'Kodu Yenile' : 'Kod Oluştur'}
                  className={`inline-flex items-center gap-1 rounded-full bg-surface-container-high border border-outline-variant hover:border-highlight-yellow text-[11px] text-white disabled:opacity-50 cursor-pointer ${
                    room.inviteCode ? 'w-7 h-7 justify-center' : 'px-2.5 py-1'
                  }`}
                >
                  <RefreshCw className={`w-3 h-3 ${rotatingCode ? 'animate-spin' : ''}`} />
                  {!room.inviteCode && <span>Kod Oluştur</span>}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Room Announcement Banner */}
        {room.announcement && !announcementDismissed && (
          <div className="skynet-dropdown-in px-4 sm:px-6 py-2 bg-highlight-yellow/10 border-t border-highlight-yellow/25 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Megaphone className="w-3.5 h-3.5 text-highlight-yellow shrink-0" />
              <p className="text-[12px] text-white/95 truncate">
                <span className="font-semibold text-highlight-yellow">Duyuru:</span>{' '}
                {room.announcement}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAnnouncementDismissed(true)}
              aria-label="Duyuruyu gizle"
              className="w-6 h-6 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Slow Mode Indicator */}
        {(room.slowModeSeconds ?? 0) > 0 && (
          <div className="px-4 sm:px-6 py-1 bg-surface-container/60 border-t border-outline-variant/60 flex items-center justify-center gap-1.5 text-[11px] text-on-surface-variant">
            <Clock className="w-3 h-3 text-primary shrink-0" />
            <span>
              Yavaş mod açık · {room.slowModeSeconds} sn aralıkla mesaj
              {slowModeLeft > 0 ? ` (${slowModeLeft} sn kaldı)` : ''}
            </span>
          </div>
        )}

        {/* Per-Room Pinned Message Banner (supports viewing full list of pinned messages) */}
        {pinnedList.length > 0 && (
          <div className="skynet-dropdown-in px-4 sm:px-6 py-2 bg-surface-container/80 border-t border-outline-variant flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => scrollToMessage(pinnedList[0].id)}
              className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <Pin className="w-3.5 h-3.5 text-highlight-yellow shrink-0" />
              <p className="text-[12px] text-on-surface-variant truncate">
                <span className="font-semibold text-white">{pinnedList[0].authorName}:</span>{' '}
                {pinnedList[0].text}
              </p>
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPinnedListOpen(true)}
                aria-label="Sabitlenen mesajları listele"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-container-high border border-outline-variant hover:border-highlight-yellow/60 text-[11px] font-semibold text-highlight-yellow tabular-nums cursor-pointer"
              >
                <span>Tümü ({pinnedList.length})</span>
              </button>
              {onPinMessage && (
                <button
                  type="button"
                  onClick={() => onPinMessage(room.id, null, pinnedList[0].id)}
                  aria-label="Sabitlemeyi kaldır"
                  className="w-7 h-7 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white hover:bg-surface-container-high shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Messages */}
      <div className="relative flex-1 min-h-0 flex flex-col">
      <div
        ref={listRef}
        onScroll={handleListScroll}
        className={`flex-1 min-h-0 overflow-y-auto overscroll-contain no-scrollbar px-4 sm:px-6 lg:px-10 py-5 ${chatWallpaperClass}`}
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
              <span className="w-12 h-12 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-highlight-yellow">
                <Hash className="w-5 h-5" />
              </span>
              <p className="text-[14px] text-white font-medium">
                {normalizedSearch
                  ? 'Eşleşen mesaj bulunamadı.'
                  : `${room.tag} odasında henüz mesaj yok`}
              </p>
              <p className="text-[12px] text-on-surface-variant max-w-[260px]">
                {normalizedSearch
                  ? 'Farklı bir kelime ile tekrar dene.'
                  : 'İlk mesajı yazarak veya bir anket başlatarak sohbeti aç.'}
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

              const isMe = msg.sender === 'me';
              const isBatchLoad = !hasInitialScrollRef.current && messages.length > 1;
              const shouldAnimate =
                animatedMsgIdsRef.current.has(msg.id) ||
                (!seenMsgIdsRef.current.has(msg.id) &&
                  !isBatchLoad &&
                  (hasInitialScrollRef.current || isMe));
              if (shouldAnimate) {
                animatedMsgIdsRef.current.add(msg.id);
              }

              if (msg.type === 'system' || msg.sender === 'system') {
                return (
                  <div key={msg.id} className="flex flex-col gap-2">
                    {dividers}
                    <div
                      className={`flex justify-center my-1 ${
                        shouldAnimate ? 'skynet-msg-system' : ''
                      }`}
                    >
                      <span className="px-3.5 py-1 rounded-full bg-surface-container border border-outline-variant text-[12px] text-on-surface-variant">
                        {msg.text}
                      </span>
                    </div>
                  </div>
                );
              }

              const isPinned = pinnedList.some((p) => p.id === msg.id);
              const isHighlighted = highlightedId === msg.id;

              if (msg.type === 'poll' && msg.pollOptions) {
                const totalVotes = msg.pollOptions.reduce((s, o) => s + o.votes, 0);
                return (
                  <div key={msg.id} className="flex flex-col gap-2">
                    {dividers}
                    <div
                      id={`room-msg-${msg.id}`}
                      className={`flex ${isMe ? 'justify-end' : 'justify-start'} ${
                        shouldAnimate ? (isMe ? 'skynet-msg-out' : 'skynet-msg-in') : ''
                      }`}
                    >
                    <div className="w-full max-w-[330px] rounded-[22px] bg-surface-container border border-outline-variant p-4 flex flex-col gap-3">
                      <div className="flex items-center gap-2 text-primary">
                        <BarChart3 className="w-4 h-4 shrink-0" />
                        <span className="text-[12px] font-semibold">Oda Anketi</span>
                      </div>
                      <h3 className="text-[14px] font-semibold text-white">
                        <HighlightText text={msg.pollQuestion || ''} query={searchQuery} />
                      </h3>
                      <div className="flex flex-col gap-2">
                        {msg.pollOptions.map((opt, idx) => {
                          const pct =
                            totalVotes > 0
                              ? Math.round((opt.votes / totalVotes) * 100)
                              : 0;
                          const selected = msg.pollSelectedIndex === idx;
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => onVotePoll(room.id, msg.id, idx)}
                              className={`relative overflow-hidden rounded-[12px] border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                                selected
                                  ? 'border-primary bg-primary/10'
                                  : 'border-outline-variant bg-surface-elevated hover:border-outline'
                              }`}
                            >
                              <span
                                aria-hidden="true"
                                style={{ width: `${pct}%` }}
                                className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                  selected ? 'bg-primary/25' : 'bg-white/10'
                                }`}
                              />
                              <span className="relative flex items-center justify-between gap-2 text-[13px]">
                                <span className="text-white font-medium truncate">
                                  {opt.label}
                                </span>
                                <span className="text-[12px] text-on-surface-variant tabular-nums shrink-0">
                                  {pct}%
                                </span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <span className="text-[11px] text-on-surface-variant tabular-nums">
                        {totalVotes} oy · {msg.time}
                      </span>
                    </div>
                  </div>
                  </div>
                );
              }

              return (
                <div key={msg.id} className="flex flex-col gap-2">
                  {dividers}
                  <SwipeToReplyBubble
                    disabled={editingId === msg.id}
                    onReply={() =>
                      setQuote({
                        messageId: msg.id,
                        author: isMe ? 'Sen' : msg.authorName || 'Üye',
                        text: getMessagePreview(msg),
                      })
                    }
                  >
                  <div
                    id={`room-msg-${msg.id}`}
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
                    className={`flex items-end gap-2 max-w-[86%] sm:max-w-[72%] ${
                      isMe ? 'flex-row-reverse' : 'flex-row'
                    }`}
                  >
                    {!isMe && (
                      <button
                        type="button"
                        onClick={() =>
                          msg.authorSlug &&
                          onNavigate('contact-profile', msg.authorSlug)
                        }
                        className="shrink-0 cursor-pointer"
                      >
                        <SafeImage
                          src={
                            cloudUsers.find((u) => u.uid === msg.authorSlug)?.avatar ||
                            msg.authorAvatar ||
                            ''
                          }
                          alt={msg.authorName || 'Üye'}
                          fallbackLabel={msg.authorName || 'Ü'}
                          className="w-8 h-8 rounded-full object-cover"
                        />
                      </button>
                    )}

                    <div
                      className={`rounded-[20px] border overflow-hidden ${
                        isMe
                          ? 'bg-primary text-white border-primary rounded-br-[6px]'
                          : 'bg-surface-container border-outline-variant text-white rounded-bl-[6px]'
                      } ${msg.type === 'image' ? 'p-1.5' : 'px-4 py-2.5'}`}
                    >
                      {!isMe && msg.authorName && (
                        <button
                          type="button"
                          onClick={() =>
                            msg.authorSlug &&
                            onNavigate('contact-profile', msg.authorSlug)
                          }
                          className={`block text-[12px] font-semibold mb-1 hover:underline cursor-pointer ${
                            msg.authorColor || 'text-highlight-yellow'
                          }`}
                        >
                          <HighlightText text={msg.authorName} query={searchQuery} />
                        </button>
                      )}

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
                          className={`w-full text-left mb-2 px-3 py-1.5 rounded-[10px] bg-black/20 text-[12px] border-l-2 hover:opacity-90 transition-opacity cursor-pointer ${
                            isMe ? 'border-white/60' : 'border-primary'
                          }`}
                        >
                          <span className="block font-semibold text-[11px]">
                            {msg.quote.author}
                          </span>
                          <span className="line-clamp-1 opacity-85">
                            {msg.quote.text}
                          </span>
                        </button>
                      )}

                      {msg.type === 'image' && msg.mediaUrls && msg.mediaUrls.length > 1 ? (
                        <div className="flex flex-col gap-1.5">
                          <MediaAlbumBubble
                            urls={msg.mediaUrls}
                            label={msg.mediaLabel}
                          />
                          {msg.text && (
                            <p className="px-2 pb-1 text-[13px] leading-[19px] whitespace-pre-wrap break-words max-w-[260px]">
                              <RichMessageText
                                text={msg.text}
                                query={searchQuery}
                                isMe={isMe}
                                enableMentions
                                myHandle={currentHandle}
                                onMentionClick={handleMentionClick}
                              />
                            </p>
                          )}
                        </div>
                      ) : msg.type === 'image' && msg.mediaUrl ? (
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImage({
                                url: msg.mediaUrl!,
                                label: msg.mediaLabel || 'Görsel',
                              })
                            }
                            className="block rounded-[14px] overflow-hidden cursor-pointer"
                          >
                            <SafeImage
                              src={msg.mediaUrl}
                              alt={msg.mediaLabel || 'Görsel'}
                              className="w-56 sm:w-64 h-48 rounded-[14px] object-cover"
                            />
                          </button>
                          {msg.text && (
                            <p className="px-2 pb-1 text-[13px] leading-[19px] whitespace-pre-wrap break-words max-w-[250px]">
                              <RichMessageText
                                text={msg.text}
                                query={searchQuery}
                                isMe={isMe}
                                enableMentions
                                myHandle={currentHandle}
                                onMentionClick={handleMentionClick}
                              />
                            </p>
                          )}
                        </div>
                      ) : msg.type === 'document' ? (
                        <button
                          type="button"
                          onClick={() => downloadDocument(msg.docName, msg.docData, onShowToast)}
                          className="flex items-center gap-3 py-0.5 text-left w-full max-w-[250px] cursor-pointer hover:opacity-90 transition-opacity"
                        >
                          <span className="w-9 h-9 rounded-[10px] bg-black/20 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4 shrink-0" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-medium truncate">
                              {msg.docName || 'Belge'}
                            </p>
                            <p className="text-[11px] opacity-80">
                              {msg.docSize || 'Dosya'} · İndir
                            </p>
                          </div>
                          <Download className="w-4 h-4 shrink-0 opacity-85" />
                        </button>
                      ) : msg.type === 'location' ? (() => {
                        const mapUrl = buildLocationMapUrl(msg.locationSubtitle);
                        const inner = (
                          <div className="flex items-center gap-3 py-0.5">
                            <MapPin className="w-5 h-5 text-status-connected shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[13px] font-semibold truncate">
                                {msg.locationTitle || 'Paylaşılan Konum'}
                              </p>
                              <p className="text-[11px] opacity-80 truncate">
                                {msg.locationSubtitle}
                              </p>
                            </div>
                            {mapUrl && <ExternalLink className="w-4 h-4 shrink-0 opacity-85" />}
                          </div>
                        );
                        return mapUrl ? (
                          <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="block hover:opacity-90">
                            {inner}
                          </a>
                        ) : (
                          inner
                        );
                      })() : msg.type === 'voice' ? (
                        <VoiceMessagePlayer
                          audioData={msg.audioData}
                          duration={msg.voiceDuration}
                          isMe={isMe}
                          onError={onShowToast}
                        />
                      ) : editingId === msg.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const cleaned = editingText.trim();
                            if (cleaned && onEditMessage) {
                              onEditMessage(room.id, msg.id, cleaned);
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
                          <p className="text-[14px] leading-[20px] whitespace-pre-wrap break-words">
                            <RichMessageText
                              text={msg.text || ''}
                              query={searchQuery}
                              isMe={isMe}
                              enableMentions
                              myHandle={currentHandle}
                              onMentionClick={handleMentionClick}
                            />
                          </p>
                          <LinkPreviewCard text={msg.text} isMe={isMe} />
                        </>
                      )}
                    </div>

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
                          isMe ? 'justify-end pr-9' : 'justify-start pl-10'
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

                  <div
                    className={`flex items-center gap-1.5 px-1 text-[11px] text-on-surface-variant ${
                      isMe ? 'pr-9' : 'pl-10'
                    }`}
                  >
                    {isPinned && <Pin className="w-3 h-3 text-highlight-yellow" />}
                    {starredMessageIds?.has(msg.id) && (
                      <Star className="w-3 h-3 text-highlight-yellow fill-highlight-yellow" aria-label="Yıldızlı mesaj" />
                    )}
                    <span className="tabular-nums">
                      {msg.time}
                      {msg.edited ? ' · düzenlendi' : ''}
                    </span>
                    {isMe &&
                      (msg.pendingOffline ? (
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
                      ) : (() => {
                        const readers = getRoomMessageReaders(
                          roomMembers,
                          msg.createdAtMs,
                          msg.authorSlug || currentUid || undefined
                        );
                        return (
                          <button
                            type="button"
                            data-no-swipe="true"
                            onClick={() => setReadersModalMessage(msg)}
                            aria-label={
                              readers.length > 0
                                ? `${readers.length} kişi okudu`
                                : 'Okuyanları gör'
                            }
                            className={`inline-flex items-center gap-1 transition-colors hover:underline cursor-pointer ${
                              readers.length > 0 ? 'text-primary' : 'text-on-surface-variant'
                            }`}
                          >
                            <CheckCheck className="w-4 h-4 shrink-0" />
                            {readers.length > 0 && (
                              <span className="tabular-nums text-[11px]">
                                {readers.length} kişi okudu
                              </span>
                            )}
                          </button>
                        );
                      })())}
                  </div>
                </div>
                </SwipeToReplyBubble>
                </div>
              );
            });
            })()
          )}

          {typingUsers.length > 0 && (
            <div className="skynet-msg-in flex items-center gap-2.5 pt-1">
              <div className="flex -space-x-2 shrink-0">
                {typingUsers.slice(0, 3).map((u) => (
                  <SafeImage
                    key={u.uid}
                    src={u.avatar}
                    alt={u.name}
                    fallbackLabel={u.name}
                    className="w-7 h-7 rounded-full object-cover border-2 border-background"
                  />
                ))}
              </div>
              <div className="px-3.5 py-2 rounded-[18px] rounded-bl-[6px] bg-surface-container border border-outline-variant flex items-center gap-2">
                <span className="text-[12px] text-on-surface-variant">
                  {typingLabel}
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-bounce [animation-delay:240ms]" />
                </span>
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

      {/* Composer */}
      <div className="shrink-0 z-20 bg-surface-elevated border-t border-outline-variant px-3 sm:px-6 lg:px-10 py-3">
        <div className="max-w-3xl mx-auto flex flex-col gap-2">
          {isMutedInRoom ? (
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-[20px] bg-surface-container border border-primary/40">
              <VolumeX className="w-4 h-4 text-primary shrink-0" />
              <p className="text-[13px] text-white/90">
                Bu odada yöneticiler tarafından susturuldun. Mesaj gönderemezsin.
              </p>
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
                className="w-7 h-7 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {trayOpen && (
            <div
              className={`skynet-dropdown-in grid ${
                roomInvitesEnabled ? 'grid-cols-5' : 'grid-cols-4'
              } gap-1.5 p-2 rounded-[20px] bg-surface-container border border-outline-variant`}
            >
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="flex flex-col items-center gap-1 py-2 rounded-[12px] hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-full bg-primary/15 text-primary flex items-center justify-center">
                  <ImageIcon className="w-4 h-4" />
                </span>
                <span className="text-[11px] text-white">Fotoğraf</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTrayOpen(false);
                  onOpenPollModal();
                }}
                className="flex flex-col items-center gap-1 py-2 rounded-[12px] hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-full bg-highlight-yellow/15 text-highlight-yellow flex items-center justify-center">
                  <BarChart3 className="w-4 h-4" />
                </span>
                <span className="text-[11px] text-white">Anket</span>
              </button>
              <button
                type="button"
                onClick={() => docInputRef.current?.click()}
                className="flex flex-col items-center gap-1 py-2 rounded-[12px] hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-full bg-white/10 text-white flex items-center justify-center">
                  <FileText className="w-4 h-4" />
                </span>
                <span className="text-[11px] text-white">Belge</span>
              </button>
              <button
                type="button"
                onClick={handleLocation}
                className="flex flex-col items-center gap-1 py-2 rounded-[12px] hover:bg-surface-container-high transition-colors cursor-pointer"
              >
                <span className="w-9 h-9 rounded-full bg-status-connected/15 text-status-connected flex items-center justify-center">
                  <MapPin className="w-4 h-4" />
                </span>
                <span className="text-[11px] text-white">Konum</span>
              </button>
              {roomInvitesEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setTrayOpen(false);
                    setInfoOpen(true);
                  }}
                  className="flex flex-col items-center gap-1 py-2 rounded-[12px] hover:bg-surface-container-high transition-colors cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-full bg-surface-container-high text-on-surface-variant flex items-center justify-center">
                    <UserPlus className="w-4 h-4" />
                  </span>
                  <span className="text-[11px] text-white">Davet</span>
                </button>
              )}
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
              {activeMentionToken && mentionCandidates.length > 0 && !emojiOpen && (
                <MentionAutocomplete
                  query={activeMentionToken.query}
                  users={cloudUsers}
                  currentUid={currentUid}
                  activeIndex={Math.min(mentionIdx, mentionCandidates.length - 1)}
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
                    if (activeMentionToken && mentionCandidates.length > 0 && !emojiOpen) {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setMentionIdx((i) => (i + 1) % mentionCandidates.length);
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setMentionIdx((i) => (i - 1 + mentionCandidates.length) % mentionCandidates.length);
                        return;
                      }
                      if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
                        e.preventDefault();
                        const chosen =
                          mentionCandidates[Math.min(mentionIdx, mentionCandidates.length - 1)];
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
                  placeholder={`${room.tag} odasına yaz... (@etiketle)`}
                  className="flex-1 max-h-[120px] resize-none overflow-y-auto no-scrollbar rounded-[22px] bg-surface-container border border-outline-variant px-4 py-3 text-[14px] leading-[20px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />

                {text.trim() ? (
                  <button
                    key="send"
                    type="submit"
                    disabled={slowModeLeft > 0}
                    aria-label="Gönder"
                    className="skynet-send-pop min-w-[44px] h-11 px-2.5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer tabular-nums text-[12px] font-semibold"
                  >
                    {slowModeLeft > 0 ? `${slowModeLeft}s` : <Send className="w-[18px] h-[18px]" />}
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

      {/* Room Info & Real Members Sheet */}
      {infoOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Oda Bilgileri"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInfoOpen(false);
          }}
          className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="skynet-sheet-up w-full max-w-[420px] rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-5 max-h-[88vh] overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-highlight-yellow">
                  <RoomIcon icon={room.icon} className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-[17px] font-semibold text-white">
                    {room.tag}
                  </h2>
                  <p className="text-[12px] text-on-surface-variant tabular-nums">
                    {displayedMemberCount} üye · {onlineRoomMembers.length} çevrimiçi ·{' '}
                    {room.privacy === 'private' ? 'Özel' : 'Açık oda'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                aria-label="Kapat"
                className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            </div>

            {/* Info / Members Tabs */}
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full bg-surface-container border border-outline-variant">
              <button
                type="button"
                onClick={() => setInfoTab('info')}
                className={`py-2 rounded-full text-[13px] font-medium transition-colors cursor-pointer ${
                  infoTab === 'info'
                    ? 'bg-primary text-white'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                Bilgiler
              </button>
              <button
                type="button"
                onClick={() => setInfoTab('members')}
                className={`py-2 rounded-full text-[13px] font-medium transition-colors cursor-pointer tabular-nums ${
                  infoTab === 'members'
                    ? 'bg-primary text-white'
                    : 'text-on-surface-variant hover:text-white'
                }`}
              >
                Üyeler ({displayedMemberCount})
              </button>
            </div>

            {infoTab === 'info' && (
              <>
                {room.description && (
                  <p className="text-[13px] text-on-surface-variant">{room.description}</p>
                )}

                {room.rules && (
                  <div className="rounded-[18px] bg-surface-container border border-outline-variant p-3.5 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 text-[12px] font-semibold text-highlight-yellow">
                      <ScrollText className="w-3.5 h-3.5 shrink-0" />
                      <span>Oda Kuralları</span>
                    </div>
                    <p className="text-[12px] text-white/90 whitespace-pre-wrap leading-relaxed">
                      {room.rules}
                    </p>
                  </div>
                )}

            {/* Shared Media Shortcut */}
            <button
              type="button"
              onClick={() => {
                setInfoOpen(false);
                setMediaOpen(true);
              }}
              className="flex items-center justify-between p-3.5 rounded-[18px] bg-surface-container border border-outline-variant hover:border-primary/60 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3 text-[14px] text-white">
                <ImageIcon className="w-4 h-4 text-primary" />
                <span>Ortak Medya ve Sesler</span>
              </span>
              <span className="text-[12px] text-on-surface-variant tabular-nums">
                {messages.filter((m) => m.type === 'image' || m.type === 'layered-image' || m.type === 'voice').length}
              </span>
            </button>

            {/* Invite Code for Private Rooms, Owners & Moderators */}
            {(room.privacy === 'private' || canManageRoom) &&
              (room.inviteCode || (resolvedIsOwner && onRegenerateInviteCode)) && (
                <div className="flex flex-col gap-2.5 p-3.5 rounded-[18px] bg-surface-container border border-outline-variant">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-on-surface-variant">
                        {canManageRoom
                          ? 'Davet Kodu (Odalar → Kod ile Katıl)'
                          : 'Davet Kodu (Arkadaşlarınla paylaşabilirsin)'}
                      </p>
                      <p className="text-[14px] font-semibold text-highlight-yellow tracking-wider font-mono truncate">
                        {room.inviteCode || 'Kod oluşturulmadı'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {resolvedIsOwner && onRegenerateInviteCode && (
                        <button
                          type="button"
                          disabled={rotatingCode}
                          onClick={() => {
                            setRotatingCode(true);
                            void Promise.resolve(onRegenerateInviteCode(room.id)).finally(() =>
                              setRotatingCode(false)
                            );
                          }}
                          aria-label={room.inviteCode ? 'Davet kodunu yenile' : 'Davet kodu oluştur'}
                          title={room.inviteCode ? 'Kodu Yenile' : 'Kod Oluştur'}
                          className={`rounded-full bg-surface-container-high border border-outline-variant hover:border-highlight-yellow flex items-center justify-center gap-1.5 text-[12px] text-white disabled:opacity-50 cursor-pointer ${
                            room.inviteCode ? 'w-8 h-8' : 'px-3 py-1.5'
                          }`}
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${rotatingCode ? 'animate-spin' : ''}`} />
                          {!room.inviteCode && <span>Oluştur</span>}
                        </button>
                      )}
                      {room.inviteCode && (
                        <button
                          type="button"
                          onClick={() =>
                            copyTextWithFallback(
                              room.inviteCode!,
                              'Davet kodu kopyalandı',
                              onShowToast
                            )
                          }
                          aria-label="Davet kodunu kopyala"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-[12px] text-white cursor-pointer shrink-0"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Kopyala</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

            {/* Invite Link & Bulk Invite */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const params = new URLSearchParams({ join: room.id });
                  if (room.privacy === 'private' && room.inviteCode) {
                    params.set('code', room.inviteCode);
                  }
                  const url = `${window.location.origin}/?${params.toString()}`;
                  copyTextWithFallback(url, 'Davet bağlantısı kopyalandı', onShowToast);
                }}
                className="flex items-center justify-center gap-2 p-3 rounded-[16px] bg-surface-container border border-outline-variant hover:border-primary/60 text-[12px] font-medium text-white transition-colors cursor-pointer"
              >
                <Link2 className="w-4 h-4 text-primary shrink-0" />
                <span className="truncate">Davet Bağlantısı</span>
              </button>
              {roomInvitesEnabled && (onBulkInviteMembers || onInviteMember) && (
                <button
                  type="button"
                  onClick={() => {
                    setInfoOpen(false);
                    setInviteModalOpen(true);
                  }}
                  className="flex items-center justify-center gap-2 p-3 rounded-[16px] bg-surface-container border border-outline-variant hover:border-highlight-yellow/60 text-[12px] font-medium text-white transition-colors cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-highlight-yellow shrink-0" />
                  <span className="truncate">Kişi Seçip Davet Et</span>
                </button>
              )}
            </div>

            {/* Owner / Moderator Edit Room Controls */}
            {canManageRoom && onUpdateRoom && (
              <div className="rounded-[18px] bg-surface-container border border-outline-variant p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[13px] font-medium text-white">
                    {resolvedIsOwner ? 'Oda Yönetimi' : 'Moderatör Düzenleme'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftTag(room.tag);
                      setDraftDesc(room.description);
                      setDraftIcon(room.icon);
                      setDraftPrivacy(room.privacy);
                      setDraftRules(room.rules ?? '');
                      setDraftAnnouncement(room.announcement ?? '');
                      setDraftSlowMode(room.slowModeSeconds ?? 0);
                      setEditingRoom((v) => !v);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-[11px] text-white cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{editingRoom ? 'İptal' : 'Düzenle'}</span>
                  </button>
                </div>

                {editingRoom && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const cleanedTag = draftTag.trim();
                      if (!cleanedTag) return;
                      onUpdateRoom(room.id, {
                        tag: cleanedTag.startsWith('#') ? cleanedTag : `#${cleanedTag}`,
                        description: draftDesc.trim(),
                        icon: draftIcon,
                        rules: draftRules.trim(),
                        announcement: draftAnnouncement.trim(),
                        slowModeSeconds: draftSlowMode,
                        ...(resolvedIsOwner
                          ? {
                              privacy: draftPrivacy,
                              requireApproval: draftPrivacy === 'private' ? draftRequireApproval : false,
                            }
                          : {}),
                      });
                      setEditingRoom(false);
                    }}
                    className="flex flex-col gap-2.5"
                  >
                    <input
                      type="text"
                      value={draftTag}
                      onChange={(e) => setDraftTag(e.target.value)}
                      maxLength={32}
                      placeholder="#OdaAdi"
                      className="w-full rounded-[12px] bg-background border border-outline-variant px-3 py-2 text-[13px] text-white focus:outline-none focus:border-primary"
                    />
                    <input
                      type="text"
                      value={draftDesc}
                      onChange={(e) => setDraftDesc(e.target.value)}
                      maxLength={120}
                      placeholder="Açıklama"
                      className="w-full rounded-[12px] bg-background border border-outline-variant px-3 py-2 text-[13px] text-white focus:outline-none focus:border-primary"
                    />
                    <input
                      type="text"
                      value={draftAnnouncement}
                      onChange={(e) => setDraftAnnouncement(e.target.value)}
                      maxLength={300}
                      placeholder="Sabit duyuru (boş bırakırsan gizlenir)"
                      className="w-full rounded-[12px] bg-background border border-outline-variant px-3 py-2 text-[13px] text-white focus:outline-none focus:border-highlight-yellow"
                    />
                    <textarea
                      rows={2}
                      value={draftRules}
                      onChange={(e) => setDraftRules(e.target.value)}
                      maxLength={500}
                      placeholder="Oda kuralları..."
                      className="w-full rounded-[12px] bg-background border border-outline-variant px-3 py-2 text-[13px] text-white focus:outline-none focus:border-primary resize-none"
                    />
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] text-on-surface-variant px-0.5">
                        Yavaş Mod
                      </span>
                      <div className="grid grid-cols-5 gap-1">
                        {[
                          { v: 0, l: 'Kapalı' },
                          { v: 5, l: '5 sn' },
                          { v: 10, l: '10 sn' },
                          { v: 30, l: '30 sn' },
                          { v: 60, l: '60 sn' },
                        ].map((opt) => (
                          <button
                            key={opt.v}
                            type="button"
                            onClick={() => setDraftSlowMode(opt.v)}
                            className={`py-1.5 rounded-full text-[11px] font-medium border cursor-pointer ${
                              draftSlowMode === opt.v
                                ? 'bg-primary/20 border-primary text-white'
                                : 'bg-background border-outline-variant text-on-surface-variant'
                            }`}
                          >
                            {opt.l}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ROOM_ICON_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setDraftIcon(opt.key)}
                          title={opt.label}
                          aria-label={`Oda simgesi: ${opt.label}`}
                          className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                            draftIcon === opt.key
                              ? 'bg-primary/20 border-primary text-primary'
                              : 'bg-background border-outline-variant text-on-surface-variant hover:text-white'
                          }`}
                        >
                          <RoomIcon icon={opt.key} className="w-4 h-4" />
                        </button>
                      ))}
                    </div>
                    {resolvedIsOwner && (
                      <div className="flex flex-col gap-2">
                        <div className="grid grid-cols-2 gap-2">
                          {(['public', 'private'] as const).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setDraftPrivacy(p)}
                              className={`py-2 rounded-full text-[12px] font-medium border cursor-pointer ${
                                draftPrivacy === p
                                  ? 'bg-primary/20 border-primary text-white'
                                  : 'bg-background border-outline-variant text-on-surface-variant'
                              }`}
                            >
                              {p === 'public' ? 'Herkese Açık' : 'Özel'}
                            </button>
                          ))}
                        </div>
                        {draftPrivacy === 'private' && (
                          <button
                            type="button"
                            onClick={() => setDraftRequireApproval((v) => !v)}
                            className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[14px] border text-left transition-colors cursor-pointer ${
                              draftRequireApproval
                                ? 'bg-primary/15 border-primary/60 text-white'
                                : 'bg-background border-outline-variant text-on-surface-variant'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-[12px] font-semibold text-white">
                                Katılım Onayı
                              </p>
                              <p className="text-[11px] text-on-surface-variant">
                                Kod girenler önce onay bekler
                              </p>
                            </div>
                            <span
                              className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                                draftRequireApproval ? 'bg-primary justify-end' : 'bg-surface-container-high justify-start'
                              }`}
                            >
                              <span className="w-4 h-4 rounded-full bg-white shadow" />
                            </span>
                          </button>
                        )}
                      </div>
                    )}
                    <button
                      type="submit"
                      className="w-full py-2 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
                    >
                      Değişiklikleri Kaydet
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Pending Join Requests (Owners & Moderators) */}
            {canManageRoom && (joinRequests.length > 0 || room.requireApproval) && (
              <div className="rounded-[18px] bg-surface-container border border-outline-variant overflow-hidden">
                <button
                  type="button"
                  onClick={() => setJoinRequestsOpen((v) => !v)}
                  className="w-full flex items-center justify-between p-3.5 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-[13px] font-medium text-white">
                    <UserPlus className="w-4 h-4 text-primary shrink-0" />
                    <span>Katılım İstekleri</span>
                    <span
                      className={`text-[11px] tabular-nums font-semibold ${
                        joinRequests.length > 0 ? 'text-primary' : 'text-on-surface-variant'
                      }`}
                    >
                      ({joinRequests.length})
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-on-surface-variant transition-transform duration-200 ${
                      joinRequestsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {joinRequestsOpen && (
                  <div className="px-3.5 pb-3.5 flex flex-col gap-2 border-t border-outline-variant pt-3">
                    {joinRequests.length === 0 ? (
                      <p className="text-[12px] text-on-surface-variant text-center py-2">
                        Bekleyen katılım isteği yok.
                      </p>
                    ) : (
                      joinRequests.map((req) => (
                        <div
                          key={req.uid}
                          className="flex items-center gap-2.5 p-2 rounded-[14px] bg-background border border-outline-variant"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setInfoOpen(false);
                              onNavigate('contact-profile', req.uid);
                            }}
                            className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <SafeImage
                              src={req.avatar}
                              alt={req.name}
                              fallbackLabel={req.name}
                              className="w-8 h-8 rounded-full object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-[12px] font-semibold text-white truncate">
                                {req.name}
                              </p>
                              <p className="text-[11px] text-on-surface-variant truncate">
                                {req.handle}
                              </p>
                            </div>
                          </button>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onApproveJoinRequest?.(req)}
                              className="px-2.5 py-1 rounded-full bg-primary hover:bg-primary-hover text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Kabul Et
                            </button>
                            <button
                              type="button"
                              onClick={() => onRejectJoinRequest?.(req.uid)}
                              className="px-2.5 py-1 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-on-surface-variant hover:text-white text-[11px] font-medium cursor-pointer"
                            >
                              Reddet
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Moderation History Log (Owners & Moderators) */}
            {canManageRoom && (
              <div className="rounded-[18px] bg-surface-container border border-outline-variant overflow-hidden">
                <button
                  type="button"
                  onClick={() => setModLogsOpen((v) => !v)}
                  className="w-full flex items-center justify-between p-3.5 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2.5 text-[13px] font-medium text-white">
                    <Shield className="w-4 h-4 text-highlight-yellow shrink-0" />
                    <span>Yönetim Geçmişi</span>
                    <span className="text-[11px] text-on-surface-variant tabular-nums">
                      ({modLogs.length})
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-on-surface-variant transition-transform duration-200 ${
                      modLogsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {modLogsOpen && (
                  <div className="skynet-dropdown-in border-t border-outline-variant px-3.5 py-2.5 max-h-56 overflow-y-auto no-scrollbar flex flex-col gap-2">
                    {modLogs.length === 0 ? (
                      <p className="text-[12px] text-on-surface-variant py-2 text-center">
                        Henüz yönetim veya moderasyon kaydı yok.
                      </p>
                    ) : (
                      modLogs.map((log) => (
                        <div
                          key={log.id}
                          className="rounded-[12px] bg-background border border-outline-variant/70 px-3 py-2 flex flex-col gap-0.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[12px] font-semibold text-white truncate">
                              {log.action}
                            </span>
                            {log.createdAtMs ? (
                              <span className="text-[10px] text-on-surface-variant tabular-nums shrink-0">
                                {new Date(log.createdAtMs).toLocaleDateString('tr-TR', {
                                  day: '2-digit',
                                  month: 'short',
                                })}{' '}
                                {new Date(log.createdAtMs).toLocaleTimeString('tr-TR', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-on-surface-variant">
                            <span className="text-white/90">{log.actorName}</span>
                            {log.targetName ? ` → ${log.targetName}` : ''}
                            {log.details ? ` · ${log.details}` : ''}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Room Notification Mode */}
            <div className="flex flex-col gap-2.5 p-3.5 rounded-[18px] bg-surface-container border border-outline-variant">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2.5 text-[14px] text-white">
                  {(notifyMode ?? (muted ? 'muted' : 'all')) === 'muted' ? (
                    <BellOff className="w-4 h-4 text-primary" />
                  ) : (
                    <Bell className="w-4 h-4 text-on-surface-variant" />
                  )}
                  <span>Oda Bildirimleri</span>
                </span>
                <span className="text-[11px] text-on-surface-variant">
                  {(notifyMode ?? (muted ? 'muted' : 'all')) === 'mentions'
                    ? 'Sadece @etiket'
                    : (notifyMode ?? (muted ? 'muted' : 'all')) === 'muted'
                      ? 'Sessizde'
                      : 'Tümü açık'}
                </span>
              </div>
              <div
                role="radiogroup"
                aria-label="Oda bildirim tercihi"
                className="grid grid-cols-3 gap-1 p-1 rounded-full bg-surface-elevated border border-outline-variant/70"
              >
                {([
                  { id: 'all', label: 'Tümü' },
                  { id: 'mentions', label: 'Sadece @Etiket' },
                  { id: 'muted', label: 'Sessiz' },
                ] as { id: RoomNotifyMode; label: string }[]).map((opt) => {
                  const activeMode = notifyMode ?? (muted ? 'muted' : 'all');
                  const selected = activeMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        if (onChangeNotifyMode) {
                          onChangeNotifyMode(opt.id);
                        } else if (onToggleMute) {
                          if ((opt.id === 'muted') !== muted) onToggleMute();
                        }
                      }}
                      className={`py-1.5 px-2 rounded-full text-[11px] font-semibold transition-all cursor-pointer truncate ${
                        selected
                          ? 'bg-primary text-white'
                          : 'text-on-surface-variant hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setInfoOpen(false);
                  onLeaveRoom(room.id);
                }}
                className="flex items-center justify-center gap-2 w-full py-3 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-primary text-[14px] font-semibold transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Odadan Ayrıl</span>
              </button>

              {resolvedIsOwner && onDeleteRoom && (
                <button
                  type="button"
                  onClick={() => setDeleteRoomConfirmOpen(true)}
                  className="flex items-center justify-center gap-2 w-full py-3 rounded-full bg-primary/15 border border-primary/40 hover:bg-primary hover:text-white text-primary text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Odayı Sil</span>
                </button>
              )}
            </div>
              </>
            )}

            {infoTab === 'members' && (
              <div className="flex flex-col gap-3">
                {/* Member Filter Pills */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setMemberFilter('all')}
                    className={`px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer tabular-nums ${
                      memberFilter === 'all'
                        ? 'bg-surface-container-high border-primary text-white'
                        : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                    }`}
                  >
                    Tümü ({resolvedRoomMembers.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberFilter('online')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer tabular-nums ${
                      memberFilter === 'online'
                        ? 'bg-status-connected/15 border-status-connected text-status-connected'
                        : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-status-connected" />
                    <span>Çevrimiçi ({onlineRoomMembers.length})</span>
                  </button>
                  {roomInvitesEnabled && (onInviteMember || onBulkInviteMembers) && (
                    <button
                      type="button"
                      onClick={() => setMemberFilter('invite')}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[12px] font-medium border transition-colors cursor-pointer tabular-nums ${
                        memberFilter === 'invite'
                          ? 'bg-highlight-yellow/15 border-highlight-yellow text-highlight-yellow'
                          : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Davet Et ({invitableUsers.length})</span>
                    </button>
                  )}
                </div>

                {memberFilter !== 'invite' ? (
                  (() => {
                    const list =
                      memberFilter === 'online' ? onlineRoomMembers : resolvedRoomMembers;
                    if (list.length === 0) {
                      return (
                        <div className="py-8 text-center flex flex-col items-center gap-2 rounded-[18px] bg-surface-container border border-outline-variant/60">
                          <Users className="w-6 h-6 text-on-surface-variant" />
                          <p className="text-[13px] font-medium text-white">
                            {memberFilter === 'online'
                              ? 'Şu an çevrimiçi başka üye görünmüyor'
                              : 'Bu odada henüz üye görünmüyor'}
                          </p>
                          {memberFilter === 'online' && resolvedRoomMembers.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setMemberFilter('all')}
                              className="text-[12px] text-primary hover:underline cursor-pointer"
                            >
                              Tüm üyeleri göster
                            </button>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div className="flex flex-col gap-1">
                        {list.map((member) => (
                          <div
                            key={member.uid}
                            className="flex items-center justify-between gap-2 p-2 rounded-[14px] hover:bg-surface-container transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setInfoOpen(false);
                                if (member.isSelf) {
                                  onNavigate('profile');
                                } else {
                                  onNavigate('contact-profile', member.uid);
                                }
                              }}
                              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span className="relative shrink-0">
                                <SafeImage
                                  src={member.avatar}
                                  alt={member.name}
                                  fallbackLabel={member.name}
                                  className="w-9 h-9 rounded-full object-cover"
                                />
                                {member.online && (
                                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-status-connected border-2 border-surface-elevated" />
                                )}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="text-[13px] font-medium text-white truncate flex items-center gap-1.5">
                                  <span className="truncate">{member.name}</span>
                                  {member.isSelf && (
                                    <span className="text-[10px] font-normal text-on-surface-variant shrink-0">
                                      (Sen)
                                    </span>
                                  )}
                                  {room.mutedMemberIds?.includes(member.uid) && (
                                    <span className="text-[10px] font-medium text-primary shrink-0">
                                      · Susturuldu
                                    </span>
                                  )}
                                </p>
                                <p
                                  className={`text-[11px] truncate ${
                                    member.online
                                      ? 'text-status-connected'
                                      : 'text-on-surface-variant'
                                  }`}
                                >
                                  {member.handle ? `${member.handle} · ` : ''}
                                  {member.online ? 'Çevrimiçi' : 'Çevrimdışı'}
                                </p>
                              </div>
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              {member.uid === room.ownerId ? (
                                <span className="px-2 py-1 rounded-full text-[10px] font-semibold bg-highlight-yellow/15 text-highlight-yellow">
                                  Kurucu
                                </span>
                              ) : room.moderatorIds?.includes(member.uid) ? (
                                <span className="px-2 py-1 rounded-full text-[10px] font-semibold bg-primary/15 text-primary">
                                  Mod
                                </span>
                              ) : (
                                <span className="px-2 py-1 rounded-full text-[10px] font-medium bg-surface-container-high text-on-surface-variant">
                                  Üye
                                </span>
                              )}
                              {resolvedIsOwner &&
                                onToggleModerator &&
                                member.uid !== room.ownerId &&
                                member.uid !== currentUid && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleModerator(room.id, member.uid)}
                                    title={
                                      room.moderatorIds?.includes(member.uid)
                                        ? 'Moderatörlüğü kaldır'
                                        : 'Moderatör yap'
                                    }
                                    aria-label={`${member.name} moderatör yetkisi`}
                                    className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                      room.moderatorIds?.includes(member.uid)
                                        ? 'bg-primary/20 border-primary text-primary'
                                        : 'bg-surface-container-high border-outline-variant text-on-surface-variant hover:text-white'
                                    }`}
                                  >
                                    <Shield className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              {resolvedIsOwner &&
                                onTransferOwnership &&
                                member.uid !== room.ownerId &&
                                member.uid !== currentUid && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (transferConfirmUid === member.uid) {
                                        onTransferOwnership(room.id, member.uid);
                                        setTransferConfirmUid(null);
                                      } else {
                                        setTransferConfirmUid(member.uid);
                                        onShowToast('Sahipliği devretmek için tekrar dokun');
                                      }
                                    }}
                                    title={
                                      transferConfirmUid === member.uid
                                        ? 'Onayla ve sahipliği devret'
                                        : 'Sahipliği devret'
                                    }
                                    aria-label={`${member.name} kişisine sahipliği devret`}
                                    className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                      transferConfirmUid === member.uid
                                        ? 'bg-highlight-yellow text-background border-highlight-yellow'
                                        : 'bg-surface-container-high border-outline-variant text-on-surface-variant hover:text-highlight-yellow'
                                    }`}
                                  >
                                    <Crown className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              {canManageRoom &&
                                onToggleMuteMember &&
                                member.uid !== room.ownerId &&
                                member.uid !== currentUid &&
                                (resolvedIsOwner || !room.moderatorIds?.includes(member.uid)) && (
                                  <button
                                    type="button"
                                    onClick={() => onToggleMuteMember(room.id, member.uid)}
                                    aria-label={`${member.name} susturma`}
                                    title={
                                      room.mutedMemberIds?.includes(member.uid)
                                        ? 'Sesi aç'
                                        : 'Odada sustur'
                                    }
                                    className={`w-7 h-7 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                                      room.mutedMemberIds?.includes(member.uid)
                                        ? 'bg-highlight-yellow/20 border-highlight-yellow text-highlight-yellow'
                                        : 'bg-surface-container-high border-outline-variant text-on-surface-variant hover:text-white'
                                    }`}
                                  >
                                    {room.mutedMemberIds?.includes(member.uid) ? (
                                      <Volume2 className="w-3.5 h-3.5" />
                                    ) : (
                                      <VolumeX className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}
                              {canManageRoom &&
                                onBanMember &&
                                member.uid !== room.ownerId &&
                                member.uid !== currentUid &&
                                (resolvedIsOwner || !room.moderatorIds?.includes(member.uid)) && (
                                  <button
                                    type="button"
                                    onClick={() => onBanMember(room.id, member.uid)}
                                    aria-label={`${member.name} üyesini yasakla`}
                                    title="Yasakla (ban)"
                                    className="w-7 h-7 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary hover:text-primary text-on-surface-variant flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              {canManageRoom &&
                                onRemoveMember &&
                                member.uid !== room.ownerId &&
                                member.uid !== currentUid &&
                                (resolvedIsOwner || !room.moderatorIds?.includes(member.uid)) && (
                                  <button
                                    type="button"
                                    onClick={() => onRemoveMember(room.id, member.uid)}
                                    aria-label={`${member.name} üyesini çıkar`}
                                    title="Üyeyi çıkar"
                                    className="w-7 h-7 rounded-full bg-primary/15 border border-primary/40 hover:bg-primary hover:text-white text-primary flex items-center justify-center transition-colors cursor-pointer"
                                  >
                                    <UserMinus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                            </div>
                          </div>
                        ))}
                        {canManageRoom && onUnbanMember && bannedUids.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-outline-variant flex flex-col gap-2">
                            <p className="text-[11px] font-semibold text-primary px-1">
                              Yasaklılar ({bannedUids.length})
                            </p>
                            {bannedUids.map((bUid) => {
                              const info = cloudUsers.find((u) => u.uid === bUid);
                              return (
                                <div
                                  key={bUid}
                                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-[12px] bg-surface-container"
                                >
                                  <span className="text-[12px] text-white/90 truncate">
                                    {info ? `${info.name} (${info.handle})` : bUid.slice(0, 10)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => onUnbanMember(room.id, bUid)}
                                    className="px-2.5 py-1 rounded-full bg-surface-container-high border border-outline-variant hover:border-status-connected text-[11px] text-white shrink-0 cursor-pointer"
                                  >
                                    Yasağı Kaldır
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()
                ) : invitableUsers.length === 0 ? (
                  <p className="text-[12px] text-on-surface-variant text-center py-6">
                    Davet edilebilecek başka kayıtlı kullanıcı görünmüyor.
                  </p>
                ) : (
                  <div className="flex flex-col gap-1">
                    {invitableUsers.map((person) => {
                      const alreadyInvited = invitedUids.includes(person.uid);
                      return (
                        <div
                          key={person.uid}
                          className="flex items-center justify-between gap-2 p-2 rounded-[14px] hover:bg-surface-container transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setInfoOpen(false);
                              onNavigate('contact-profile', person.uid);
                            }}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <span className="relative shrink-0">
                              <SafeImage
                                src={person.avatar}
                                alt={person.name}
                                fallbackLabel={person.name}
                                className="w-9 h-9 rounded-full object-cover"
                              />
                              {person.online && (
                                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-status-connected border-2 border-surface-elevated" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-medium text-white truncate">
                                {person.name}
                              </p>
                              <p className="text-[11px] text-on-surface-variant truncate">
                                {person.handle}
                              </p>
                            </div>
                          </button>
                          {onInviteMember && (
                            <button
                              type="button"
                              disabled={alreadyInvited}
                              onClick={() => {
                                setInvitedUids((prev) => [...prev, person.uid]);
                                onInviteMember(room.id, person);
                              }}
                              className={`px-3 py-1.5 rounded-full text-[11px] font-medium shrink-0 transition-colors cursor-pointer ${
                                alreadyInvited
                                  ? 'bg-status-connected/15 text-status-connected cursor-default'
                                  : 'bg-surface-container-high border border-outline-variant text-white hover:border-primary hover:text-primary'
                              }`}
                            >
                              {alreadyInvited ? 'Davet Edildi' : 'Davet Et'}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Delete Room Confirmation */}
      {deleteRoomConfirmOpen && onDeleteRoom && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="Odayı sil"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeleteRoomConfirmOpen(false);
          }}
          className="skynet-backdrop-in fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="skynet-modal-in w-full max-w-[340px] rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-4 text-center">
            <h2 className="text-[17px] font-semibold text-white">
              {room.tag} odasını silmek istiyor musun?
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              Bu işlem geri alınamaz. Oda listeden kaldırılır.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteRoomConfirmOpen(false)}
                className="py-2.5 rounded-full bg-surface-container border border-outline-variant text-white text-[13px] font-medium cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteRoomConfirmOpen(false);
                  setInfoOpen(false);
                  onDeleteRoom(room.id);
                }}
                className="py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
              >
                Odayı Sil
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action Sheet */}
      {menuMessage && (
        <MessageActionSheet
          message={menuMessage}
          isPinned={pinnedList.some((p) => p.id === menuMessage.id)}
          isStarred={Boolean(starredMessageIds?.has(menuMessage.id))}
          canEdit={menuMessage.sender === 'me' && menuMessage.type === 'text' && Boolean(onEditMessage)}
          canDelete={Boolean(onDeleteMessage || onDeleteMessageForMe)}
          onClose={() => setMenuMessage(null)}
          onReact={(emoji) => onToggleEmojiReaction?.(room.id, menuMessage.id, emoji)}
          onReply={() =>
            setQuote({
              messageId: menuMessage.id,
              author: menuMessage.sender === 'me' ? 'Sen' : menuMessage.authorName || 'Üye',
              text: getMessagePreview(menuMessage),
            })
          }
          onPinToggle={() => {
            if (!onPinMessage) return;
            if (pinnedList.some((p) => p.id === menuMessage.id)) {
              onPinMessage(room.id, null, menuMessage.id);
            } else {
              onPinMessage(room.id, {
                id: menuMessage.id,
                text: getMessagePreview(menuMessage).slice(0, 180),
                authorName: menuMessage.sender === 'me' ? 'Sen' : menuMessage.authorName || 'Üye',
              });
            }
          }}
          onToggleStar={
            onToggleStarMessage
              ? () => onToggleStarMessage(menuMessage, room.tag)
              : undefined
          }
          onForward={
            onForwardMessage
              ? () => onForwardMessage(menuMessage, room.tag)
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
          currentName={currentUser?.name || 'Sen'}
          currentAvatar={currentUser?.avatar || ''}
          onToggleReaction={(emoji) =>
            onToggleEmojiReaction?.(room.id, reactionDetailMessage.id, emoji)
          }
          onOpenProfile={(uid) => onNavigate('contact-profile', uid)}
          onClose={() => setReactionDetailMessage(null)}
        />
      )}

      {/* Room Message Readers Modal */}
      {readersModalMessage && (
        <RoomReadersModal
          readers={getRoomMessageReaders(
            roomMembers,
            readersModalMessage.createdAtMs ?? 0,
            readersModalMessage.authorSlug || currentUid || undefined
          )}
          totalMembers={Math.max(roomMembers.length, room.memberIds?.length ?? room.activeCount)}
          messagePreview={getMessagePreview(readersModalMessage)}
          onOpenProfile={(uid) => onNavigate('contact-profile', uid)}
          onClose={() => setReadersModalMessage(null)}
        />
      )}

      {/* Multi-User Room Invite Modal */}
      {inviteModalOpen && (
        <InviteMembersModal
          roomTag={room.tag}
          candidates={cloudUsers.filter((u) => !(room.memberIds ?? []).includes(u.uid))}
          onClose={() => setInviteModalOpen(false)}
          onInvite={(uids) => {
            if (onBulkInviteMembers) {
              onBulkInviteMembers(room.id, uids);
            } else if (onInviteMember) {
              uids.forEach((uid) => {
                const found = cloudUsers.find((c) => c.uid === uid);
                if (found) onInviteMember(room.id, found);
              });
            }
          }}
        />
      )}

      {/* Shared Media Gallery Modal */}
      {mediaOpen && (
        <SharedMediaModal
          title={room.tag}
          messages={unblockedMessages}
          onClose={() => setMediaOpen(false)}
          onPreviewImage={(url, label) => {
            setMediaOpen(false);
            setPreviewImage({ url, label });
          }}
          onShowToast={onShowToast}
        />
      )}

      {/* Delete Confirmation */}
      {deleteTarget && (
        <DeleteConfirmModal
          previewText={getMessagePreview(deleteTarget)}
          canDeleteForEveryone={deleteTarget.sender === 'me' && Boolean(onDeleteMessage)}
          onCancel={() => setDeleteTarget(null)}
          onDeleteForMe={() => {
            onDeleteMessageForMe?.(room.id, deleteTarget.id);
            setDeleteTarget(null);
          }}
          onDeleteForEveryone={() => {
            onDeleteMessage?.(room.id, deleteTarget.id);
            setDeleteTarget(null);
          }}
        />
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
      {/* Pinned Messages List Modal */}
      {pinnedListOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Sabitlenen Mesajlar"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPinnedListOpen(false);
          }}
          className="skynet-backdrop-in fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="skynet-modal-in w-full max-w-md max-h-[75dvh] rounded-[28px] bg-surface-elevated border border-outline-variant p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Pin className="w-4 h-4 text-highlight-yellow" />
                <h2 className="text-[16px] font-semibold text-white">
                  Sabitlenen Mesajlar ({pinnedList.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPinnedListOpen(false)}
                aria-label="Kapat"
                className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {pinnedList.length === 0 ? (
              <p className="text-[13px] text-on-surface-variant text-center py-6">
                Bu odada henüz sabitlenmiş mesaj yok.
              </p>
            ) : (
              <div className="flex flex-col gap-2 overflow-y-auto pr-1">
                {pinnedList.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-start justify-between gap-2.5 p-3 rounded-[18px] bg-surface-container border border-outline-variant"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPinnedListOpen(false);
                        scrollToMessage(item.id);
                      }}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <p className="text-[12px] font-semibold text-highlight-yellow truncate">
                        {item.authorName}
                      </p>
                      <p className="text-[13px] text-white/90 line-clamp-3 mt-0.5">
                        {item.text || 'Mesaj'}
                      </p>
                    </button>
                    {onPinMessage && (
                      <button
                        type="button"
                        onClick={() => onPinMessage(room.id, null, item.id)}
                        aria-label="Sabitlemeyi kaldır"
                        className="w-8 h-8 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-on-surface-variant hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
