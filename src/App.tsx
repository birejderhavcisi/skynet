import { type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import type {
  ActiveSession,
  AppNotification,
  ChatMessage,
  ChatThreadSummary,
  ContactProfile,
  PinnedMessageSummary,
  ProfileState,
  Room,
  RouteName,
  SharedMediaItem,
  StoryItem,
  StoryUser,
} from './types';
import { BottomNav } from './components/BottomNav';
import { DesktopSidebar } from './components/DesktopSidebar';
import { InAppNotificationBanner } from './components/InAppNotificationBanner';
import { IncomingCallModal } from './components/IncomingCallModal';
import { OfflineIndicator } from './components/PWAUI';
import { SkyNetLogo } from './components/SkyNetLogo';
import { CreateRoomModal } from './components/modals/CreateRoomModal';
import { NewChatModal, type CloudDirectoryUser } from './components/modals/NewChatModal';
import { PollModal } from './components/modals/PollModal';
import { StoryCreatorModal } from './components/modals/StoryCreatorModal';
import { StoryViewerModal } from './components/modals/StoryViewerModal';
import { useFirebase } from './contexts/FirebaseContext';
import {
  subscribeIncomingCalls,
  updateCallSessionDoc,
  type CallSdpPayload,
  type CallSessionRecord,
} from './lib/callSignaling';
import {
  TYPING_TTL_MS,
  clearAllNotificationsDoc,
  createNotificationDoc,
  createRoomDoc,
  deleteDeviceSession,
  deleteDmMessageDoc,
  deleteNotificationDoc,
  deleteRoomDoc,
  deleteRoomMessageDoc,
  deleteStoryDoc,
  editDmMessageDoc,
  editRoomMessageDoc,
  ensureDmThread,
  ensureUserDocs,
  fetchRoomById,
  formatLastSeenLabel,
  getDmThreadId,
  hideDmMessageForMeDoc,
  hideRoomMessageForMeDoc,
  inviteUserToRoomDoc,
  isLegacyDefaultAvatar,
  isUserEffectivelyOnline,
  joinRoomByInviteCode,
  joinRoomDoc,
  leaveRoomDoc,
  markAllNotificationsReadDoc,
  markDmReadDoc,
  markNotificationReadDoc,
  markStoryViewedDoc,
  pinDmMessageDoc,
  pinRoomMessageDoc,
  publishStoryDoc,
  reactDmMessageDoc,
  reactRoomMessageDoc,
  reactStoryDoc,
  saveUserPublicPatch,
  saveUserSettingsPatch,
  sendDmMessageDoc,
  sendRoomMessageDoc,
  setDmTypingStatus,
  setRoomTypingStatus,
  setUserBlockDoc,
  subscribeBlockedByMe,
  subscribeDeviceSessions,
  subscribeDmMessages,
  subscribeDmTyping,
  subscribeMyDmThreads,
  subscribeMyPrivateRooms,
  subscribeNotifications,
  subscribePublicRooms,
  subscribePublicStories,
  subscribePublicUsersPresence,
  subscribeRoomDoc,
  subscribeRoomMessages,
  subscribeRoomTyping,
  updateRoomMetaDoc,
  updateUserPresence,
  upsertDeviceSession,
  voteRoomPollDoc,
  type DmThreadRecord,
  type PublicUserRecord,
  type TypingEntry,
} from './lib/firestoreSync';
import {
  applyPollVote,
  computeDmReadStatus,
  isPeerBlocked,
  isStoryActive,
  toggleUserReaction,
  validateRoomJoinCode,
} from './utils/chatLogic';
import { detectDeviceSession, formatSessionRelativeTime } from './utils/device';
import {
  getNotificationPermission,
  playNotificationChime,
  requestBrowserNotificationPermission,
  showBrowserNotification,
  type NotificationPermissionState,
} from './utils/notifications';
import { startIncomingRingtone } from './utils/ringtone';
import { ActiveChatView } from './views/ActiveChatView';
import { AuthView } from './views/AuthView';
import { CallView, type CallEndMeta } from './views/CallView';
import { ChatsView } from './views/ChatsView';
import { ContactProfileView } from './views/ContactProfileView';
import { HomeView } from './views/HomeView';
import { JoinRoomView } from './views/JoinRoomView';
import { ProfileView } from './views/ProfileView';
import { RoomChatView } from './views/RoomChatView';
import { RoomsView } from './views/RoomsView';

interface HistoryEntry {
  route: RouteName;
  chatId: string;
  roomId: string;
  contactSlug: string;
}

const EMPTY_PROFILE: ProfileState = {
  name: 'Kullanıcı',
  handle: '@kullanici',
  bio: '',
  avatar: '',
  status: 'Çevrimiçi',
  notificationsEnabled: true,
  roomInvitesEnabled: true,
  readReceiptsEnabled: true,
  blockedUsers: [],
  mutedChats: [],
  mutedRooms: [],
  clearedChats: {},
  sessions: [],
};

function nowTime() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export default function App() {
  const {
    user,
    emailVerified,
    authReady,
    authBusy,
    authError,
    authSuccess,
    clearAuthMessages,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    resendVerificationEmail,
    refreshEmailVerification,
    signOutFirebase,
  } = useFirebase();
  const deviceInfo = useMemo(() => detectDeviceSession(), []);

  const [profile, setProfile] = useState<ProfileState>(EMPTY_PROFILE);
  const [pinnedChatIds, setPinnedChatIds] = useState<string[]>([]);
  const [pinnedRoomIds, setPinnedRoomIds] = useState<string[]>([]);
  const [stories, setStories] = useState<StoryUser[]>([]);
  const [seenStoryIds, setSeenStoryIds] = useState<string[]>([]);
  const [remoteRooms, setRemoteRooms] = useState<Room[]>([]);
  const [privateRooms, setPrivateRooms] = useState<Room[]>([]);
  const [dmThreads, setDmThreads] = useState<DmThreadRecord[]>([]);
  const [dmMessages, setDmMessages] = useState<Record<string, ChatMessage[]>>({});
  const [roomMessages, setRoomMessages] = useState<Record<string, ChatMessage[]>>({});
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [blockedByUsers, setBlockedByUsers] = useState<string[]>([]);
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [unreadByThread, setUnreadByThread] = useState<Record<string, number>>({});
  const [unreadByRoom, setUnreadByRoom] = useState<Record<string, number>>({});
  const [dmMessageLimit, setDmMessageLimit] = useState<number>(80);
  const [roomMessageLimit, setRoomMessageLimit] = useState<number>(80);
  const [incomingCall, setIncomingCall] = useState<CallSessionRecord | null>(null);
  const [activeCallSession, setActiveCallSession] = useState<{
    callId: string | null;
    isCaller: boolean;
    offer: CallSdpPayload | null;
  }>({ callId: null, isCaller: true, offer: null });
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getNotificationPermission());

  // Cloud directory & typing state
  const [cloudUserRecords, setCloudUserRecords] = useState<PublicUserRecord[]>([]);
  const [presenceNow, setPresenceNow] = useState<number>(() => Date.now());
  const [activeRoomTyping, setActiveRoomTyping] = useState<TypingEntry[]>([]);
  const [activeDmTyping, setActiveDmTyping] = useState<TypingEntry[]>([]);
  const hydratedUidRef = useRef<string | null>(null);

  // Navigation state with real browser history synchronization
  const [route, setRoute] = useState<RouteName>('auth');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('');
  const [activeRoomId, setActiveRoomId] = useState<string>('');
  const [activeContactSlug, setActiveContactSlug] = useState<string>('');
  const [callMode, setCallMode] = useState<'audio' | 'video'>('audio');

  // Modals
  const [storyViewerIndex, setStoryViewerIndex] = useState<number | null>(null);
  const [storyViewerItemIdx, setStoryViewerItemIdx] = useState<number>(0);
  const [storyCreatorOpen, setStoryCreatorOpen] = useState(false);
  const [createRoomOpen, setCreateRoomOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [pollModalOpen, setPollModalOpen] = useState(false);
  const [bannerNotification, setBannerNotification] = useState<AppNotification | null>(null);

  // Toast
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Refs for fresh closures inside Firestore listeners and popstate
  const routeRef = useRef(route);
  routeRef.current = route;
  const activeChatIdRef = useRef(activeChatId);
  activeChatIdRef.current = activeChatId;
  const activeRoomIdRef = useRef(activeRoomId);
  activeRoomIdRef.current = activeRoomId;
  const activeContactSlugRef = useRef(activeContactSlug);
  activeContactSlugRef.current = activeContactSlug;
  const notificationsEnabledRef = useRef(profile.notificationsEnabled);
  notificationsEnabledRef.current = profile.notificationsEnabled;
  const blockedUsersRef = useRef<string[]>(profile.blockedUsers);
  blockedUsersRef.current = profile.blockedUsers;
  const blockedByUsersRef = useRef<string[]>(blockedByUsers);
  blockedByUsersRef.current = blockedByUsers;
  const mutedChatsRef = useRef<string[]>(profile.mutedChats ?? []);
  mutedChatsRef.current = profile.mutedChats ?? [];
  const mutedRoomsRef = useRef<string[]>(profile.mutedRooms ?? []);
  mutedRoomsRef.current = profile.mutedRooms ?? [];
  const cloudUserMapRef = useRef<Map<string, PublicUserRecord>>(new Map());
  const seenThreadStampsRef = useRef<Map<string, number> | null>(null);
  const publicRoomStampsRef = useRef<Map<string, number> | null>(null);
  const privateRoomStampsRef = useRef<Map<string, number> | null>(null);
  const seenNotifIdsRef = useRef<Set<string> | null>(null);
  const recentBannerRef = useRef<Map<string, number>>(new Map());
  const historyInitializedRef = useRef(false);

  const shouldEmitBanner = useCallback((fingerprint: string, windowMs = 15000) => {
    const now = Date.now();
    const map = recentBannerRef.current;
    map.forEach((ts, key) => {
      if (now - ts > windowMs) map.delete(key);
    });
    const last = map.get(fingerprint);
    if (last && now - last < windowMs) return false;
    map.set(fingerprint, now);
    return true;
  }, []);

  const showToast = useCallback(
    (message: string, category: 'action' | 'alert' = 'action') => {
      if (category === 'alert' && !notificationsEnabledRef.current) return;
      setToast(message);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const uid = user && emailVerified ? user.uid : null;

  const isPasswordProvider = useMemo(
    () => Boolean(user?.providerData.some((p) => p.providerId === 'password')),
    [user]
  );

  // Hydrate authenticated user profile, settings, device session, and stories
  useEffect(() => {
    if (!authReady) return;
    if (!user || !uid) {
      hydratedUidRef.current = null;
      seenThreadStampsRef.current = null;
      publicRoomStampsRef.current = null;
      privateRoomStampsRef.current = null;
      seenNotifIdsRef.current = null;
      recentBannerRef.current.clear();
      setProfile(EMPTY_PROFILE);
      setPinnedChatIds([]);
      setPinnedRoomIds([]);
      setStories([]);
      setSeenStoryIds([]);
      setRemoteRooms([]);
      setPrivateRooms([]);
      setDmThreads([]);
      setDmMessages({});
      setRoomMessages({});
      setNotifications([]);
      setBlockedByUsers([]);
      setActiveSessions([]);
      setUnreadByThread({});
      setUnreadByRoom({});
      setIncomingCall(null);
      setCloudUserRecords([]);
      setActiveRoomTyping([]);
      setActiveDmTyping([]);
      setActiveChatId('');
      setActiveRoomId('');
      setActiveContactSlug('');
      setHistory([]);
      setRoute('auth');
      return;
    }

    if (hydratedUidRef.current === uid) return;
    hydratedUidRef.current = uid;
    seenThreadStampsRef.current = null;
    publicRoomStampsRef.current = null;
    privateRoomStampsRef.current = null;
    seenNotifIdsRef.current = null;
    recentBannerRef.current.clear();
    setRoute((prev) => (prev === 'auth' ? 'home' : prev));
    let cachedAvatar = '';
    try {
      const storedAvatar = window.localStorage.getItem(`skynet_avatar_${uid}`) || '';
      if (isLegacyDefaultAvatar(storedAvatar)) {
        window.localStorage.removeItem(`skynet_avatar_${uid}`);
      } else {
        cachedAvatar = storedAvatar;
      }
      const savedSeen = window.localStorage.getItem(`skynet_seen_stories_${uid}`);
      if (savedSeen) {
        const parsed = JSON.parse(savedSeen);
        if (Array.isArray(parsed)) {
          setSeenStoryIds(parsed.filter((x): x is string => typeof x === 'string'));
        }
      }
    } catch {
      // ignore storage errors
    }
    setProfile((prev) => ({
      ...prev,
      name: prev.name === 'Kullanıcı' && user.displayName ? user.displayName : prev.name,
      avatar: cachedAvatar || user.photoURL || '',
    }));
    let cancelled = false;

    void (async () => {
      try {
        const hydrated = await ensureUserDocs(user, {
          ...EMPTY_PROFILE,
          name: user.displayName || 'Kullanıcı',
          avatar: cachedAvatar || user.photoURL || '',
        });
        if (cancelled) return;
        const rawHydratedAvatar = hydrated.profile.avatar || '';
        const cleanHydratedAvatar = isLegacyDefaultAvatar(rawHydratedAvatar)
          ? ''
          : rawHydratedAvatar;
        const resolvedAvatar =
          cleanHydratedAvatar || cachedAvatar || user.photoURL || '';
        try {
          if (resolvedAvatar) {
            window.localStorage.setItem(`skynet_avatar_${uid}`, resolvedAvatar);
          } else {
            window.localStorage.removeItem(`skynet_avatar_${uid}`);
          }
        } catch {
          // ignore quota errors
        }
        setProfile((prev) => ({
          ...prev,
          ...hydrated.profile,
          avatar: resolvedAvatar,
          mutedChats: hydrated.profile.mutedChats ?? [],
          mutedRooms: hydrated.profile.mutedRooms ?? [],
          clearedChats: hydrated.profile.clearedChats ?? {},
        }));
        setPinnedChatIds(hydrated.pinnedChats);
        setPinnedRoomIds(hydrated.pinnedRooms);

        await upsertDeviceSession(uid, deviceInfo);
      } catch (err) {
        console.error('Firestore hydration error:', err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, uid, deviceInfo]);

  // Live directory & online presence
  useEffect(() => {
    if (!authReady || !uid) return;
    return subscribePublicUsersPresence((records) => {
      setCloudUserRecords(records);
      setPresenceNow(Date.now());
    });
  }, [authReady, uid]);

  // Live stories across home & contact profiles
  useEffect(() => {
    if (!authReady || !uid) return;
    return subscribePublicStories(uid, setStories);
  }, [authReady, uid]);

  // Live public rooms + member's private rooms (all members see new rooms & pinned messages instantly)
  useEffect(() => {
    if (!authReady || !uid) return;
    const trackRoomActivity = (
      list: Room[],
      stampsRef: MutableRefObject<Map<string, number> | null>
    ) => {
      const prevStamps = stampsRef.current;
      if (prevStamps === null) {
        const init = new Map<string, number>();
        list.forEach((r) => init.set(r.id, r.lastMessageAtMs ?? 0));
        stampsRef.current = init;
        return;
      }
      list.forEach((r) => {
        const currentMs = r.lastMessageAtMs ?? 0;
        const prevMs = prevStamps.get(r.id) ?? 0;
        if (
          r.joined &&
          currentMs > 0 &&
          currentMs > prevMs &&
          r.lastSenderId &&
          r.lastSenderId !== uid
        ) {
          const viewingThisRoom =
            document.visibilityState === 'visible' &&
            routeRef.current === 'room-thread' &&
            activeRoomIdRef.current === r.id;
          const isMuted = mutedRoomsRef.current.includes(r.id);
          if (!viewingThisRoom) {
            setUnreadByRoom((uPrev) => ({
              ...uPrev,
              [r.id]: (uPrev[r.id] ?? 0) + 1,
            }));
            if (!isMuted && notificationsEnabledRef.current) {
              const notifId = `room-${r.id}-${currentMs}`;
              if (
                !seenNotifIdsRef.current?.has(notifId) &&
                shouldEmitBanner(`room|${r.id}|${currentMs}`, 20000) &&
                shouldEmitBanner(`room|${r.id}`, 4000)
              ) {
                seenNotifIdsRef.current?.add(notifId);
                const sender = cloudUserMapRef.current.get(r.lastSenderId);
                if (
                  !isPeerBlocked(blockedUsersRef.current, r.lastSenderId, sender?.handle) &&
                  !blockedByUsersRef.current.includes(r.lastSenderId)
                ) {
                  const title = `${r.tag}: ${r.lastActivity || 'Yeni mesaj'}`;
                  setBannerNotification({
                    id: notifId,
                    fromUid: r.lastSenderId,
                    title,
                    time: 'Şimdi',
                    unread: true,
                    type: 'room',
                    avatar: sender?.avatar,
                    targetRoute: 'room-thread',
                    targetId: r.id,
                  });
                  playNotificationChime();
                  try {
                    navigator.vibrate?.([80, 40, 80]);
                  } catch {
                    // ignore
                  }
                  void showBrowserNotification({
                    title: `${r.tag} · SkyNet`,
                    body: r.lastActivity || 'Yeni oda mesajı',
                    tag: r.id,
                    icon: sender?.avatar,
                    kind: 'room',
                    targetRoute: 'room-thread',
                    targetId: r.id,
                  });
                }
              }
            }
          }
        }
        prevStamps.set(r.id, Math.max(prevMs, currentMs));
      });
    };

    const unsubPublic = subscribePublicRooms(
      [],
      (list) => {
        trackRoomActivity(list, publicRoomStampsRef);
        setRemoteRooms(list);
      },
      uid
    );
    const unsubPrivate = subscribeMyPrivateRooms(uid, [], (list) => {
      trackRoomActivity(list, privateRoomStampsRef);
      setPrivateRooms(list);
    });
    return () => {
      unsubPublic();
      unsubPrivate();
    };
  }, [authReady, uid, shouldEmitBanner]);

  // Live incoming WebRTC calls listener
  useEffect(() => {
    if (!authReady || !uid) {
      setIncomingCall(null);
      return;
    }
    return subscribeIncomingCalls(uid, (calls) => {
      const next = calls.find((c) => {
        const caller = cloudUserMapRef.current.get(c.callerId);
        return (
          !isPeerBlocked(blockedUsersRef.current, c.callerId, caller?.handle) &&
          !blockedByUsersRef.current.includes(c.callerId)
        );
      });
      setIncomingCall((prev) => {
        if (next && (!prev || prev.id !== next.id)) {
          if (document.visibilityState !== 'visible' && notificationsEnabledRef.current) {
            const caller = cloudUserMapRef.current.get(next.callerId);
            void showBrowserNotification({
              title: next.callerName || caller?.name || 'Gelen Arama',
              body:
                next.mode === 'video'
                  ? 'Görüntülü arama geliyor…'
                  : 'Sesli arama geliyor…',
              tag: next.id,
              icon: caller?.avatar || next.callerAvatar,
              kind: 'call',
              requireInteraction: true,
            });
          }
        }
        return next ?? null;
      });
    });
  }, [authReady, uid]);

  // Play pleasant looping ringtone while an incoming call is waiting to be answered
  useEffect(() => {
    if (!incomingCall || route === 'call') return;
    const handle = startIncomingRingtone();
    return () => {
      handle.stop();
    };
  }, [incomingCall, route]);

  // Live bidirectional DM threads (both participants immediately see every thread)
  useEffect(() => {
    if (!authReady || !uid) return;
    return subscribeMyDmThreads(uid, (threads) => {
      const prevStamps = seenThreadStampsRef.current;
      if (prevStamps === null) {
        const initialStamps = new Map<string, number>();
        threads.forEach((t) => initialStamps.set(t.id, t.lastMessageAtMs));
        seenThreadStampsRef.current = initialStamps;
      } else {
        threads.forEach((t) => {
          const msgMs = t.lastMessageAtMs;
          const prevMs = prevStamps.get(t.id) ?? 0;
          if (
            msgMs > 0 &&
            msgMs > prevMs &&
            t.lastSenderId &&
            t.lastSenderId !== uid &&
            t.lastMessage
          ) {
            const peer = cloudUserMapRef.current.get(t.peerUid);
            if (
              isPeerBlocked(blockedUsersRef.current, t.peerUid, peer?.handle) ||
              blockedByUsersRef.current.includes(t.peerUid)
            ) {
              prevStamps.set(t.id, msgMs);
              return;
            }
            const viewingThisChat =
              document.visibilityState === 'visible' &&
              routeRef.current === 'chat-thread' &&
              activeChatIdRef.current === t.id;

            if (viewingThisChat) {
              void markDmReadDoc(t.id, uid);
            } else {
              const isMuted = mutedChatsRef.current.includes(t.id);
              const peerName = peer?.name || 'Yeni Mesaj';
              setUnreadByThread((uPrev) => ({
                ...uPrev,
                [t.id]: (uPrev[t.id] ?? 0) + 1,
              }));
              if (!isMuted && notificationsEnabledRef.current) {
                const notifId = `dm-${t.id}-${msgMs}`;
                if (
                  !seenNotifIdsRef.current?.has(notifId) &&
                  shouldEmitBanner(`dm|${t.id}`, 12000)
                ) {
                  seenNotifIdsRef.current?.add(notifId);
                  const notifTitle = `${peerName}: ${t.lastMessage}`;
                  const bannerItem: AppNotification = {
                    id: notifId,
                    fromUid: t.peerUid,
                    title: notifTitle,
                    time: 'Şimdi',
                    unread: true,
                    type: 'dm',
                    avatar: peer?.avatar,
                    targetRoute: 'chat-thread',
                    targetId: t.id,
                  };
                  setBannerNotification(bannerItem);
                  playNotificationChime();
                  try {
                    navigator.vibrate?.([80, 40, 80]);
                  } catch {
                    // Ignore unsupported vibrate
                  }
                  void showBrowserNotification({
                    title: peerName,
                    body: t.lastMessage,
                    tag: t.id,
                    icon: peer?.avatar,
                    kind: 'dm',
                    targetRoute: 'chat-thread',
                    targetId: t.id,
                  });
                }
              }
            }
          }
          prevStamps.set(t.id, Math.max(prevMs, msgMs));
        });
      }
      setDmThreads(threads);
    });
  }, [authReady, uid, shouldEmitBanner]);

  // Live device active sessions
  useEffect(() => {
    if (!authReady || !uid) return;
    return subscribeDeviceSessions(
      uid,
      deviceInfo.sessionId,
      formatSessionRelativeTime,
      setActiveSessions
    );
  }, [authReady, uid, deviceInfo.sessionId]);

  // Live persistent notifications (shows offline-received invites/replies/reactions/calls immediately)
  useEffect(() => {
    if (!authReady || !uid) return;
    return subscribeNotifications(uid, (items) => {
      if (seenNotifIdsRef.current === null) {
        seenNotifIdsRef.current = new Set(items.map((n) => n.id));
      } else {
        items.forEach((n) => {
          if (seenNotifIdsRef.current?.has(n.id)) return;
          seenNotifIdsRef.current?.add(n.id);
          if (!n.unread || !notificationsEnabledRef.current) return;
          const sender = n.fromUid ? cloudUserMapRef.current.get(n.fromUid) : undefined;
          if (
            n.fromUid &&
            (isPeerBlocked(blockedUsersRef.current, n.fromUid, sender?.handle) ||
              blockedByUsersRef.current.includes(n.fromUid))
          ) {
            return;
          }
          if (n.type === 'dm' && n.targetId && mutedChatsRef.current.includes(n.targetId)) {
            return;
          }
          if (n.type === 'room' && n.targetId && mutedRoomsRef.current.includes(n.targetId)) {
            return;
          }
          const viewingDm =
            n.type === 'dm' &&
            routeRef.current === 'chat-thread' &&
            activeChatIdRef.current === n.targetId;
          const viewingRoom =
            n.type === 'room' &&
            routeRef.current === 'room-thread' &&
            activeRoomIdRef.current === n.targetId;
          if (viewingDm || viewingRoom) return;
          // Suppress duplicate banner/chime if the live DM or room listener just alerted for this target
          if (!shouldEmitBanner(`${n.type}|${n.targetId || n.id}`, 12000)) return;
          setBannerNotification({ ...n, avatar: sender?.avatar || n.avatar });
          playNotificationChime();
          void showBrowserNotification({
            title: n.type === 'invite' ? 'Oda Daveti · SkyNet' : 'SkyNet',
            body: n.title,
            tag: n.targetId || n.id,
            icon: sender?.avatar || n.avatar,
            kind: n.type === 'dm' ? 'dm' : n.type === 'room' ? 'room' : 'invite',
            targetRoute:
              n.targetRoute === 'chat-thread' ||
              n.targetRoute === 'room-thread' ||
              n.targetRoute === 'chats' ||
              n.targetRoute === 'rooms'
                ? n.targetRoute
                : 'home',
            targetId: n.targetId,
          });
        });
      }
      setNotifications(items);
    });
  }, [authReady, uid, shouldEmitBanner]);

  // Live list of users who blocked me (masks their avatar/online/stories and stops calls/messages)
  useEffect(() => {
    if (!authReady || !uid) {
      setBlockedByUsers([]);
      return;
    }
    return subscribeBlockedByMe(uid, setBlockedByUsers);
  }, [authReady, uid]);

  // Presence & session heartbeat
  useEffect(() => {
    if (!authReady || !uid) return;
    void updateUserPresence(uid, document.visibilityState === 'visible');

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void updateUserPresence(uid, true);
        void upsertDeviceSession(uid, deviceInfo);
      }
    }, 90 * 1000);

    const clockTick = window.setInterval(() => {
      setPresenceNow(Date.now());
    }, 30 * 1000);

    const handleVisibility = () => {
      const visible = document.visibilityState === 'visible';
      void updateUserPresence(uid, visible);
      if (visible) {
        void upsertDeviceSession(uid, deviceInfo);
        setNotificationPermission(getNotificationPermission());
      }
    };
    const handlePageHide = () => {
      void updateUserPresence(uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.clearInterval(heartbeat);
      window.clearInterval(clockTick);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [authReady, uid, deviceInfo]);

  // Browser / device Back button synchronization
  useEffect(() => {
    if (!authReady || !uid) return;

    const currentEntry: HistoryEntry = {
      route: routeRef.current,
      chatId: activeChatIdRef.current,
      roomId: activeRoomIdRef.current,
      contactSlug: activeContactSlugRef.current,
    };
    if (!historyInitializedRef.current) {
      historyInitializedRef.current = true;
      window.history.replaceState(currentEntry, '');
    }

    const handlePopState = (event: PopStateEvent) => {
      // Close any open modal first on Back press
      if (storyViewerIndex !== null) {
        setStoryViewerIndex(null);
        return;
      }
      if (storyCreatorOpen) {
        setStoryCreatorOpen(false);
        return;
      }
      if (createRoomOpen) {
        setCreateRoomOpen(false);
        return;
      }
      if (newChatOpen) {
        setNewChatOpen(false);
        return;
      }
      if (pollModalOpen) {
        setPollModalOpen(false);
        return;
      }

      const state = event.state as HistoryEntry | null;
      if (state && state.route && state.route !== 'auth') {
        setActiveChatId(state.chatId || '');
        setActiveRoomId(state.roomId || '');
        setActiveContactSlug(state.contactSlug || '');
        setRoute(state.route);
        setHistory((prev) => prev.slice(0, -1));
        window.scrollTo({ top: 0 });
      } else {
        setRoute('home');
        setHistory([]);
        window.scrollTo({ top: 0 });
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [
    authReady,
    uid,
    storyViewerIndex,
    storyCreatorOpen,
    createRoomOpen,
    newChatOpen,
    pollModalOpen,
  ]);

  // Navigate directly to the target chat/room when clicking a browser or PWA notification
  useEffect(() => {
    if (!authReady || !uid) return;
    const allowedRoutes: RouteName[] = ['chat-thread', 'room-thread', 'chats', 'rooms', 'home'];
    const handleNotifTarget = (targetRoute?: string, targetId?: string) => {
      if (!targetRoute || !allowedRoutes.includes(targetRoute as RouteName)) return;
      const r = targetRoute as RouteName;
      if (r === 'chat-thread' && targetId) {
        setActiveChatId(targetId);
        setRoute('chat-thread');
      } else if (r === 'room-thread' && targetId) {
        setActiveRoomId(targetId);
        setRoute('room-thread');
      } else {
        setRoute(r);
      }
      window.scrollTo({ top: 0 });
    };

    try {
      const params = new URLSearchParams(window.location.search);
      const openRoute = params.get('open');
      const openId = params.get('id') || undefined;
      if (openRoute) {
        handleNotifTarget(openRoute, openId);
        params.delete('open');
        params.delete('id');
        const nextQuery = params.toString();
        window.history.replaceState(
          window.history.state,
          '',
          `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`
        );
      }
    } catch {
      // ignore URL parsing errors
    }

    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data as { type?: string; data?: { targetRoute?: string; targetId?: string } } | null;
      if (msg?.type === 'SKYNET_NOTIFICATION_CLICK') {
        handleNotifTarget(msg.data?.targetRoute, msg.data?.targetId);
      }
    };
    const onSwMessage = (event: MessageEvent) => {
      const msg = event.data as { type?: string; data?: { targetRoute?: string; targetId?: string } } | null;
      if (msg?.type === 'SKYNET_NOTIFICATION_CLICK') {
        handleNotifTarget(msg.data?.targetRoute, msg.data?.targetId);
      }
    };

    window.addEventListener('message', onWindowMessage);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', onSwMessage);
    }
    return () => {
      window.removeEventListener('message', onWindowMessage);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('message', onSwMessage);
      }
    };
  }, [authReady, uid]);

  // Live room messages, typing & deletion watcher (evicts all members immediately if owner deletes room)
  useEffect(() => {
    if (!authReady || !uid || route !== 'room-thread' || !activeRoomId) {
      setActiveRoomTyping([]);
      return;
    }
    const unsubRoom = subscribeRoomDoc(
      activeRoomId,
      uid,
      (updatedRoom) => {
        const setter = updatedRoom.privacy === 'private' ? setPrivateRooms : setRemoteRooms;
        setter((prev) =>
          prev.some((r) => r.id === updatedRoom.id)
            ? prev.map((r) => (r.id === updatedRoom.id ? { ...r, ...updatedRoom } : r))
            : [updatedRoom, ...prev]
        );
      },
      () => {
        setRemoteRooms((prev) => prev.filter((r) => r.id !== activeRoomId));
        setPrivateRooms((prev) => prev.filter((r) => r.id !== activeRoomId));
        setRoomMessages((prev) => {
          if (!(activeRoomId in prev)) return prev;
          const next = { ...prev };
          delete next[activeRoomId];
          return next;
        });
        setUnreadByRoom((prev) => {
          if (!(activeRoomId in prev)) return prev;
          const next = { ...prev };
          delete next[activeRoomId];
          return next;
        });
        setActiveRoomTyping([]);
        if (routeRef.current === 'room-thread' && activeRoomIdRef.current === activeRoomId) {
          setRoute('rooms');
          showToast('Bu oda yönetici tarafından kapatıldı.');
        }
      }
    );
    const unsubMessages = subscribeRoomMessages(
      activeRoomId,
      uid,
      (msgs) => {
        setRoomMessages((prev) => ({ ...prev, [activeRoomId]: msgs }));
      },
      roomMessageLimit
    );
    const unsubTyping = subscribeRoomTyping(activeRoomId, uid, (entries) => {
      setActiveRoomTyping(entries);
    });
    return () => {
      unsubRoom();
      unsubMessages();
      unsubTyping();
      setActiveRoomTyping([]);
    };
  }, [authReady, uid, route, activeRoomId, roomMessageLimit, showToast]);

  // Live DM messages & typing (also subscribes on contact-profile so shared media/docs stay populated)
  useEffect(() => {
    if (!authReady || !uid) {
      setActiveDmTyping([]);
      return;
    }
    const targetThreadId =
      route === 'chat-thread' && activeChatId
        ? activeChatId
        : route === 'contact-profile' && activeContactSlug
          ? getDmThreadId(uid, activeContactSlug)
          : '';
    if (!targetThreadId) {
      setActiveDmTyping([]);
      return;
    }
    if (route === 'chat-thread') {
      void markDmReadDoc(targetThreadId, uid);
    }
    let lastMarkedReadMs = 0;
    const unsubMessages = subscribeDmMessages(
      targetThreadId,
      uid,
      (msgs) => {
        setDmMessages((prev) => ({ ...prev, [targetThreadId]: msgs }));
        if (route === 'chat-thread' && document.visibilityState === 'visible') {
          const lastPeerMsg = [...msgs].reverse().find((m) => m.sender === 'other');
          const peerMs = lastPeerMsg?.createdAtMs ?? 0;
          if (peerMs > lastMarkedReadMs) {
            lastMarkedReadMs = peerMs;
            void markDmReadDoc(targetThreadId, uid);
          }
        }
      },
      dmMessageLimit
    );
    const handleVisibilityMarkRead = () => {
      if (route === 'chat-thread' && document.visibilityState === 'visible') {
        void markDmReadDoc(targetThreadId, uid);
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityMarkRead);
    const unsubTyping =
      route === 'chat-thread'
        ? subscribeDmTyping(targetThreadId, uid, (entries) => {
            setActiveDmTyping(entries);
          })
        : () => {};
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityMarkRead);
      unsubMessages();
      unsubTyping();
      setActiveDmTyping([]);
    };
  }, [authReady, uid, route, activeChatId, activeContactSlug, dmMessageLimit]);

  // Expire stale typing indicators locally
  useEffect(() => {
    if (activeRoomTyping.length === 0 && activeDmTyping.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setActiveRoomTyping((prev) => {
        const next = prev.filter((e) => now - e.updatedAtMs <= TYPING_TTL_MS);
        return next.length === prev.length ? prev : next;
      });
      setActiveDmTyping((prev) => {
        const next = prev.filter((e) => now - e.updatedAtMs <= TYPING_TTL_MS);
        return next.length === prev.length ? prev : next;
      });
    }, 2000);
    return () => window.clearInterval(timer);
  }, [activeRoomTyping.length, activeDmTyping.length]);

  const cloudUserMap = useMemo(() => {
    const map = new Map<string, PublicUserRecord>();
    cloudUserRecords.forEach((rec) => map.set(rec.uid, rec));
    return map;
  }, [cloudUserRecords]);
  cloudUserMapRef.current = cloudUserMap;

  const isEitherBlocked = useCallback(
    (peerUid: string, peerHandle?: string) =>
      isPeerBlocked(profile.blockedUsers, peerUid, peerHandle) ||
      blockedByUsers.includes(peerUid),
    [profile.blockedUsers, blockedByUsers]
  );

  const cloudUsers = useMemo<CloudDirectoryUser[]>(
    () =>
      cloudUserRecords
        .filter((u) => u.uid !== uid && !isEitherBlocked(u.uid, u.handle))
        .map((u) => {
          const online = isUserEffectivelyOnline(u.isOnline, u.lastSeenMs, u.status, presenceNow);
          return {
            uid: u.uid,
            name: u.name,
            handle: u.handle,
            avatar: u.avatar,
            online,
            statusLabel: online ? 'Çevrimiçi' : formatLastSeenLabel(u.lastSeenMs, presenceNow),
          };
        }),
    [cloudUserRecords, uid, presenceNow, isEitherBlocked]
  );

  const liveStories = useMemo<StoryUser[]>(
    () =>
      stories
        .map((s) => {
          if (!s.isSelf) {
            const livePeer = cloudUserMap.get(s.slug);
            if (isEitherBlocked(s.slug, livePeer?.handle)) return null;
          }
          const activeItems = s.items.filter((item) =>
            isStoryActive(item.createdAtMs ?? 0, presenceNow)
          );
          if (activeItems.length === 0) return null;
          if (s.isSelf) {
            return {
              ...s,
              items: activeItems,
              name: profile.name,
              avatar: profile.avatar || user?.photoURL || '',
            };
          }
          const livePeer = cloudUserMap.get(s.slug);
          if (!livePeer) return { ...s, items: activeItems };
          return {
            ...s,
            items: activeItems,
            name: livePeer.name,
            avatar: livePeer.avatar,
          };
        })
        .filter((s): s is StoryUser => s !== null),
    [stories, cloudUserMap, profile.name, profile.avatar, user?.photoURL, presenceNow, isEitherBlocked]
  );

  const rooms = useMemo<Room[]>(() => {
    const merged = new Map<string, Room>();
    remoteRooms.forEach((r) => merged.set(r.id, r));
    privateRooms.forEach((r) => merged.set(r.id, r));
    return Array.from(merged.values()).map((r) => ({
      ...r,
      pinned: pinnedRoomIds.includes(r.id),
      unreadCount: unreadByRoom[r.id] ?? 0,
    }));
  }, [remoteRooms, privateRooms, pinnedRoomIds, unreadByRoom]);

  const displayChats = useMemo<ChatThreadSummary[]>(
    () =>
      dmThreads.map((t) => {
        const peer = cloudUserMap.get(t.peerUid);
        const masked = isEitherBlocked(t.peerUid, peer?.handle);
        const online = !masked && peer
          ? isUserEffectivelyOnline(peer.isOnline, peer.lastSeenMs, peer.status, presenceNow)
          : false;
        const readStatus = computeDmReadStatus({
          myUid: uid ?? '',
          peerUid: t.peerUid,
          lastSenderId: t.lastSenderId,
          lastMessageAtMs: t.lastMessageAtMs,
          peerLastReadMs: t.peerLastReadMs,
          readReceiptsEnabled: profile.readReceiptsEnabled,
        });
        return {
          id: t.id,
          contactSlug: t.peerUid,
          name: peer?.name || 'SkyNet Üyesi',
          avatar: masked ? '' : peer?.avatar || '',
          lastMessage: t.lastMessage || 'Sohbet başlatıldı',
          lastSenderId: t.lastSenderId,
          pinnedMessage: t.pinnedMessage,
          time: t.time,
          unreadCount: masked ? 0 : unreadByThread[t.id] ?? 0,
          online,
          pinned: pinnedChatIds.includes(t.id),
          readStatus,
        };
      }),
    [dmThreads, cloudUserMap, presenceNow, unreadByThread, pinnedChatIds, uid, profile.readReceiptsEnabled, isEitherBlocked]
  );

  const displayProfile = useMemo<ProfileState>(
    () => ({
      ...profile,
      sessions: activeSessions,
    }),
    [profile, activeSessions]
  );

  const pushHistoryEntry = useCallback((entry: HistoryEntry) => {
    try {
      window.history.pushState(entry, '');
    } catch {
      // Ignore sandboxed history errors
    }
  }, []);

  const handleStartCloudChat = useCallback(
    async (person: CloudDirectoryUser, firstMessage = '') => {
      if (!user) return;
      if (isPeerBlocked(profile.blockedUsers, person.uid, person.handle)) {
        showToast('Bu kişiyi engelledin. Önce engeli kaldır.');
        return;
      }
      if (blockedByUsers.includes(person.uid)) {
        showToast('Bu kullanıcıyla iletişim kurulamıyor.');
        return;
      }
      try {
        const expectedId = getDmThreadId(user.uid, person.uid);
        const alreadyKnown = dmThreads.some((t) => t.id === expectedId);
        const threadId = alreadyKnown
          ? expectedId
          : await ensureDmThread(user.uid, person.uid);

        const trimmedFirst = firstMessage.trim();
        const nowMs = Date.now();
        setDmThreads((prev) => {
          if (prev.some((t) => t.id === threadId)) return prev;
          return [
            {
              id: threadId,
              participantIds: [user.uid, person.uid].sort(),
              peerUid: person.uid,
              lastMessage: trimmedFirst || '',
              lastSenderId: trimmedFirst ? user.uid : undefined,
              lastMessageAtMs: nowMs,
              peerLastReadMs: 0,
              pinnedMessage: null,
              updatedAtMs: nowMs,
              time: nowTime(),
            },
            ...prev,
          ];
        });

        if (trimmedFirst) {
          const msg: ChatMessage = {
            id: `dm-init-${Date.now()}`,
            sender: 'me',
            text: trimmedFirst,
            time: nowTime(),
            type: 'text',
            createdAtMs: nowMs,
          };
          setDmMessages((prev) => ({
            ...prev,
            [threadId]: [...(prev[threadId] ?? []), msg],
          }));
          await sendDmMessageDoc(user, threadId, msg);
          void createNotificationDoc(person.uid, {
            id: `dm-${threadId}-${nowMs}`,
            fromUid: user.uid,
            title: `${profile.name}: ${trimmedFirst}`,
            type: 'dm',
            targetRoute: 'chat-thread',
            targetId: threadId,
          });
        }

        const entry: HistoryEntry = {
          route: 'chat-thread',
          chatId: threadId,
          roomId: activeRoomIdRef.current,
          contactSlug: person.uid,
        };
        setHistory((prev) => [
          ...prev.slice(-15),
          {
            route: routeRef.current,
            chatId: activeChatIdRef.current,
            roomId: activeRoomIdRef.current,
            contactSlug: activeContactSlugRef.current,
          },
        ]);
        pushHistoryEntry(entry);
        setDmMessageLimit(80);
        setUnreadByThread((prev) => ({ ...prev, [threadId]: 0 }));
        setNewChatOpen(false);
        setActiveChatId(threadId);
        setRoute('chat-thread');
        window.scrollTo({ top: 0 });
      } catch (err) {
        console.error('Start cloud chat error:', err);
        showToast('Sohbet başlatılamadı. Tekrar dene.');
      }
    },
    [user, profile.blockedUsers, blockedByUsers, profile.name, dmThreads, pushHistoryEntry, showToast]
  );

  const navigate = useCallback(
    (nextRoute: RouteName, targetId?: string) => {
      if (nextRoute === 'auth') {
        setRoute('auth');
        return;
      }

      // Clicking "Mesaj At" on a real member's profile passes peer uid instead of threadId
      if (nextRoute === 'chat-thread' && targetId && user && cloudUserMap.has(targetId) && !targetId.includes('__')) {
        const peer = cloudUserMap.get(targetId)!;
        void handleStartCloudChat({
          uid: peer.uid,
          name: peer.name,
          handle: peer.handle,
          avatar: peer.avatar,
        });
        return;
      }

      let nextChatId = activeChatIdRef.current;
      let nextRoomId = activeRoomIdRef.current;
      let nextContactSlug = activeContactSlugRef.current;

      if (nextRoute === 'chat-thread' && targetId) {
        nextChatId = targetId;
        setDmMessageLimit(80);
        setActiveChatId(targetId);
        setUnreadByThread((prev) => ({ ...prev, [targetId]: 0 }));
        if (user) void markDmReadDoc(targetId, user.uid);
      } else if ((nextRoute === 'room-thread' || nextRoute === 'join-room') && targetId) {
        nextRoomId = targetId;
        if (nextRoute === 'room-thread') {
          setRoomMessageLimit(80);
          setUnreadByRoom((prev) => ({ ...prev, [targetId]: 0 }));
        }
        setActiveRoomId(targetId);
      } else if (nextRoute === 'contact-profile' && targetId) {
        nextContactSlug = targetId;
        setActiveContactSlug(targetId);
      }

      const prevEntry: HistoryEntry = {
        route: routeRef.current,
        chatId: activeChatIdRef.current,
        roomId: activeRoomIdRef.current,
        contactSlug: activeContactSlugRef.current,
      };
      const nextEntry: HistoryEntry = {
        route: nextRoute,
        chatId: nextChatId,
        roomId: nextRoomId,
        contactSlug: nextContactSlug,
      };

      const changed =
        prevEntry.route !== nextEntry.route ||
        prevEntry.chatId !== nextEntry.chatId ||
        prevEntry.roomId !== nextEntry.roomId ||
        prevEntry.contactSlug !== nextEntry.contactSlug;

      if (changed) {
        setHistory((prev) => [...prev.slice(-15), prevEntry]);
        pushHistoryEntry(nextEntry);
      }

      setRoute(nextRoute);
      window.scrollTo({ top: 0 });
    },
    [user, cloudUserMap, handleStartCloudChat, pushHistoryEntry]
  );

  const goBack = useCallback(
    (fallback: RouteName) => {
      if (history.length > 0) {
        window.history.back();
        return;
      }
      setRoute(fallback);
      pushHistoryEntry({
        route: fallback,
        chatId: activeChatIdRef.current,
        roomId: activeRoomIdRef.current,
        contactSlug: activeContactSlugRef.current,
      });
      window.scrollTo({ top: 0 });
    },
    [history.length, pushHistoryEntry]
  );

  const handleMarkNotificationRead = useCallback(
    (id: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, unread: false } : n))
      );
      if (user) {
        void markNotificationReadDoc(user.uid, id);
      }
    },
    [user]
  );

  const handleMarkAllNotificationsRead = useCallback(() => {
    const unreadIds = notifications.filter((n) => n.unread).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    if (user && unreadIds.length > 0) {
      void markAllNotificationsReadDoc(user.uid, unreadIds);
    }
    showToast('Tüm bildirimler okundu');
  }, [notifications, user, showToast]);

  const handleDeleteNotification = useCallback(
    (id: string) => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (user) {
        void deleteNotificationDoc(user.uid, id).catch(() => {});
      }
    },
    [user]
  );

  const handleClearAllNotifications = useCallback(() => {
    const ids = notifications.map((n) => n.id);
    setNotifications([]);
    if (user && ids.length > 0) {
      void clearAllNotificationsDoc(user.uid, ids).catch(() => {});
    }
    showToast('Tüm bildirimler silindi');
  }, [notifications, user, showToast]);

  const handleOpenNotification = useCallback(
    (notif: AppNotification) => {
      if (!notif.id.startsWith('skynet-test') && notif.unread) {
        handleMarkNotificationRead(notif.id);
      }
      if (notif.type === 'invite') {
        const roomId = notif.targetId;
        const alreadyJoined = roomId
          ? rooms.some((r) => r.id === roomId && r.joined)
          : false;
        if (roomId && alreadyJoined) {
          navigate('room-thread', roomId);
          return;
        }
        // Private rooms require manually entering the invite code — never auto-join from notification click
        if (roomId && uid) {
          void fetchRoomById(roomId, uid).then((fetched) => {
            if (fetched && fetched.privacy === 'public') {
              setRemoteRooms((prev) => [fetched, ...prev.filter((r) => r.id !== fetched.id)]);
              navigate(fetched.joined ? 'room-thread' : 'join-room', fetched.id);
            } else {
              navigate('rooms');
              showToast("Özel odaya katılmak için 'Kod ile Katıl' bölümüne davet kodunu gir.");
            }
          });
          return;
        }
        navigate('rooms');
        showToast("Özel odaya katılmak için 'Kod ile Katıl' bölümüne davet kodunu gir.");
        return;
      }
      navigate(notif.targetRoute, notif.targetId);
    },
    [handleMarkNotificationRead, rooms, uid, navigate, showToast]
  );

  const handleMarkStorySeen = useCallback(
    (userId: string) => {
      setSeenStoryIds((prev) => {
        if (prev.includes(userId)) return prev;
        const next = [...prev, userId];
        if (uid) {
          try {
            window.localStorage.setItem(`skynet_seen_stories_${uid}`, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
        return next;
      });
    },
    [uid]
  );

  const handleDeleteStory = useCallback(
    (storyId: string) => {
      if (!user) return;
      const snapshot = stories;
      setStories((prev) =>
        prev
          .map((s) => (s.isSelf ? { ...s, items: s.items.filter((x) => x.id !== storyId) } : s))
          .filter((s) => s.items.length > 0)
      );
      void deleteStoryDoc(storyId)
        .then(() => {
          showToast('Hikaye silindi');
        })
        .catch((err) => {
          console.error('Delete story error:', err);
          setStories(snapshot);
          showToast('Hikaye silinemedi. Tekrar dene.');
        });
    },
    [user, stories, showToast]
  );

  const handleReactStory = useCallback(
    (storyOwner: StoryUser, item: StoryItem, emoji: string) => {
      if (!user) return;
      if (!storyOwner.isSelf && storyOwner.slug && isEitherBlocked(storyOwner.slug)) {
        showToast('Bu kullanıcıyla etkileşim kurulamıyor.');
        return;
      }
      const { reactions, reactionUsers, myReactions } = toggleUserReaction(
        item.reactionUsers,
        user.uid,
        emoji
      );
      const added = myReactions.includes(emoji);
      const prevReactions = item.reactions;
      const prevReactionUsers = item.reactionUsers;
      setStories((prev) =>
        prev.map((su) =>
          su.id !== storyOwner.id
            ? su
            : {
                ...su,
                items: su.items.map((it) =>
                  it.id === item.id ? { ...it, reactions, reactionUsers } : it
                ),
              }
        )
      );
      void reactStoryDoc(item.id, reactions, reactionUsers)
        .then(() => {
          if (added && !storyOwner.isSelf && storyOwner.slug) {
            void createNotificationDoc(storyOwner.slug, {
              id: `story-react-${item.id}-${user.uid}-${Date.now()}`,
              fromUid: user.uid,
              title: `${profile.name} hikayene ${emoji} tepkisi verdi`,
              type: 'story',
              targetRoute: 'home',
              targetId: storyOwner.slug,
            });
          }
          showToast(added ? `${emoji} tepkisi gönderildi` : `${emoji} tepkisi kaldırıldı`);
        })
        .catch((err) => {
          console.error('React story error:', err);
          setStories((prev) =>
            prev.map((su) =>
              su.id !== storyOwner.id
                ? su
                : {
                    ...su,
                    items: su.items.map((it) =>
                      it.id === item.id
                        ? { ...it, reactions: prevReactions, reactionUsers: prevReactionUsers }
                        : it
                    ),
                  }
            )
          );
          showToast('Tepki kaydedilemedi.');
        });
    },
    [user, profile.name, isEitherBlocked, showToast]
  );

  const handlePublishStory = useCallback(
    (item: StoryItem) => {
      const stampedItem: StoryItem = {
        ...item,
        createdAtMs: item.createdAtMs ?? Date.now(),
      };
      setStories((prev) => {
        const selfIdx = prev.findIndex((s) => s.isSelf);
        if (selfIdx !== -1) {
          const updated = [...prev];
          updated[selfIdx] = {
            ...updated[selfIdx],
            items: [...updated[selfIdx].items, stampedItem],
          };
          return updated;
        }
        return [
          {
            id: uid ? `story-${uid}` : 'story-self',
            slug: uid || 'self',
            name: profile.name,
            avatar: profile.avatar || user?.photoURL || '',
            isSelf: true,
            items: [stampedItem],
          },
          ...prev,
        ];
      });
      setStoryCreatorOpen(false);
      if (!user) {
        showToast('Hikayen paylaşıldı');
        return;
      }
      void publishStoryDoc(user, profile, item)
        .then(() => {
          showToast('Hikayen paylaşıldı');
        })
        .catch((err) => {
          console.error('Story publish error:', err);
          setStories((prev) =>
            prev
              .map((s) =>
                s.isSelf ? { ...s, items: s.items.filter((x) => x.id !== item.id) } : s
              )
              .filter((s) => s.items.length > 0)
          );
          showToast('Hikaye paylaşılamadı. Tekrar dene.');
        });
    },
    [profile, user, uid, showToast]
  );

  const handleCreateRoom = useCallback(
    (room: Room) => {
      if (!user) return;
      void (async () => {
        try {
          const { roomId: savedRoomId, inviteCode } = await createRoomDoc(user, profile, room);
          const normalizedRoom: Room = {
            ...room,
            id: savedRoomId,
            ownerId: user.uid,
            inviteCode,
            memberIds: [user.uid],
            joined: true,
          };
          if (normalizedRoom.privacy === 'private') {
            setPrivateRooms((prev) =>
              prev.some((r) => r.id === savedRoomId) ? prev : [normalizedRoom, ...prev]
            );
          } else {
            setRemoteRooms((prev) =>
              prev.some((r) => r.id === savedRoomId) ? prev : [normalizedRoom, ...prev]
            );
          }
          setCreateRoomOpen(false);
          setActiveRoomId(savedRoomId);
          navigate('room-thread', savedRoomId);
          showToast(
            normalizedRoom.privacy === 'private' && inviteCode
              ? `${room.tag} kuruldu · Davet kodu: ${inviteCode}`
              : `${room.tag} odası kuruldu`
          );
        } catch (err) {
          console.error('Create room error:', err);
          showToast('Oda oluşturulamadı. Tekrar dene.');
        }
      })();
    },
    [profile, user, navigate, showToast]
  );

  const handleJoinRoom = useCallback(
    (roomId: string, _username: string, roomCode: string) => {
      const targetRoom = rooms.find((r) => r.id === roomId);
      if (
        targetRoom &&
        !validateRoomJoinCode(targetRoom.privacy, targetRoom.inviteCode, targetRoom.tag, roomCode)
      ) {
        showToast('Davet kodu geçersiz.');
        return;
      }
      if (targetRoom && user) {
        const optimisticRoom: Room = {
          ...targetRoom,
          joined: true,
          memberIds: targetRoom.memberIds?.includes(user.uid)
            ? targetRoom.memberIds
            : [...(targetRoom.memberIds ?? []), user.uid],
        };
        const setter = targetRoom.privacy === 'private' ? setPrivateRooms : setRemoteRooms;
        setter((prev) => [optimisticRoom, ...prev.filter((r) => r.id !== roomId)]);
      }
      navigate('room-thread', roomId);
      if (user && targetRoom) {
        void joinRoomDoc(user, profile, targetRoom, roomCode)
          .then(() => {
            showToast('Odaya katıldın');
          })
          .catch((err) => {
            console.error('Join room error:', err);
            showToast('Odaya katılınamadı. Tekrar dene.');
          });
      }
    },
    [rooms, user, profile, navigate, showToast]
  );

  const handleJoinRoomByCode = useCallback(
    async (rawCode: string): Promise<void> => {
      if (!user || !emailVerified) {
        throw new Error('Önce doğrulanmış hesabınla giriş yap.');
      }
      try {
        const { roomId, roomTag, room } = await joinRoomByInviteCode(user, profile, rawCode);
        const joinedRoom = room ?? (await fetchRoomById(roomId, user.uid));
        if (joinedRoom) {
          const normalized: Room = {
            ...joinedRoom,
            joined: true,
            memberIds: joinedRoom.memberIds?.includes(user.uid)
              ? joinedRoom.memberIds
              : [...(joinedRoom.memberIds ?? []), user.uid],
          };
          const setter = normalized.privacy === 'private' ? setPrivateRooms : setRemoteRooms;
          setter((prev) => [normalized, ...prev.filter((r) => r.id !== roomId)]);
        }
        setActiveRoomId(roomId);
        navigate('room-thread', roomId);
        showToast(`${roomTag} odasına katıldın`);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Davet koduyla odaya katılınamadı.';
        showToast(msg);
        throw err instanceof Error ? err : new Error(msg);
      }
    },
    [user, emailVerified, profile, navigate, showToast]
  );

  const handleUpdateRoom = useCallback(
    (
      roomId: string,
      patch: { tag?: string; description?: string; privacy?: 'public' | 'private' }
    ) => {
      if (!user) return;
      const existingRoom = rooms.find((r) => r.id === roomId);
      void updateRoomMetaDoc(roomId, patch, existingRoom)
        .then((resolvedCode) => {
          const apply = (list: Room[]) =>
            list.map((r) =>
              r.id === roomId
                ? { ...r, ...patch, inviteCode: resolvedCode ?? r.inviteCode }
                : r
            );
          setRemoteRooms(apply);
          setPrivateRooms(apply);
          showToast('Oda bilgileri güncellendi');
        })
        .catch((err) => {
          console.error('Update room error:', err);
          showToast('Oda güncellenemedi.');
        });
    },
    [user, rooms, showToast]
  );

  const handleDeleteRoom = useCallback(
    (roomId: string) => {
      if (!user) return;
      const target = rooms.find((r) => r.id === roomId);
      void deleteRoomDoc(roomId, target?.inviteCode)
        .then(() => {
          setRemoteRooms((prev) => prev.filter((r) => r.id !== roomId));
          setPrivateRooms((prev) => prev.filter((r) => r.id !== roomId));
          navigate('rooms');
          showToast('Oda silindi');
        })
        .catch((err) => {
          console.error('Delete room error:', err);
          showToast('Oda silinemedi. Tekrar dene.');
        });
    },
    [user, rooms, navigate, showToast]
  );

  const handleLeaveRoom = useCallback(
    (roomId: string) => {
      const target = rooms.find((r) => r.id === roomId);
      navigate('rooms');
      if (user && target) {
        void leaveRoomDoc(user, target)
          .then(() => {
            showToast(`${target.tag} odasından ayrıldın`);
          })
          .catch((err) => {
            console.error('Leave room error:', err);
            showToast('Odadan ayrılınamadı.');
          });
      }
    },
    [rooms, user, navigate, showToast]
  );

  const handleInviteMember = useCallback(
    (roomId: string, member: CloudDirectoryUser) => {
      if (!user) return;
      const room = rooms.find((r) => r.id === roomId);
      if (!room) return;
      void inviteUserToRoomDoc({
        room,
        inviter: user,
        inviterProfile: profile,
        invitee: {
          uid: member.uid,
          name: member.name,
          handle: member.handle,
          avatar: member.avatar,
        },
      })
        .then(() => {
          const sysMsg: ChatMessage = {
            id: `sys-inv-${Date.now()}`,
            sender: 'system',
            type: 'system',
            text: `${member.name} odaya davet edildi.`,
            time: nowTime(),
          };
          void sendRoomMessageDoc(user, profile, roomId, sysMsg).catch(() => {});
          showToast(`${member.name} odaya davet edildi`, 'alert');
        })
        .catch((err) => {
          console.error('Invite member error:', err);
          showToast('Davet gönderilemedi. Tekrar dene.');
        });
    },
    [user, rooms, profile, showToast]
  );

  const handleStartNewChat = useCallback(
    (
      name: string,
      avatar: string,
      slug: string,
      firstMessage: string
    ) => {
      void handleStartCloudChat(
        {
          uid: slug,
          name,
          handle: name.toLowerCase().replace(/\s+/g, ''),
          avatar,
        },
        firstMessage
      );
    },
    [handleStartCloudChat]
  );

  const handleSendDm = useCallback(
    (chatId: string, msg: ChatMessage) => {
      if (!user || msg.sender !== 'me') return;
      const thread = dmThreads.find((t) => t.id === chatId);
      if (thread?.peerUid) {
        const peer = cloudUserMapRef.current.get(thread.peerUid);
        if (isEitherBlocked(thread.peerUid, peer?.handle)) {
          showToast('Bu kullanıcıya mesaj gönderilemiyor.');
          return;
        }
      }
      // Leave createdAtMs unset until Firestore serverTimestamp resolves so single tick -> gray double -> colored double works without clock skew.
      const optimisticMsg: ChatMessage = { ...msg, createdAtMs: undefined };
      setDmMessages((prev) => ({
        ...prev,
        [chatId]: [...(prev[chatId] ?? []), optimisticMsg],
      }));
      void sendDmMessageDoc(user, chatId, optimisticMsg)
        .then(() => {
          if (thread?.peerUid && thread.peerUid !== user.uid) {
            const preview =
              msg.text ||
              msg.docName ||
              msg.locationTitle ||
              (msg.type === 'voice' ? 'Sesli mesaj' : 'Fotoğraf');
            void createNotificationDoc(thread.peerUid, {
              id: `dm-${chatId}-${Date.now()}`,
              fromUid: user.uid,
              title: `${profile.name}: ${preview}`,
              type: 'dm',
              targetRoute: 'chat-thread',
              targetId: chatId,
            });
          }
        })
        .catch((err) => {
          console.error('Send DM error:', err);
          setDmMessages((prev) => ({
            ...prev,
            [chatId]: (prev[chatId] ?? []).filter((m) => m.id !== msg.id),
          }));
          showToast('Mesaj gönderilemedi. Tekrar dene.');
        });
    },
    [user, dmThreads, profile.name, isEitherBlocked, showToast]
  );

  const handleToggleDmEmojiReaction = useCallback(
    (chatId: string, msgId: string, emoji: string) => {
      if (!user) return;
      const targetMsg = (dmMessages[chatId] ?? []).find((m) => m.id === msgId);
      if (!targetMsg) return;
      const { reactions, reactionUsers, myReactions } = toggleUserReaction(
        targetMsg.reactionUsers,
        user.uid,
        emoji
      );
      const updatedMsg: ChatMessage = {
        ...targetMsg,
        reactions,
        reactionUsers,
        myReactions,
        liked: Boolean(myReactions.includes('❤️')),
      };
      setDmMessages((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] ?? []).map((m) => (m.id === msgId ? updatedMsg : m)),
      }));
      void reactDmMessageDoc(chatId, msgId, reactions, reactionUsers).catch((err) => {
        console.error('React DM error:', err);
        setDmMessages((prev) => ({
          ...prev,
          [chatId]: (prev[chatId] ?? []).map((m) => (m.id === msgId ? targetMsg : m)),
        }));
        showToast('Tepki kaydedilemedi.');
      });
    },
    [dmMessages, user, showToast]
  );

  const handleEditDm = useCallback(
    (chatId: string, msgId: string, newText: string) => {
      const snapshot = dmMessages[chatId] ?? [];
      setDmMessages((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] ?? []).map((m) =>
          m.id === msgId ? { ...m, text: newText, edited: true } : m
        ),
      }));
      if (user) {
        void editDmMessageDoc(chatId, msgId, newText)
          .then(() => {
            showToast('Mesaj düzenlendi');
          })
          .catch(() => {
            setDmMessages((prev) => ({ ...prev, [chatId]: snapshot }));
            showToast('Mesaj düzenlenemedi.');
          });
      }
    },
    [dmMessages, user, showToast]
  );

  const handleDeleteDm = useCallback(
    (chatId: string, msgId: string) => {
      const snapshot = dmMessages[chatId] ?? [];
      setDmMessages((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] ?? []).filter((m) => m.id !== msgId),
      }));
      if (user) {
        void deleteDmMessageDoc(chatId, msgId)
          .then(() => {
            showToast('Mesaj herkesten silindi');
          })
          .catch(() => {
            setDmMessages((prev) => ({ ...prev, [chatId]: snapshot }));
            showToast('Mesaj silinemedi.');
          });
      }
    },
    [dmMessages, user, showToast]
  );

  const handleDeleteDmForMe = useCallback(
    (chatId: string, msgId: string) => {
      const snapshot = dmMessages[chatId] ?? [];
      setDmMessages((prev) => ({
        ...prev,
        [chatId]: (prev[chatId] ?? []).filter((m) => m.id !== msgId),
      }));
      if (user) {
        void hideDmMessageForMeDoc(chatId, msgId, user.uid)
          .then(() => {
            showToast('Mesaj senden silindi');
          })
          .catch((err) => {
            console.error('Hide DM for me error:', err);
            setDmMessages((prev) => ({ ...prev, [chatId]: snapshot }));
            showToast('Mesaj gizlenemedi. Tekrar dene.');
          });
      }
    },
    [dmMessages, user, showToast]
  );

  const handleClearChat = useCallback(
    (chatId: string) => {
      const nowMs = Date.now();
      const nextCleared = { ...(profile.clearedChats ?? {}), [chatId]: nowMs };
      setProfile((prev) => ({ ...prev, clearedChats: nextCleared }));
      if (user) {
        void saveUserSettingsPatch(user.uid, { clearedChats: nextCleared }).catch(() => {});
      }
      showToast('Sohbet temizlendi');
    },
    [profile.clearedChats, user, showToast]
  );

  const handlePinDmMessage = useCallback(
    (chatId: string, pinned: PinnedMessageSummary | null) => {
      if (!user) return;
      const prevThreads = dmThreads;
      setDmThreads((prev) =>
        prev.map((t) => (t.id === chatId ? { ...t, pinnedMessage: pinned } : t))
      );
      void pinDmMessageDoc(chatId, pinned)
        .then(() => {
          showToast(pinned ? 'Mesaj sabitlendi' : 'Sabitleme kaldırıldı');
        })
        .catch(() => {
          setDmThreads(prevThreads);
          showToast('Sabitleme güncellenemedi');
        });
    },
    [user, dmThreads, showToast]
  );

  const handlePinRoomMessage = useCallback(
    (roomId: string, pinned: PinnedMessageSummary | null) => {
      if (!user) return;
      const prevRemote = remoteRooms;
      const prevPrivate = privateRooms;
      const apply = (list: Room[]) =>
        list.map((r) => (r.id === roomId ? { ...r, pinnedMessage: pinned } : r));
      setRemoteRooms(apply);
      setPrivateRooms(apply);
      void pinRoomMessageDoc(roomId, pinned)
        .then(() => {
          showToast(pinned ? 'Mesaj odaya sabitlendi' : 'Sabitleme kaldırıldı');
        })
        .catch(() => {
          setRemoteRooms(prevRemote);
          setPrivateRooms(prevPrivate);
          showToast('Sabitleme güncellenemedi');
        });
    },
    [user, remoteRooms, privateRooms, showToast]
  );

  const handleTogglePinChat = useCallback(
    (chatId: string) => {
      const exists = pinnedChatIds.includes(chatId);
      const next = exists
        ? pinnedChatIds.filter((id) => id !== chatId)
        : [...pinnedChatIds, chatId];
      setPinnedChatIds(next);
      if (user) {
        void saveUserSettingsPatch(user.uid, { pinnedChats: next }).catch(() => {});
      }
      showToast(exists ? 'Sabitleme kaldırıldı' : 'Sohbet sabitlendi');
    },
    [pinnedChatIds, user, showToast]
  );

  const handleTogglePinRoom = useCallback(
    (roomId: string) => {
      const exists = pinnedRoomIds.includes(roomId);
      const next = exists
        ? pinnedRoomIds.filter((id) => id !== roomId)
        : [...pinnedRoomIds, roomId];
      setPinnedRoomIds(next);
      if (user) {
        void saveUserSettingsPatch(user.uid, { pinnedRooms: next }).catch(() => {});
      }
      showToast(exists ? 'Sabitleme kaldırıldı' : 'Oda sabitlendi');
    },
    [pinnedRoomIds, user, showToast]
  );

  const handleToggleMuteChat = useCallback(
    (chatId: string, label?: string) => {
      const current = profile.mutedChats ?? [];
      const exists = current.includes(chatId);
      const next = exists ? current.filter((id) => id !== chatId) : [...current, chatId];
      setProfile((prev) => ({ ...prev, mutedChats: next }));
      if (user) {
        void saveUserSettingsPatch(user.uid, { mutedChats: next }).catch(() => {});
      }
      showToast(
        exists
          ? `${label || 'Sohbet'} bildirimleri açıldı`
          : `${label || 'Sohbet'} sessize alındı`
      );
    },
    [profile.mutedChats, user, showToast]
  );

  const handleToggleMuteRoom = useCallback(
    (roomId: string) => {
      const current = profile.mutedRooms ?? [];
      const exists = current.includes(roomId);
      const next = exists ? current.filter((id) => id !== roomId) : [...current, roomId];
      setProfile((prev) => ({ ...prev, mutedRooms: next }));
      if (user) {
        void saveUserSettingsPatch(user.uid, { mutedRooms: next }).catch(() => {});
      }
      showToast(exists ? 'Oda bildirimleri açıldı' : 'Oda sessize alındı');
    },
    [profile.mutedRooms, user, showToast]
  );

  const handleToggleRoomEmojiReaction = useCallback(
    (roomId: string, msgId: string, emoji: string) => {
      if (!user) return;
      const targetMsg = (roomMessages[roomId] ?? []).find((m) => m.id === msgId);
      if (!targetMsg) return;
      const { reactions, reactionUsers, myReactions } = toggleUserReaction(
        targetMsg.reactionUsers,
        user.uid,
        emoji
      );
      const updatedMsg: ChatMessage = {
        ...targetMsg,
        reactions,
        reactionUsers,
        myReactions,
        liked: Boolean(myReactions.includes('❤️')),
      };
      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] ?? []).map((m) => (m.id === msgId ? updatedMsg : m)),
      }));
      void reactRoomMessageDoc(roomId, msgId, reactions, reactionUsers).catch((err) => {
        console.error('React room error:', err);
        setRoomMessages((prev) => ({
          ...prev,
          [roomId]: (prev[roomId] ?? []).map((m) => (m.id === msgId ? targetMsg : m)),
        }));
        showToast('Tepki kaydedilemedi.');
      });
    },
    [roomMessages, user, showToast]
  );

  const handleEditRoomMsg = useCallback(
    (roomId: string, msgId: string, newText: string) => {
      const snapshot = roomMessages[roomId] ?? [];
      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] ?? []).map((m) =>
          m.id === msgId ? { ...m, text: newText, edited: true } : m
        ),
      }));
      if (user) {
        void editRoomMessageDoc(roomId, msgId, newText)
          .then(() => {
            showToast('Mesaj düzenlendi');
          })
          .catch(() => {
            setRoomMessages((prev) => ({ ...prev, [roomId]: snapshot }));
            showToast('Mesaj düzenlenemedi.');
          });
      }
    },
    [roomMessages, user, showToast]
  );

  const handleDeleteRoomMsg = useCallback(
    (roomId: string, msgId: string) => {
      const snapshot = roomMessages[roomId] ?? [];
      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] ?? []).filter((m) => m.id !== msgId),
      }));
      if (user) {
        void deleteRoomMessageDoc(roomId, msgId)
          .then(() => {
            showToast('Mesaj herkesten silindi');
          })
          .catch(() => {
            setRoomMessages((prev) => ({ ...prev, [roomId]: snapshot }));
            showToast('Mesaj silinemedi.');
          });
      }
    },
    [roomMessages, user, showToast]
  );

  const handleDeleteRoomMsgForMe = useCallback(
    (roomId: string, msgId: string) => {
      const snapshot = roomMessages[roomId] ?? [];
      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] ?? []).filter((m) => m.id !== msgId),
      }));
      if (user) {
        void hideRoomMessageForMeDoc(roomId, msgId, user.uid)
          .then(() => {
            showToast('Mesaj senden silindi');
          })
          .catch((err) => {
            console.error('Hide room message for me error:', err);
            setRoomMessages((prev) => ({ ...prev, [roomId]: snapshot }));
            showToast('Mesaj gizlenemedi. Tekrar dene.');
          });
      }
    },
    [roomMessages, user, showToast]
  );

  const handleReplyStory = useCallback(
    (storyOwner: StoryUser, item: StoryItem, text: string) => {
      if (!user || !storyOwner.slug || storyOwner.isSelf) {
        showToast('Hikaye yanıtı gönderilemedi');
        return;
      }
      if (isEitherBlocked(storyOwner.slug)) {
        showToast('Bu kullanıcıya mesaj gönderilemiyor.');
        return;
      }
      void (async () => {
        try {
          const threadId = await ensureDmThread(user.uid, storyOwner.slug);
          await sendDmMessageDoc(user, threadId, {
            id: `dm-story-${Date.now()}`,
            sender: 'me',
            text,
            time: nowTime(),
            type: 'text',
            quote: {
              author: `${storyOwner.name} · Hikaye`,
              text: item.caption || item.location || 'Hikaye',
            },
          });
          void createNotificationDoc(storyOwner.slug, {
            id: `story-reply-${item.id}-${Date.now()}`,
            fromUid: user.uid,
            title: `${profile.name} hikayene yanıt verdi: ${text}`,
            type: 'story',
            targetRoute: 'chat-thread',
            targetId: threadId,
          });
          showToast('Hikaye yanıtı gönderildi');
        } catch {
          showToast('Hikaye yanıtı gönderilemedi');
        }
      })();
    },
    [user, profile.name, isEitherBlocked, showToast]
  );

  const handleSendRoomMessage = useCallback(
    (roomId: string, msg: ChatMessage) => {
      if (!user || msg.sender !== 'me') return;
      const stampedMsg: ChatMessage = { ...msg, createdAtMs: msg.createdAtMs ?? Date.now() };
      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: [...(prev[roomId] ?? []), stampedMsg],
      }));
      void sendRoomMessageDoc(user, profile, roomId, stampedMsg).catch((err) => {
        console.error('Send room msg error:', err);
        setRoomMessages((prev) => ({
          ...prev,
          [roomId]: (prev[roomId] ?? []).filter((m) => m.id !== msg.id),
        }));
        showToast('Mesaj gönderilemedi. Tekrar dene.');
      });
    },
    [user, profile, showToast]
  );

  const handleCreatePoll = useCallback(
    (question: string, options: string[]) => {
      if (!activeRoomId) return;
      const msg: ChatMessage = {
        id: `rm-poll-${Date.now()}`,
        sender: 'me',
        type: 'poll',
        pollQuestion: question,
        pollOptions: options.map((label) => ({ label, votes: 0 })),
        pollVotes: {},
        time: nowTime(),
      };
      handleSendRoomMessage(activeRoomId, msg);
      setPollModalOpen(false);
      showToast('Anket paylaşıldı');
    },
    [activeRoomId, handleSendRoomMessage, showToast]
  );

  const handleVotePoll = useCallback(
    (roomId: string, msgId: string, optionIndex: number) => {
      if (!user) return;
      const targetMsg = (roomMessages[roomId] ?? []).find((m) => m.id === msgId);
      if (!targetMsg || !targetMsg.pollOptions) return;
      const { pollOptions, pollVotes, pollSelectedIndex } = applyPollVote(
        targetMsg.pollOptions,
        targetMsg.pollVotes,
        user.uid,
        optionIndex
      );
      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: (prev[roomId] ?? []).map((m) =>
          m.id === msgId
            ? { ...m, pollOptions, pollVotes, pollSelectedIndex }
            : m
        ),
      }));
      void voteRoomPollDoc(roomId, msgId, pollOptions, pollVotes).catch((err) => {
        console.error('Vote poll error:', err);
        setRoomMessages((prev) => ({
          ...prev,
          [roomId]: (prev[roomId] ?? []).map((m) => (m.id === msgId ? targetMsg : m)),
        }));
        showToast('Oy kaydedilemedi. Tekrar dene.');
      });
    },
    [roomMessages, user, showToast]
  );

  const handleStartCall = useCallback(
    (mode: 'audio' | 'video', contactSlug: string) => {
      const peer = cloudUserMapRef.current.get(contactSlug);
      if (isPeerBlocked(profile.blockedUsers, contactSlug, peer?.handle)) {
        showToast('Bu kişiyi engelledin. Önce engeli kaldır.');
        return;
      }
      if (blockedByUsers.includes(contactSlug)) {
        showToast('Bu kullanıcı aranamıyor.');
        return;
      }
      const newCallId = user ? `call-${Date.now()}-${user.uid.slice(0, 6)}` : null;
      setCallMode(mode);
      setActiveContactSlug(contactSlug);
      setActiveCallSession({ callId: newCallId, isCaller: true, offer: null });
      if (user && contactSlug && contactSlug !== user.uid) {
        void createNotificationDoc(contactSlug, {
          id: `call-${Date.now()}-${user.uid.slice(0, 6)}`,
          fromUid: user.uid,
          title: `${profile.name} seni ${mode === 'video' ? 'görüntülü' : 'sesli'} arıyor`,
          type: 'call',
          targetRoute: 'contact-profile',
          targetId: user.uid,
        });
      }
      const nextEntry: HistoryEntry = {
        route: 'call',
        chatId: activeChatIdRef.current,
        roomId: activeRoomIdRef.current,
        contactSlug,
      };
      setHistory((prev) => [
        ...prev.slice(-15),
        {
          route: routeRef.current === 'call' ? 'chat-thread' : routeRef.current,
          chatId: activeChatIdRef.current,
          roomId: activeRoomIdRef.current,
          contactSlug: activeContactSlugRef.current,
        },
      ]);
      pushHistoryEntry(nextEntry);
      setRoute('call');
    },
    [user, profile.blockedUsers, blockedByUsers, profile.name, pushHistoryEntry, showToast]
  );

  const handleAcceptIncomingCall = useCallback(() => {
    if (!incomingCall) return;
    const call = incomingCall;
    setIncomingCall(null);
    setCallMode(call.mode);
    setActiveContactSlug(call.callerId);
    setActiveCallSession({
      callId: call.id,
      isCaller: false,
      offer: call.offer ?? null,
    });
    const nextEntry: HistoryEntry = {
      route: 'call',
      chatId: activeChatIdRef.current,
      roomId: activeRoomIdRef.current,
      contactSlug: call.callerId,
    };
    setHistory((prev) => [
      ...prev.slice(-15),
      {
        route: routeRef.current === 'call' ? 'home' : routeRef.current,
        chatId: activeChatIdRef.current,
        roomId: activeRoomIdRef.current,
        contactSlug: activeContactSlugRef.current,
      },
    ]);
    pushHistoryEntry(nextEntry);
    setRoute('call');
  }, [incomingCall, pushHistoryEntry]);

  const logCallOutcomeToDm = useCallback(
    (peerUid: string, meta: CallEndMeta) => {
      if (!user || !meta.callId || !peerUid || peerUid === user.uid) return;
      const modeLabel = meta.mode === 'video' ? 'Görüntülü arama' : 'Sesli arama';
      let text = `${modeLabel} sona erdi`;
      if (meta.outcome === 'missed') {
        text = `Cevapsız ${meta.mode === 'video' ? 'görüntülü' : 'sesli'} arama`;
      } else if (meta.outcome === 'declined') {
        text = `Reddedilen ${meta.mode === 'video' ? 'görüntülü' : 'sesli'} arama`;
      } else if (meta.durationSeconds > 0) {
        const mm = String(Math.floor(meta.durationSeconds / 60)).padStart(2, '0');
        const ss = String(meta.durationSeconds % 60).padStart(2, '0');
        text = `${modeLabel} · ${mm}:${ss}`;
      }
      const sysMsg: ChatMessage = {
        id: `call-log-${meta.callId}`,
        sender: 'system',
        type: 'system',
        text,
        time: nowTime(),
      };
      void (async () => {
        try {
          const threadId = await ensureDmThread(user.uid, peerUid);
          await sendDmMessageDoc(user, threadId, sysMsg);
        } catch (err) {
          console.warn('Call log message warning:', err);
        }
      })();
    },
    [user]
  );

  const handleDeclineIncomingCall = useCallback(() => {
    if (!incomingCall) return;
    const call = incomingCall;
    setIncomingCall(null);
    void updateCallSessionDoc(call.id, { status: 'declined' }).catch(() => {});
    logCallOutcomeToDm(call.callerId, {
      callId: call.id,
      mode: call.mode,
      outcome: 'declined',
      durationSeconds: 0,
      shouldLog: true,
    });
  }, [incomingCall, logCallOutcomeToDm]);

  const handleUpdateProfile = useCallback(
    (patch: Partial<ProfileState>) => {
      const { handle: _ignoredHandle, ...safePatch } = patch;
      void _ignoredHandle;
      if (safePatch.name !== undefined) {
        const cleanName = safePatch.name.trim();
        if (!cleanName) {
          showToast('İsim boş bırakılamaz.');
          return;
        }
        safePatch.name = cleanName;
      }
      setProfile((prev) => ({ ...prev, ...safePatch }));
      if (user && safePatch.avatar !== undefined) {
        try {
          if (safePatch.avatar) {
            window.localStorage.setItem(`skynet_avatar_${user.uid}`, safePatch.avatar);
          } else {
            window.localStorage.removeItem(`skynet_avatar_${user.uid}`);
          }
        } catch {
          // ignore storage quota errors
        }
      }
      if (user) {
        const publicPatch: Partial<Pick<ProfileState, 'name' | 'bio' | 'avatar' | 'status'>> = {};
        if (safePatch.name !== undefined) publicPatch.name = safePatch.name;
        if (safePatch.bio !== undefined) publicPatch.bio = safePatch.bio;
        if (safePatch.avatar !== undefined) publicPatch.avatar = safePatch.avatar;
        if (safePatch.status !== undefined) publicPatch.status = safePatch.status;
        if (Object.keys(publicPatch).length > 0) {
          void saveUserPublicPatch(user.uid, publicPatch).catch(() => {});
        }
        const settingsPatch: Partial<{
          notificationsEnabled: boolean;
          roomInvitesEnabled: boolean;
          readReceiptsEnabled: boolean;
          blockedUsers: string[];
          mutedChats: string[];
          mutedRooms: string[];
          clearedChats: Record<string, number>;
        }> = {};
        if (typeof patch.notificationsEnabled === 'boolean') {
          settingsPatch.notificationsEnabled = patch.notificationsEnabled;
        }
        if (typeof patch.roomInvitesEnabled === 'boolean') {
          settingsPatch.roomInvitesEnabled = patch.roomInvitesEnabled;
        }
        if (typeof patch.readReceiptsEnabled === 'boolean') {
          settingsPatch.readReceiptsEnabled = patch.readReceiptsEnabled;
        }
        if (patch.blockedUsers !== undefined) settingsPatch.blockedUsers = patch.blockedUsers;
        if (patch.mutedChats !== undefined) settingsPatch.mutedChats = patch.mutedChats;
        if (patch.mutedRooms !== undefined) settingsPatch.mutedRooms = patch.mutedRooms;
        if (patch.clearedChats !== undefined) settingsPatch.clearedChats = patch.clearedChats;
        if (Object.keys(settingsPatch).length > 0) {
          void saveUserSettingsPatch(user.uid, settingsPatch).catch(() => {});
        }
      }
      if (typeof patch.notificationsEnabled === 'boolean') {
        showToast(patch.notificationsEnabled ? 'Bildirimler açıldı' : 'Bildirimler kapatıldı');
      } else if (typeof patch.roomInvitesEnabled === 'boolean') {
        showToast(patch.roomInvitesEnabled ? 'Oda davetleri açıldı' : 'Oda davetleri kapatıldı');
      } else if (typeof patch.readReceiptsEnabled === 'boolean') {
        showToast(patch.readReceiptsEnabled ? 'Okundu bilgisi açıldı' : 'Okundu bilgisi gizlendi');
      }
    },
    [user, showToast]
  );

  const handleToggleBlock = useCallback(
    (targetUidOrHandle: string) => {
      const target = targetUidOrHandle.trim();
      const exists = profile.blockedUsers.includes(target);
      const nextBlocked = exists
        ? profile.blockedUsers.filter((h) => h !== target)
        : [...profile.blockedUsers, target];
      setProfile((prev) => ({ ...prev, blockedUsers: nextBlocked }));
      const resolvedPeer =
        cloudUserMapRef.current.get(target) ??
        cloudUserRecords.find(
          (u) => u.handle.toLowerCase() === target.toLowerCase()
        );
      if (user) {
        void saveUserSettingsPatch(user.uid, { blockedUsers: nextBlocked }).catch(() => {});
        const targetUid = resolvedPeer?.uid ?? (!target.startsWith('@') ? target : '');
        if (targetUid && targetUid !== user.uid) {
          void setUserBlockDoc(user.uid, targetUid, !exists).catch(() => {});
        }
      }
      const label = resolvedPeer?.name || target;
      showToast(exists ? `${label} engeli kaldırıldı` : `${label} engellendi`);
    },
    [profile.blockedUsers, cloudUserRecords, user, showToast]
  );

  const handleUnblockUser = useCallback(
    (handleOrUid: string) => {
      const target = handleOrUid.trim();
      const nextBlocked = profile.blockedUsers.filter((h) => h !== target);
      setProfile((prev) => ({ ...prev, blockedUsers: nextBlocked }));
      const resolvedPeer =
        cloudUserMapRef.current.get(target) ??
        cloudUserRecords.find(
          (u) => u.handle.toLowerCase() === target.toLowerCase()
        );
      if (user) {
        void saveUserSettingsPatch(user.uid, { blockedUsers: nextBlocked }).catch(() => {});
        const targetUid = resolvedPeer?.uid ?? (!target.startsWith('@') ? target : '');
        if (targetUid && targetUid !== user.uid) {
          void setUserBlockDoc(user.uid, targetUid, false).catch(() => {});
        }
      }
      showToast(`${resolvedPeer?.name || target} engeli kaldırıldı`);
    },
    [profile.blockedUsers, cloudUserRecords, user, showToast]
  );

  const handleEndSession = useCallback(
    (sessionId: string) => {
      if (!user) return;
      setActiveSessions((prev) => prev.filter((s) => s.id !== sessionId));
      void deleteDeviceSession(user.uid, sessionId).catch(() => {});
      showToast('Oturum sonlandırıldı');
    },
    [user, showToast]
  );

  const handleChangePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (!user || !user.email) {
        throw new Error('Aktif şifreli oturum bulunamadı.');
      }
      const cred = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPassword);
    },
    [user]
  );

  const handleRequestNotificationPermission = useCallback(async () => {
    const result = await requestBrowserNotificationPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      showToast('Tarayıcı bildirim izni verildi');
      void showBrowserNotification({
        title: 'SkyNet Bildirimleri Açık',
        body: 'Yeni mesaj, oda ve aramalardan anında haberdar olacaksın.',
        tag: 'welcome',
        kind: 'system',
        targetRoute: 'chats',
      });
    } else if (result === 'denied') {
      showToast('Bildirim izni tarayıcıdan engellenmiş');
    }
  }, [showToast]);

  const handleSendTestNotification = useCallback(() => {
    const testId = `skynet-test-${Date.now()}`;
    setBannerNotification({
      id: testId,
      title: 'SkyNet: Gerçek zamanlı bildirimlerin çalışıyor!',
      time: 'Şimdi',
      unread: true,
      type: 'invite',
      targetRoute: 'chats',
    });
    playNotificationChime();
    try {
      navigator.vibrate?.([80, 40, 80]);
    } catch {
      // Ignore unsupported vibrate
    }
    if (notificationPermission === 'granted') {
      void showBrowserNotification({
        title: 'SkyNet · Bildirim Önizlemesi',
        body: 'Mesajlar, oda davetleri ve aramalar bu şekilde temiz ve gruplanmış görünecek.',
        tag: 'preview',
        icon: profile.avatar || undefined,
        kind: 'invite',
        targetRoute: 'chats',
      });
      showToast('Test bildirimi gönderildi');
    } else if (notificationPermission === 'default') {
      void handleRequestNotificationPermission();
    } else {
      showToast('Uygulama içi test bildirimi gösterildi');
    }
  }, [notificationPermission, handleRequestNotificationPermission, showToast, profile.avatar]);

  const handleGoogleLogin = useCallback(async () => {
    const signedIn = await signInWithGoogle();
    if (signedIn && signedIn.emailVerified) {
      setRoute('home');
      showToast(`Hoş geldin, ${signedIn.displayName || 'Kullanıcı'}!`);
    }
  }, [signInWithGoogle, showToast]);

  const handleEmailLogin = useCallback(
    async (email: string, password: string) => {
      const signedIn = await signInWithEmail(email, password);
      if (signedIn) {
        if (signedIn.emailVerified) {
          setRoute('home');
          showToast(`Hoş geldin, ${signedIn.displayName || 'Kullanıcı'}!`);
        } else {
          showToast('Devam etmek için e-posta adresini doğrula.');
        }
      }
    },
    [signInWithEmail, showToast]
  );

  const handleEmailSignUp = useCallback(
    async (name: string, email: string, password: string, username?: string) => {
      const created = await signUpWithEmail(name, email, password, username);
      if (created) {
        showToast('Doğrulama postası gönderildi.');
      }
    },
    [signUpWithEmail, showToast]
  );

  const handleSignOut = useCallback(() => {
    if (user && emailVerified) {
      void deleteDeviceSession(user.uid, deviceInfo.sessionId).catch(() => {});
      void updateUserPresence(user.uid, false).finally(() => {
        void signOutFirebase();
      });
    } else if (user) {
      void signOutFirebase();
    }
    historyInitializedRef.current = false;
    setRoute('auth');
    showToast('Oturum kapatıldı');
  }, [user, emailVerified, deviceInfo.sessionId, signOutFirebase, showToast]);

  const handleDmTypingChange = useCallback(
    (isTyping: boolean) => {
      if (!user || !activeChatId) return;
      void setDmTypingStatus(user, profile, activeChatId, isTyping);
    },
    [user, profile, activeChatId]
  );

  const handleRoomTypingChange = useCallback(
    (isTyping: boolean) => {
      if (!user || !activeRoomId) return;
      void setRoomTypingStatus(user, profile, activeRoomId, isTyping);
    },
    [user, profile, activeRoomId]
  );

  const totalUnreadChats = useMemo(
    () => displayChats.reduce((sum, c) => sum + c.unreadCount, 0),
    [displayChats]
  );

  const activeChat = useMemo(
    () => displayChats.find((c) => c.id === activeChatId) || displayChats[0],
    [displayChats, activeChatId]
  );

  const activeChatPresenceLabel = useMemo(() => {
    if (!activeChat) return undefined;
    const peer = cloudUserMap.get(activeChat.contactSlug);
    if (!peer) return undefined;
    return isUserEffectivelyOnline(peer.isOnline, peer.lastSeenMs, peer.status, presenceNow)
      ? 'Çevrimiçi'
      : formatLastSeenLabel(peer.lastSeenMs, presenceNow);
  }, [activeChat, cloudUserMap, presenceNow]);

  const activeRoom = useMemo(
    () =>
      rooms.find((r) => r.id === activeRoomId) ||
      (route === 'room-thread' ? undefined : rooms[0]),
    [rooms, activeRoomId, route]
  );

  const activeContact = useMemo<ContactProfile>(() => {
    const peer = cloudUserMap.get(activeContactSlug);
    const masked = isEitherBlocked(activeContactSlug, peer?.handle);
    if (peer) {
      const online = !masked && isUserEffectivelyOnline(
        peer.isOnline,
        peer.lastSeenMs,
        peer.status,
        presenceNow
      );
      return {
        slug: peer.uid,
        name: peer.name,
        handle: peer.handle,
        avatar: masked ? '' : peer.avatar,
        bio: masked ? '' : peer.bio || 'SkyNet üyesi',
        online,
        statusText: masked
          ? ''
          : online
            ? 'Çevrimiçi'
            : formatLastSeenLabel(peer.lastSeenMs, presenceNow),
      };
    }
    const matchingChat = displayChats.find((c) => c.contactSlug === activeContactSlug);
    return {
      slug: activeContactSlug || 'member',
      name: matchingChat?.name || 'SkyNet Üyesi',
      handle: matchingChat ? `@${matchingChat.name.toLowerCase().replace(/\s+/g, '')}` : '@skynet',
      avatar: masked ? '' : matchingChat?.avatar || '',
      bio: masked ? '' : 'SkyNet üyesi',
      online: !masked && Boolean(matchingChat?.online),
      statusText: masked ? '' : matchingChat?.online ? 'Çevrimiçi' : 'Çevrimdışı',
    };
  }, [cloudUserMap, activeContactSlug, presenceNow, displayChats, isEitherBlocked]);

  const visibleNotifications = useMemo(() => {
    if (!profile.notificationsEnabled) return [];
    return notifications
      .filter((n) => {
        if (!profile.roomInvitesEnabled && n.type === 'invite') return false;
        if (n.fromUid) {
          const sender = cloudUserMap.get(n.fromUid);
          if (isEitherBlocked(n.fromUid, sender?.handle)) return false;
        }
        return true;
      })
      .map((n) => {
        const sender = n.fromUid ? cloudUserMap.get(n.fromUid) : undefined;
        return sender ? { ...n, avatar: sender.avatar } : n;
      });
  }, [
    notifications,
    profile.notificationsEnabled,
    profile.roomInvitesEnabled,
    isEitherBlocked,
    cloudUserMap,
  ]);

  const activeDmThread = useMemo(
    () => (activeChat ? dmThreads.find((t) => t.id === activeChat.id) : undefined),
    [activeChat, dmThreads]
  );

  const activeChatMessages = useMemo(() => {
    if (!activeChat) return [];
    const raw = dmMessages[activeChat.id] ?? [];
    const clearedAt = profile.clearedChats?.[activeChat.id] ?? 0;
    return clearedAt > 0 ? raw.filter((m) => (m.createdAtMs ?? 0) > clearedAt) : raw;
  }, [activeChat, dmMessages, profile.clearedChats]);

  const activeContactThreadId = useMemo(
    () => (user && activeContactSlug ? getDmThreadId(user.uid, activeContactSlug) : ''),
    [user, activeContactSlug]
  );

  const contactThreadMessages = useMemo(() => {
    if (!activeContactThreadId) return [];
    return dmMessages[activeContactThreadId] ?? [];
  }, [activeContactThreadId, dmMessages]);

  const activeContactCommonRooms = useMemo(
    () =>
      rooms.filter(
        (r) =>
          Boolean(uid) &&
          Boolean(activeContact.slug) &&
          Boolean(r.memberIds?.includes(uid!)) &&
          Boolean(r.memberIds?.includes(activeContact.slug))
      ),
    [rooms, uid, activeContact.slug]
  );

  const dynamicSharedMedia = useMemo<SharedMediaItem[]>(
    () =>
      contactThreadMessages
        .filter((m) => (m.type === 'image' || m.type === 'layered-image') && m.mediaUrl)
        .reverse()
        .map((m) => ({
          id: m.id,
          src: m.mediaUrl as string,
          alt: m.mediaLabel || 'Paylaşılan fotoğraf',
          date: `Bugün · ${m.time}`,
          liked: Boolean(m.liked),
        })),
    [contactThreadMessages]
  );

  const dynamicSharedDocs = useMemo(
    () =>
      contactThreadMessages
        .filter((m) => m.type === 'document' && m.docName)
        .reverse()
        .map((m) => ({
          id: m.id,
          name: m.docName as string,
          meta: `${m.docSize || 'Dosya'} · Bugün ${m.time}`,
          data: m.docData,
        })),
    [contactThreadMessages]
  );

  const activeContactStoryIndex = useMemo(
    () => liveStories.findIndex((s) => s.slug === activeContact.slug),
    [liveStories, activeContact.slug]
  );
  const activeContactStoryUser =
    activeContactStoryIndex >= 0 ? liveStories[activeContactStoryIndex] : null;

  const handleOpenProfileFromStory = useCallback(
    (slug: string, isSelf?: boolean) => {
      if (isSelf) {
        navigate('profile');
      } else {
        navigate('contact-profile', slug);
      }
    },
    [navigate]
  );

  const handleStoryView = useCallback(
    (storyId: string) => {
      if (uid) void markStoryViewedDoc(storyId, uid);
    },
    [uid]
  );

  // Loading splash while Firebase Auth resolves
  if (!authReady) {
    return (
      <div className="min-h-dvh w-full bg-background flex flex-col items-center justify-center gap-4 text-white">
        <SkyNetLogo className="w-16 h-16 animate-pulse" />
        <p className="text-[13px] text-on-surface-variant">Bağlanıyor...</p>
      </div>
    );
  }

  // Strict Auth + Email Verification Gate: everyone enters through Login/SignUp/Verify first
  if (!user || !emailVerified) {
    return (
      <div className="w-full min-h-dvh bg-background text-white">
        <OfflineIndicator />
        <AuthView
          onGoogleLogin={handleGoogleLogin}
          onEmailLogin={handleEmailLogin}
          onEmailSignUp={handleEmailSignUp}
          onPasswordReset={sendPasswordReset}
          onResendVerification={resendVerificationEmail}
          onRefreshVerification={async () => {
            const verified = await refreshEmailVerification();
            if (verified) {
              setRoute('home');
              showToast('E-posta adresin doğrulandı. Hoş geldin!');
            }
            return verified;
          }}
          onSignOut={handleSignOut}
          onClearMessages={clearAuthMessages}
          pendingVerificationEmail={
            user && !emailVerified ? user.email || 'hesabın' : null
          }
          authBusy={authBusy}
          authError={authError}
          authSuccess={authSuccess}
        />
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="skynet-toast-in fixed bottom-8 left-1/2 -translate-x-1/2 z-[60] px-5 py-2.5 rounded-full bg-surface-container-high border border-primary/50 text-white text-[13px] font-medium shadow-2xl whitespace-nowrap"
          >
            {toast}
          </div>
        )}
      </div>
    );
  }

  const showSidebar = route !== 'call';
  const isThreadView = route === 'chat-thread' || route === 'room-thread';
  const showBottomNav =
    route === 'home' ||
    route === 'chats' ||
    route === 'rooms' ||
    route === 'profile';

  const content = () => {
    switch (route) {
      case 'call':
        return (
          <CallView
            key={activeCallSession.callId || `call-${activeContact.slug}`}
            mode={callMode}
            contact={activeContact}
            selfProfile={displayProfile}
            selfUid={uid}
            callId={activeCallSession.callId}
            isCaller={activeCallSession.isCaller}
            initialOffer={activeCallSession.offer}
            onEndCall={(reason, meta) => {
              const peerUid = activeContact.slug;
              if (meta?.shouldLog && peerUid) {
                logCallOutcomeToDm(peerUid, meta);
              }
              setActiveCallSession({ callId: null, isCaller: true, offer: null });
              goBack('chat-thread');
              showToast(reason || 'Arama sonlandı');
            }}
            onShowToast={showToast}
          />
        );
      case 'chats':
        return (
          <ChatsView
            chats={displayChats}
            cloudUsers={cloudUsers}
            notifications={visibleNotifications}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onMarkNotificationRead={handleMarkNotificationRead}
            onDeleteNotification={handleDeleteNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onOpenNotification={handleOpenNotification}
            onNavigate={navigate}
            onOpenNewChat={() => setNewChatOpen(true)}
            onStartCloudChat={(person) => void handleStartCloudChat(person)}
            onTogglePinChat={handleTogglePinChat}
            readReceiptsEnabled={profile.readReceiptsEnabled}
            currentUid={uid}
          />
        );
      case 'rooms':
        return (
          <RoomsView
            rooms={rooms}
            notifications={visibleNotifications}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onMarkNotificationRead={handleMarkNotificationRead}
            onDeleteNotification={handleDeleteNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onOpenNotification={handleOpenNotification}
            onNavigate={navigate}
            onOpenCreateRoom={() => setCreateRoomOpen(true)}
            onTogglePinRoom={handleTogglePinRoom}
            onJoinByCode={handleJoinRoomByCode}
          />
        );
      case 'join-room':
        return activeRoom ? (
          <JoinRoomView
            room={activeRoom}
            profile={displayProfile}
            onBack={() => goBack('rooms')}
            onJoin={handleJoinRoom}
          />
        ) : (
          <RoomsView
            rooms={rooms}
            notifications={visibleNotifications}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onMarkNotificationRead={handleMarkNotificationRead}
            onDeleteNotification={handleDeleteNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onOpenNotification={handleOpenNotification}
            onNavigate={navigate}
            onOpenCreateRoom={() => setCreateRoomOpen(true)}
            onTogglePinRoom={handleTogglePinRoom}
            onJoinByCode={handleJoinRoomByCode}
          />
        );
      case 'chat-thread': {
        if (!activeChat) {
          return (
            <ChatsView
              chats={displayChats}
              cloudUsers={cloudUsers}
              notifications={visibleNotifications}
              onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
              onMarkNotificationRead={handleMarkNotificationRead}
              onDeleteNotification={handleDeleteNotification}
              onClearAllNotifications={handleClearAllNotifications}
              onOpenNotification={handleOpenNotification}
              onNavigate={navigate}
              onOpenNewChat={() => setNewChatOpen(true)}
              onStartCloudChat={(person) => void handleStartCloudChat(person)}
              onTogglePinChat={handleTogglePinChat}
              readReceiptsEnabled={profile.readReceiptsEnabled}
              currentUid={uid}
            />
          );
        }
        const chatPeer = cloudUserMap.get(activeChat.contactSlug);
        const chatBlocked = isPeerBlocked(
          profile.blockedUsers,
          activeChat.contactSlug,
          chatPeer?.handle
        );
        return (
          <ActiveChatView
            key={activeChat.id}
            chat={activeChat}
            messages={activeChatMessages}
            onBack={() => goBack('chats')}
            onNavigate={navigate}
            onSendMessage={handleSendDm}
            onToggleEmojiReaction={handleToggleDmEmojiReaction}
            onEditMessage={handleEditDm}
            onDeleteMessage={handleDeleteDm}
            onDeleteMessageForMe={handleDeleteDmForMe}
            onPinMessage={handlePinDmMessage}
            onClearChat={handleClearChat}
            onStartCall={handleStartCall}
            onShowToast={showToast}
            disableAutoReply
            peerTyping={activeDmTyping.length > 0}
            presenceLabel={activeChatPresenceLabel}
            onTypingChange={handleDmTypingChange}
            isBlocked={chatBlocked}
            onUnblock={() => {
              if (profile.blockedUsers.includes(activeChat.contactSlug)) {
                handleUnblockUser(activeChat.contactSlug);
              } else if (chatPeer?.handle) {
                handleUnblockUser(chatPeer.handle);
              }
            }}
            hasMoreMessages={(dmMessages[activeChat.id]?.length ?? 0) >= dmMessageLimit}
            onLoadMoreMessages={() => setDmMessageLimit((l) => l + 80)}
            readReceiptsEnabled={profile.readReceiptsEnabled}
            peerLastReadMs={activeDmThread?.peerLastReadMs ?? 0}
          />
        );
      }
      case 'room-thread':
        return activeRoom ? (
          <RoomChatView
            key={activeRoom.id}
            room={activeRoom}
            messages={roomMessages[activeRoom.id] ?? []}
            cloudUsers={cloudUsers}
            currentUid={uid}
            isOwner={Boolean(uid && activeRoom.ownerId === uid)}
            muted={Boolean(profile.mutedRooms?.includes(activeRoom.id))}
            onToggleMute={() => handleToggleMuteRoom(activeRoom.id)}
            onUpdateRoom={handleUpdateRoom}
            onDeleteRoom={handleDeleteRoom}
            hasMoreMessages={(roomMessages[activeRoom.id]?.length ?? 0) >= roomMessageLimit}
            onLoadMoreMessages={() => setRoomMessageLimit((l) => l + 80)}
            blockedUsers={profile.blockedUsers}
            onBack={() => goBack('rooms')}
            onNavigate={navigate}
            onSendMessage={handleSendRoomMessage}
            onToggleEmojiReaction={handleToggleRoomEmojiReaction}
            onEditMessage={handleEditRoomMsg}
            onDeleteMessage={handleDeleteRoomMsg}
            onDeleteMessageForMe={handleDeleteRoomMsgForMe}
            onPinMessage={handlePinRoomMessage}
            onVotePoll={handleVotePoll}
            onOpenPollModal={() => setPollModalOpen(true)}
            onInviteMember={handleInviteMember}
            onLeaveRoom={handleLeaveRoom}
            onShowToast={showToast}
            roomInvitesEnabled={profile.roomInvitesEnabled}
            disableAutoReply
            typingUsers={activeRoomTyping}
            onTypingChange={handleRoomTypingChange}
          />
        ) : (
          <RoomsView
            rooms={rooms}
            notifications={visibleNotifications}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onMarkNotificationRead={handleMarkNotificationRead}
            onDeleteNotification={handleDeleteNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onOpenNotification={handleOpenNotification}
            onNavigate={navigate}
            onOpenCreateRoom={() => setCreateRoomOpen(true)}
            onTogglePinRoom={handleTogglePinRoom}
            onJoinByCode={handleJoinRoomByCode}
          />
        );
      case 'contact-profile': {
        const contactBlocked = isPeerBlocked(
          profile.blockedUsers,
          activeContact.slug,
          activeContact.handle
        );
        return (
          <ContactProfileView
            key={activeContact.slug}
            contact={activeContact}
            commonRooms={activeContactCommonRooms}
            stories={activeContactStoryUser?.items ?? []}
            hasUnseenStory={Boolean(
              activeContactStoryUser && !seenStoryIds.includes(activeContactStoryUser.id)
            )}
            onOpenStory={
              activeContactStoryIndex >= 0
                ? (itemIndex = 0) => {
                    setStoryViewerItemIdx(itemIndex);
                    setStoryViewerIndex(activeContactStoryIndex);
                  }
                : undefined
            }
            sharedMedia={dynamicSharedMedia}
            sharedDocs={dynamicSharedDocs}
            isBlocked={contactBlocked}
            muted={Boolean(
              activeContactThreadId && profile.mutedChats?.includes(activeContactThreadId)
            )}
            onToggleMute={() => {
              if (activeContactThreadId) {
                handleToggleMuteChat(activeContactThreadId, activeContact.name);
              }
            }}
            onToggleMediaLike={(msgId) => {
              if (activeContactThreadId) {
                handleToggleDmEmojiReaction(activeContactThreadId, msgId, '❤️');
              }
            }}
            onBack={() => goBack('chats')}
            onNavigate={navigate}
            onStartCall={handleStartCall}
            onToggleBlock={() => {
              if (profile.blockedUsers.includes(activeContact.slug)) {
                handleToggleBlock(activeContact.slug);
              } else if (profile.blockedUsers.includes(activeContact.handle.split('·')[0].trim())) {
                handleToggleBlock(activeContact.handle.split('·')[0].trim());
              } else {
                handleToggleBlock(activeContact.slug);
              }
            }}
            onShowToast={showToast}
          />
        );
      }
      case 'profile':
        return (
          <ProfileView
            profile={displayProfile}
            notifications={visibleNotifications}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onMarkNotificationRead={handleMarkNotificationRead}
            onDeleteNotification={handleDeleteNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onOpenNotification={handleOpenNotification}
            onNavigate={navigate}
            onUpdateProfile={handleUpdateProfile}
            onUnblockUser={handleUnblockUser}
            onEndSession={handleEndSession}
            onSignOut={handleSignOut}
            onShowToast={showToast}
            cloudUserEmail={user.email ?? null}
            onGoogleLogin={handleGoogleLogin}
            authBusy={authBusy}
            isPasswordProvider={isPasswordProvider}
            onChangePassword={handleChangePassword}
            notificationPermission={notificationPermission}
            onRequestNotificationPermission={handleRequestNotificationPermission}
            onSendTestNotification={handleSendTestNotification}
          />
        );
      case 'home':
      default:
        return (
          <HomeView
            profile={displayProfile}
            stories={liveStories}
            seenStoryIds={seenStoryIds}
            rooms={rooms}
            chats={displayChats}
            cloudUsers={cloudUsers}
            notifications={visibleNotifications}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onMarkNotificationRead={handleMarkNotificationRead}
            onDeleteNotification={handleDeleteNotification}
            onClearAllNotifications={handleClearAllNotifications}
            onOpenNotification={handleOpenNotification}
            onNavigate={navigate}
            onOpenStory={(index) => {
              setStoryViewerItemIdx(0);
              setStoryViewerIndex(index);
            }}
            onOpenStoryCreator={() => setStoryCreatorOpen(true)}
            onOpenCreateRoom={() => setCreateRoomOpen(true)}
            onOpenNewChat={() => setNewChatOpen(true)}
            onStartCloudChat={(person) => void handleStartCloudChat(person)}
            readReceiptsEnabled={profile.readReceiptsEnabled}
            currentUid={uid}
          />
        );
    }
  };

  return (
    <div
      className={`w-full bg-background text-white flex ${
        isThreadView ? 'h-dvh max-h-dvh overflow-hidden' : 'min-h-screen'
      }`}
    >
      <OfflineIndicator />
      {showSidebar && (
        <DesktopSidebar
          route={route}
          activeChatId={activeChatId}
          activeRoomId={activeRoomId}
          profile={displayProfile}
          rooms={rooms}
          chats={displayChats}
          onNavigate={navigate}
          onOpenCreateRoom={() => setCreateRoomOpen(true)}
          onOpenNewChat={() => setNewChatOpen(true)}
        />
      )}

      <div
        className={`flex-1 min-w-0 flex flex-col ${
          isThreadView ? 'h-full min-h-0 overflow-hidden' : ''
        }`}
      >
        {content()}
      </div>

      {showBottomNav && (
        <BottomNav
          route={route}
          onNavigate={(r) => navigate(r)}
          totalUnreadChats={totalUnreadChats}
        />
      )}

      {/* Modals */}
      {storyViewerIndex !== null && (
        <StoryViewerModal
          stories={liveStories}
          initialUserIndex={storyViewerIndex}
          initialItemIndex={storyViewerItemIdx}
          currentUid={uid}
          viewerDirectory={cloudUsers}
          onClose={() => {
            setStoryViewerIndex(null);
            setStoryViewerItemIdx(0);
          }}
          onMarkSeen={handleMarkStorySeen}
          onStoryView={handleStoryView}
          onOpenProfile={handleOpenProfileFromStory}
          onReplyStory={handleReplyStory}
          onReactStory={handleReactStory}
          onDeleteStory={handleDeleteStory}
          onShowToast={showToast}
        />
      )}

      {/* Incoming Call Modal */}
      {incomingCall && route !== 'call' && (
        <IncomingCallModal
          callerName={
            cloudUserMap.get(incomingCall.callerId)?.name || incomingCall.callerName
          }
          callerAvatar={
            cloudUserMap.get(incomingCall.callerId)?.avatar || incomingCall.callerAvatar
          }
          mode={incomingCall.mode}
          onAccept={handleAcceptIncomingCall}
          onDecline={handleDeclineIncomingCall}
        />
      )}

      {/* Sliding In-App Notification Banner */}
      {bannerNotification && (
        <InAppNotificationBanner
          notification={bannerNotification}
          onDismiss={() => setBannerNotification(null)}
          onOpen={(notif) => {
            setBannerNotification(null);
            handleOpenNotification(notif);
          }}
        />
      )}

      {storyCreatorOpen && (
        <StoryCreatorModal
          onClose={() => setStoryCreatorOpen(false)}
          onPublish={handlePublishStory}
        />
      )}

      {createRoomOpen && (
        <CreateRoomModal
          onClose={() => setCreateRoomOpen(false)}
          onCreate={handleCreateRoom}
        />
      )}

      {newChatOpen && (
        <NewChatModal
          onClose={() => setNewChatOpen(false)}
          cloudUsers={cloudUsers}
          onStartChat={handleStartNewChat}
        />
      )}

      {pollModalOpen && (
        <PollModal
          onClose={() => setPollModalOpen(false)}
          onCreatePoll={handleCreatePoll}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="skynet-toast-in fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] px-5 py-2.5 rounded-full bg-surface-container-high border border-primary/50 text-white text-[13px] font-medium shadow-2xl whitespace-nowrap"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
