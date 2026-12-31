import { type MutableRefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import { Phone, Video, X } from 'lucide-react';
import type {
  AccentThemeId,
  ActiveSession,
  AppNotification,
  ChatMessage,
  ChatThreadSummary,
  ChatWallpaperId,
  ContactProfile,
  PinnedMessageSummary,
  ProfileState,
  Room,
  RoomIconKey,
  RoomJoinRequest,
  RoomMemberRead,
  RoomModLog,
  RouteName,
  SavedItem,
  SharedMediaItem,
  StoryItem,
  StoryUser,
} from './types';
import { BottomNav } from './components/BottomNav';
import { DesktopSidebar } from './components/DesktopSidebar';
import { InAppNotificationBanner } from './components/InAppNotificationBanner';
import { IncomingCallModal } from './components/IncomingCallModal';
import { OfflineIndicator } from './components/PWAUI';
import { PinLockOverlay } from './components/PinLockOverlay';
import { SkyNetLogo } from './components/SkyNetLogo';
import { CreateRoomModal } from './components/modals/CreateRoomModal';
import { ForwardMessageModal } from './components/modals/ForwardMessageModal';
import { GlobalSearchModal } from './components/modals/GlobalSearchModal';
import { NewChatModal, type CloudDirectoryUser } from './components/modals/NewChatModal';
import { PollModal } from './components/modals/PollModal';
import { SavedItemsModal } from './components/modals/SavedItemsModal';
import { StoryCreatorModal } from './components/modals/StoryCreatorModal';
import { StoryViewerModal } from './components/modals/StoryViewerModal';
import { UsernameOnboardingModal } from './components/modals/UsernameOnboardingModal';
import { useFirebase } from './contexts/FirebaseContext';
import {
  subscribeCallHistory,
  subscribeIncomingCalls,
  updateCallSessionDoc,
  type CallSdpPayload,
  type CallSessionRecord,
} from './lib/callSignaling';
import {
  TYPING_TTL_MS,
  addRoomModLogDoc,
  addSavedItemDoc,
  approveRoomJoinRequestDoc,
  banMemberFromRoomDoc,
  checkUserDocExists,
  clearAllNotificationsDoc,
  createNotificationDoc,
  createRoomDoc,
  deleteDeviceSession,
  deleteDmMessageDoc,
  deleteNotificationDoc,
  deleteRoomDoc,
  deleteRoomMessageDoc,
  deleteSavedItemDoc,
  deleteStoryDoc,
  editDmMessageDoc,
  editRoomMessageDoc,
  ensureDmThread,
  ensureUserDocs,
  fetchDmMessagesOnce,
  fetchRoomById,
  fetchRoomMessagesOnce,
  formatLastSeenLabel,
  getDmThreadId,
  hideDmMessageForMeDoc,
  hideRoomMessageForMeDoc,
  inviteUserToRoomDoc,
  inviteUsersToRoomDoc,
  isLegacyDefaultAvatar,
  isUserEffectivelyOnline,
  joinRoomByInviteCode,
  joinRoomDoc,
  leaveRoomDoc,
  markAllNotificationsReadDoc,
  markDmReadDoc,
  markNotificationReadDoc,
  markRoomReadDoc,
  markStoryViewedDoc,
  pinDmMessageDoc,
  pinRoomMessageDoc,
  publishStoryDoc,
  reactDmMessageDoc,
  reactRoomMessageDoc,
  reactStoryDoc,
  regenerateRoomInviteCodeDoc,
  rejectRoomJoinRequestDoc,
  removeMemberFromRoomDoc,
  saveUserPublicPatch,
  saveUserSettingsPatch,
  sendDmMessageDoc,
  sendRoomMessageDoc,
  setDmDisappearingTimerDoc,
  setDmTypingStatus,
  setRoomTypingStatus,
  setUserBlockDoc,
  submitRoomJoinRequestDoc,
  subscribeBlockedByMe,
  subscribeDeviceSessions,
  subscribeDmMessages,
  subscribeDmTyping,
  subscribeMyDmThreads,
  subscribeMyPrivateRooms,
  subscribeMyStoriesArchive,
  subscribeNotifications,
  subscribePublicRooms,
  subscribePublicStories,
  subscribePublicUsersPresence,
  subscribeRoomDoc,
  subscribeRoomJoinRequests,
  subscribeRoomMembers,
  subscribeRoomMessages,
  subscribeRoomModLogs,
  subscribeRoomTyping,
  subscribeSavedItems,
  subscribeUserHighlights,
  toggleMuteRoomMemberDoc,
  toggleRoomModeratorDoc,
  transferRoomOwnershipDoc,
  unbanMemberFromRoomDoc,
  updateRoomDetailsDoc,
  updateStoryHighlightDoc,
  updateUserPresence,
  upsertDeviceSession,
  voteRoomPollDoc,
  type DmThreadRecord,
  type PublicUserRecord,
  type TypingEntry,
} from './lib/firestoreSync';
import {
  applyAccentTheme,
  clearPinLock,
  clearSensitiveLocalData,
  getChatWallpaperClass,
  getMutedStoryUsers,
  getSavedAccentTheme,
  getSavedChatWallpaper,
  getSavedPinLock,
  getSavedQuietHours,
  hasConfiguredBiometric,
  hasConfiguredPin,
  readAllDrafts,
  readAllRoomNotifyModes,
  registerBiometricCredential,
  saveChatWallpaper,
  saveLockPreferences,
  savePinLock,
  saveQuietHours,
  setRoomNotifyMode,
  toggleMutedStoryUser,
  verifyPinLock,
  type PinLockState,
  type QuietHoursConfig,
  type RoomNotifyMode,
} from './utils/preferences';
import {
  applyPollVote,
  computeDmReadStatus,
  doesTextMentionHandle,
  hasUnseenStoryItems,
  isPeerBlocked,
  isQuietHoursActive,
  isStoryActive,
  isTimedMuteActive,
  mergePinnedMessages,
  removePinnedMessage,
  toggleUserReaction,
  validateRoomJoinCode,
} from './utils/chatLogic';
import {
  clearOutbox,
  enqueueOutboxItem,
  isLikelyOfflineError,
  loadOutbox,
  removeOutboxItem,
} from './utils/offlineOutbox';
import {
  downloadTextFile,
  formatBulkBackupAsJson,
  formatBulkBackupAsTxt,
  formatChatAsJson,
  formatChatAsTxt,
  sanitizeExportFilename,
  type BulkExportEntry,
} from './utils/exportChat';
import { detectDeviceSession, formatSessionRelativeTime } from './utils/device';
import {
  getNotificationPermission,
  playNotificationChime,
  requestBrowserNotificationPermission,
  showBrowserNotification,
  type NotificationPermissionState,
} from './utils/notifications';
import {
  getSavedRingtoneId,
  isCallSoundEnabled,
  saveRingtoneId,
  setCallSoundEnabled,
  startIncomingRingtone,
} from './utils/ringtone';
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
  statusNote: '',
  avatar: '',
  status: 'Çevrimiçi',
  notificationsEnabled: true,
  roomInvitesEnabled: true,
  readReceiptsEnabled: true,
  lastSeenVisible: true,
  callSoundEnabled: isCallSoundEnabled(),
  ringtoneId: getSavedRingtoneId(),
  blockedUsers: [],
  closeFriends: [],
  mutedChats: [],
  mutedRooms: [],
  archivedChats: [],
  manualUnreadChats: [],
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
  const [liveActiveRoom, setLiveActiveRoom] = useState<Room | null>(null);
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
  const [callHistory, setCallHistory] = useState<CallSessionRecord[]>([]);
  const [activeCallSession, setActiveCallSession] = useState<{
    callId: string | null;
    isCaller: boolean;
    offer: CallSdpPayload | null;
  }>({ callId: null, isCaller: true, offer: null });
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() => getNotificationPermission());

  // Google first-time username onboarding
  const [onboardingNeeded, setOnboardingNeeded] = useState(false);
  const [onboardingBusy, setOnboardingBusy] = useState(false);

  // Appearance, Drafts & Saved Items (Notes + Starred Messages)
  const [accentTheme, setAccentTheme] = useState<AccentThemeId>(() => getSavedAccentTheme());
  const [chatWallpaper, setChatWallpaper] = useState<ChatWallpaperId>(() => getSavedChatWallpaper());
  const [drafts, setDrafts] = useState<Record<string, string>>(() => readAllDrafts());
  const [savedItems, setSavedItems] = useState<SavedItem[]>([]);
  const [savedItemsModalOpen, setSavedItemsModalOpen] = useState(false);
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [archivedStories, setArchivedStories] = useState<StoryItem[]>([]);
  const [contactHighlights, setContactHighlights] = useState<StoryItem[]>([]);
  const [roomModLogs, setRoomModLogs] = useState<RoomModLog[]>([]);
  const [roomMembers, setRoomMembers] = useState<RoomMemberRead[]>([]);
  const [roomJoinRequests, setRoomJoinRequests] = useState<RoomJoinRequest[]>([]);
  const lastRoomReadKeyRef = useRef<string>('');
  const [customStoryViewer, setCustomStoryViewer] = useState<{
    stories: StoryUser[];
    initialUserIndex: number;
    initialItemIndex: number;
  } | null>(null);
  const [quietHours, setQuietHours] = useState<QuietHoursConfig>(() => getSavedQuietHours());
  const [pinLockState, setPinLockState] = useState<PinLockState | null>(() => getSavedPinLock());
  const [isAppLocked, setIsAppLocked] = useState<boolean>(() => Boolean(getSavedPinLock()));
  const [authLockPromptOpen, setAuthLockPromptOpen] = useState(false);
  const [authLockVerified, setAuthLockVerified] = useState(false);
  const preVerifiedReloginRef = useRef(false);
  const hiddenAtRef = useRef<number | null>(null);
  const enteredUnreadRef = useRef<Map<string, number>>(new Map());
  const joinDeepLinkHandledRef = useRef(false);

  useEffect(() => {
    applyAccentTheme(accentTheme);
  }, [accentTheme]);

  useEffect(() => {
    if (!pinLockState || !user || !emailVerified) return;
    const delayMin = pinLockState.autoLockMinutes ?? 1;
    if (delayMin < 0) return;
    const thresholdMs = delayMin === 0 ? 0 : delayMin * 60_000;
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (hiddenAtRef.current !== null && Date.now() - hiddenAtRef.current >= thresholdMs) {
        setIsAppLocked(true);
        hiddenAtRef.current = null;
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [pinLockState, user, emailVerified]);

  const starredMessageIds = useMemo(() => {
    const set = new Set<string>();
    savedItems.forEach((item) => {
      if (item.kind === 'star' && item.messageId) set.add(item.messageId);
    });
    return set;
  }, [savedItems]);

  const chatWallpaperClass = getChatWallpaperClass(chatWallpaper);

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
  const [forwardPayload, setForwardPayload] = useState<{
    message: ChatMessage;
    sourceLabel: string;
  } | null>(null);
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
  const quietHoursRef = useRef(quietHours);
  quietHoursRef.current = quietHours;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const dmThreadsRef = useRef(dmThreads);
  dmThreadsRef.current = dmThreads;
  const outboxFlushingRef = useRef(false);
  const alertsAllowedRef = useRef(true);
  alertsAllowedRef.current =
    profile.notificationsEnabled &&
    profile.status !== 'Rahatsız Etme' &&
    !isQuietHoursActive(quietHours);
  const blockedUsersRef = useRef<string[]>(profile.blockedUsers);
  blockedUsersRef.current = profile.blockedUsers;
  const blockedByUsersRef = useRef<string[]>(blockedByUsers);
  blockedByUsersRef.current = blockedByUsers;
  const mutedChatsRef = useRef<string[]>(profile.mutedChats ?? []);
  mutedChatsRef.current = profile.mutedChats ?? [];
  const [roomNotifyModes, setRoomNotifyModes] = useState<Record<string, RoomNotifyMode>>(() =>
    readAllRoomNotifyModes()
  );
  const [mutedStoryUsers, setMutedStoryUsers] = useState<string[]>(() => getMutedStoryUsers());
  const [lastEndedCall, setLastEndedCall] = useState<{
    peerUid: string;
    name: string;
    mode: 'audio' | 'video';
    outcomeLabel: string;
  } | null>(null);
  const mutedRoomsRef = useRef<string[]>(profile.mutedRooms ?? []);
  mutedRoomsRef.current = profile.mutedRooms ?? [];
  const roomNotifyModesRef = useRef<Record<string, RoomNotifyMode>>(roomNotifyModes);
  roomNotifyModesRef.current = roomNotifyModes;
  const myHandleRef = useRef<string>(profile.handle || '');
  myHandleRef.current = profile.handle || '';

  useEffect(() => {
    if (!lastEndedCall) return;
    const t = window.setTimeout(() => setLastEndedCall(null), 10000);
    return () => window.clearTimeout(t);
  }, [lastEndedCall]);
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

  useEffect(() => {
    if (!uid || !emailVerified) {
      setSavedItems([]);
      return;
    }
    return subscribeSavedItems(uid, setSavedItems);
  }, [uid, emailVerified]);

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
      setLiveActiveRoom(null);
      setDmThreads([]);
      setDmMessages({});
      setRoomMessages({});
      setNotifications([]);
      setBlockedByUsers([]);
      setActiveSessions([]);
      setUnreadByThread({});
      setUnreadByRoom({});
      setArchivedStories([]);
      setContactHighlights([]);
      setRoomModLogs([]);
      setRoomMembers([]);
      setRoomJoinRequests([]);
      lastRoomReadKeyRef.current = '';
      setCustomStoryViewer(null);
      setGlobalSearchOpen(false);
      setIncomingCall(null);
      setCloudUserRecords([]);
      setCallHistory([]);
      setOnboardingNeeded(false);
      setForwardPayload(null);
      setActiveRoomTyping([]);
      setActiveDmTyping([]);
      setActiveChatId('');
      setActiveRoomId('');
      setActiveContactSlug('');
      setDrafts({});
      const savedLock = getSavedPinLock();
      setPinLockState(savedLock && savedLock.requireOnRelogin !== false ? savedLock : null);
      setIsAppLocked(false);
      setQuietHours({ enabled: false, start: '23:00', end: '08:00' });
      setRoomNotifyModes({});
      setMutedStoryUsers([]);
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
    const savedLockOnHydrate = getSavedPinLock();
    if (savedLockOnHydrate) {
      const lockBelongsToUser = !savedLockOnHydrate.ownerUid || savedLockOnHydrate.ownerUid === uid;
      if (lockBelongsToUser) {
        const stampedLock =
          !savedLockOnHydrate.ownerUid
            ? saveLockPreferences(savedLockOnHydrate, { ownerUid: uid }) || savedLockOnHydrate
            : savedLockOnHydrate;
        setPinLockState(stampedLock);
        if (preVerifiedReloginRef.current) {
          preVerifiedReloginRef.current = false;
          setAuthLockVerified(false);
          setIsAppLocked(false);
        } else if (stampedLock.requireOnRelogin !== false) {
          setIsAppLocked(true);
        }
      } else {
        setPinLockState(null);
        setIsAppLocked(false);
      }
    }
    setAuthLockPromptOpen(false);
    setRoute((prev) => (prev === 'auth' ? 'home' : prev));
    let cachedAvatar = '';
    let hasPendingHandle = false;
    try {
      hasPendingHandle = Boolean(window.localStorage.getItem(`skynet_pending_handle_${uid}`));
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
        const exists = await checkUserDocExists(uid);
        if (cancelled) return;
        if (!exists && !hasPendingHandle) {
          setOnboardingNeeded(true);
          return;
        }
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
          if (hydrated.profile.ringtoneId) saveRingtoneId(hydrated.profile.ringtoneId);
          if (typeof hydrated.profile.callSoundEnabled === 'boolean') {
            setCallSoundEnabled(hydrated.profile.callSoundEnabled);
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
          archivedChats: hydrated.profile.archivedChats ?? [],
          manualUnreadChats: hydrated.profile.manualUnreadChats ?? [],
          closeFriends: hydrated.profile.closeFriends ?? [],
          statusNote: hydrated.profile.statusNote ?? '',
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

  // Own story archive & highlights
  useEffect(() => {
    if (!authReady || !uid) {
      setArchivedStories([]);
      return;
    }
    return subscribeMyStoriesArchive(uid, setArchivedStories);
  }, [authReady, uid]);

  // Contact profile highlights listener
  useEffect(() => {
    if (!authReady || !uid || route !== 'contact-profile' || !activeContactSlug || activeContactSlug === uid) {
      setContactHighlights([]);
      return;
    }
    return subscribeUserHighlights(activeContactSlug, setContactHighlights);
  }, [authReady, uid, route, activeContactSlug]);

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
          const roomMode: RoomNotifyMode =
            roomNotifyModesRef.current[r.id] ||
            (mutedRoomsRef.current.includes(r.id) ? 'muted' : 'all');
          const shouldAlertRoom =
            roomMode === 'all' ||
            (roomMode === 'mentions' &&
              doesTextMentionHandle(r.lastActivity, myHandleRef.current));
          if (!viewingThisRoom) {
            setUnreadByRoom((uPrev) => ({
              ...uPrev,
              [r.id]: (uPrev[r.id] ?? 0) + 1,
            }));
            if (
              shouldAlertRoom &&
              alertsAllowedRef.current &&
              !isTimedMuteActive(quietHoursRef.current.mutedUntilMs)
            ) {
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

  // Live call history records for the Aramalar tab
  useEffect(() => {
    if (!authReady || !uid) {
      setCallHistory([]);
      return;
    }
    return subscribeCallHistory(uid, (calls) => {
      setCallHistory(calls);
    });
  }, [authReady, uid]);

  // Play pleasant looping ringtone while an incoming call is waiting to be answered
  useEffect(() => {
    if (!incomingCall || route === 'call') return;
    const handle = startIncomingRingtone(profile.ringtoneId, profile.callSoundEnabled);
    return () => {
      handle.stop();
    };
  }, [incomingCall, route, profile.ringtoneId, profile.callSoundEnabled]);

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
              if (
                !isMuted &&
                alertsAllowedRef.current &&
                !isTimedMuteActive(quietHoursRef.current.mutedUntilMs)
              ) {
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
          if (
            !n.unread ||
            !alertsAllowedRef.current ||
            isTimedMuteActive(quietHoursRef.current.mutedUntilMs)
          )
            return;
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
          if (n.type === 'room' && n.targetId) {
            const roomMode: RoomNotifyMode =
              roomNotifyModesRef.current[n.targetId] ||
              (mutedRoomsRef.current.includes(n.targetId) ? 'muted' : 'all');
            if (roomMode === 'muted') return;
            if (
              roomMode === 'mentions' &&
              !doesTextMentionHandle(n.title, myHandleRef.current)
            ) {
              return;
            }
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

  const upsertRoomInLists = useCallback((updatedRoom: Room) => {
    const isPrivate = updatedRoom.privacy === 'private';
    const targetSetter = isPrivate ? setPrivateRooms : setRemoteRooms;
    const otherSetter = isPrivate ? setRemoteRooms : setPrivateRooms;
    otherSetter((prev) =>
      prev.some((r) => r.id === updatedRoom.id)
        ? prev.filter((r) => r.id !== updatedRoom.id)
        : prev
    );
    targetSetter((prev) =>
      prev.some((r) => r.id === updatedRoom.id)
        ? prev.map((r) => (r.id === updatedRoom.id ? { ...r, ...updatedRoom } : r))
        : [updatedRoom, ...prev]
    );
  }, []);

  // Live room document & typing watcher (independent from message pagination so settings updates never drop)
  useEffect(() => {
    if (!authReady || !uid || route !== 'room-thread' || !activeRoomId) {
      setLiveActiveRoom(null);
      setActiveRoomTyping([]);
      return;
    }
    const evictFromRoom = (reason: 'deleted' | 'revoked' | 'banned') => {
      setRemoteRooms((prev) => prev.filter((r) => r.id !== activeRoomId));
      setPrivateRooms((prev) => prev.filter((r) => r.id !== activeRoomId));
      setLiveActiveRoom((prev) => (prev?.id === activeRoomId ? null : prev));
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
        showToast(
          reason === 'banned'
            ? 'Bu odadan yasaklandın.'
            : reason === 'revoked'
              ? 'Bu odaya erişim iznin kaldırıldı.'
              : 'Bu oda yönetici tarafından kapatıldı.'
        );
      }
    };
    const unsubRoom = subscribeRoomDoc(
      activeRoomId,
      uid,
      (updatedRoom) => {
        if (updatedRoom.bannedIds?.includes(uid) && updatedRoom.ownerId !== uid) {
          evictFromRoom('banned');
          return;
        }
        setLiveActiveRoom(updatedRoom);
        upsertRoomInLists(updatedRoom);
      },
      (reason) => {
        evictFromRoom(reason);
      }
    );
    const unsubTyping = subscribeRoomTyping(activeRoomId, uid, (entries) => {
      setActiveRoomTyping(entries);
    });
    return () => {
      unsubRoom();
      unsubTyping();
      setLiveActiveRoom((prev) => (prev?.id === activeRoomId ? null : prev));
      setActiveRoomTyping([]);
    };
  }, [authReady, uid, route, activeRoomId, upsertRoomInLists, showToast]);

  // Live room messages watcher (paginates cleanly without tearing down room settings listener)
  useEffect(() => {
    if (!authReady || !uid || route !== 'room-thread' || !activeRoomId) {
      return;
    }
    const unsubMessages = subscribeRoomMessages(
      activeRoomId,
      uid,
      (msgs) => {
        const queuedForRoom = loadOutbox().filter(
          (item) => item.scope === 'room' && item.targetId === activeRoomId
        );
        const existingIds = new Set(msgs.map((m) => m.id));
        const pendingExtras = queuedForRoom
          .filter((item) => !existingIds.has(item.id))
          .map((item) => ({ ...item.msg, pendingOffline: true }));
        setRoomMessages((prev) => ({
          ...prev,
          [activeRoomId]: pendingExtras.length > 0 ? [...msgs, ...pendingExtras] : msgs,
        }));
      },
      roomMessageLimit
    );
    return () => {
      unsubMessages();
    };
  }, [authReady, uid, route, activeRoomId, roomMessageLimit]);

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
        const queuedForThread = loadOutbox().filter(
          (item) => item.scope === 'dm' && item.targetId === targetThreadId
        );
        const existingIds = new Set(msgs.map((m) => m.id));
        const pendingExtras = queuedForThread
          .filter((item) => !existingIds.has(item.id))
          .map((item) => ({ ...item.msg, pendingOffline: true }));
        setDmMessages((prev) => ({
          ...prev,
          [targetThreadId]: pendingExtras.length > 0 ? [...msgs, ...pendingExtras] : msgs,
        }));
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
          const online =
            !u.hideLastSeen &&
            isUserEffectivelyOnline(u.isOnline, u.lastSeenMs, u.status, presenceNow);
          return {
            uid: u.uid,
            name: u.name,
            handle: u.handle,
            avatar: u.avatar,
            online,
            statusLabel: u.hideLastSeen
              ? 'Son görülme gizli'
              : online
                ? 'Çevrimiçi'
                : formatLastSeenLabel(u.lastSeenMs, presenceNow),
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
    const pickNewer = (candidate: Room) => {
      const existing = merged.get(candidate.id);
      if (!existing) {
        merged.set(candidate.id, candidate);
        return;
      }
      const existingStamp = Math.max(existing.updatedAtMs ?? 0, existing.lastMessageAtMs ?? 0);
      const candidateStamp = Math.max(candidate.updatedAtMs ?? 0, candidate.lastMessageAtMs ?? 0);
      if (candidateStamp >= existingStamp) {
        merged.set(candidate.id, candidate);
      }
    };
    remoteRooms.forEach(pickNewer);
    privateRooms.forEach(pickNewer);
    if (liveActiveRoom) pickNewer(liveActiveRoom);
    return Array.from(merged.values()).map((r) => ({
      ...r,
      pinned: pinnedRoomIds.includes(r.id),
      unreadCount: unreadByRoom[r.id] ?? 0,
    }));
  }, [remoteRooms, privateRooms, liveActiveRoom, pinnedRoomIds, unreadByRoom]);

  const displayChats = useMemo<ChatThreadSummary[]>(
    () =>
      dmThreads.map((t) => {
        const peer = cloudUserMap.get(t.peerUid);
        const masked = isEitherBlocked(t.peerUid, peer?.handle);
        const online =
          !masked && peer && !peer.hideLastSeen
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
          disappearingSeconds: t.disappearingSeconds ?? 0,
          time: t.time,
          unreadCount: masked ? 0 : unreadByThread[t.id] ?? 0,
          online,
          pinned: pinnedChatIds.includes(t.id),
          archived: Boolean(profile.archivedChats?.includes(t.id)),
          manualUnread: Boolean(profile.manualUnreadChats?.includes(t.id)),
          readStatus,
        };
      }),
    [
      dmThreads,
      cloudUserMap,
      presenceNow,
      unreadByThread,
      pinnedChatIds,
      profile.archivedChats,
      profile.manualUnreadChats,
      uid,
      profile.readReceiptsEnabled,
      isEitherBlocked,
    ]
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
              disappearingSeconds: 0,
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
        setUnreadByThread((prev) => {
          enteredUnreadRef.current.set(`dm:${targetId}`, prev[targetId] ?? 0);
          return { ...prev, [targetId]: 0 };
        });
        if (user) void markDmReadDoc(targetId, user.uid);
      } else if ((nextRoute === 'room-thread' || nextRoute === 'join-room') && targetId) {
        nextRoomId = targetId;
        if (nextRoute === 'room-thread') {
          setRoomMessageLimit(80);
          setUnreadByRoom((prev) => {
            enteredUnreadRef.current.set(`room:${targetId}`, prev[targetId] ?? 0);
            return { ...prev, [targetId]: 0 };
          });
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
              upsertRoomInLists(fetched);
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
    (storyItemId: string) => {
      if (!storyItemId) return;
      setSeenStoryIds((prev) => {
        if (prev.includes(storyItemId)) return prev;
        const next = [...prev.filter((id) => !id.startsWith('story-')), storyItemId];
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
      setArchivedStories((prev) => prev.filter((x) => x.id !== storyId));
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

  const handleToggleStoryHighlight = useCallback(
    (storyId: string, isHighlight: boolean, title?: string) => {
      if (!user) return;
      const cleanTitle = title?.trim();
      setArchivedStories((prev) =>
        prev.map((s) =>
          s.id === storyId
            ? {
                ...s,
                isHighlight,
                highlightTitle: cleanTitle !== undefined ? cleanTitle : s.highlightTitle,
              }
            : s
        )
      );
      setStories((prev) =>
        prev.map((su) =>
          !su.isSelf
            ? su
            : {
                ...su,
                items: su.items.map((it) =>
                  it.id === storyId
                    ? {
                        ...it,
                        isHighlight,
                        highlightTitle: cleanTitle !== undefined ? cleanTitle : it.highlightTitle,
                      }
                    : it
                ),
              }
        )
      );
      void updateStoryHighlightDoc(storyId, {
        isHighlight,
        ...(cleanTitle !== undefined ? { highlightTitle: cleanTitle } : {}),
      })
        .then(() => {
          showToast(isHighlight ? 'Hikaye öne çıkanlara eklendi' : 'Öne çıkanlardan kaldırıldı');
        })
        .catch(() => {
          showToast('Öne çıkan güncellenemedi.');
        });
    },
    [user, showToast]
  );

  const handleArchiveStory = useCallback(
    (storyId: string) => {
      if (!user) return;
      setStories((prev) =>
        prev
          .map((s) => (s.isSelf ? { ...s, items: s.items.filter((x) => x.id !== storyId) } : s))
          .filter((s) => s.items.length > 0)
      );
      setArchivedStories((prev) =>
        prev.map((s) => (s.id === storyId ? { ...s, archived: true } : s))
      );
      void updateStoryHighlightDoc(storyId, { archived: true })
        .then(() => {
          showToast('Hikaye arşivlendi');
        })
        .catch(() => {
          showToast('Hikaye arşivlenemedi.');
        });
    },
    [user, showToast]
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
            updatedAtMs: Date.now(),
          };
          upsertRoomInLists(normalizedRoom);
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
    [profile, user, navigate, upsertRoomInLists, showToast]
  );

  const handleJoinRoom = useCallback(
    (roomId: string, _username: string, roomCode: string) => {
      const targetRoom = rooms.find((r) => r.id === roomId);
      if (targetRoom && user && targetRoom.bannedIds?.includes(user.uid)) {
        showToast('Bu odadan yasaklandın.');
        return;
      }
      if (
        targetRoom &&
        !validateRoomJoinCode(targetRoom.privacy, targetRoom.inviteCode, targetRoom.tag, roomCode)
      ) {
        showToast('Davet kodu geçersiz.');
        return;
      }
      if (
        targetRoom &&
        user &&
        targetRoom.privacy === 'private' &&
        targetRoom.requireApproval &&
        targetRoom.ownerId !== user.uid &&
        !targetRoom.memberIds?.includes(user.uid)
      ) {
        void submitRoomJoinRequestDoc(user, profile, roomId, roomCode)
          .then(() => {
            if (targetRoom.ownerId && targetRoom.ownerId !== user.uid) {
              void createNotificationDoc(targetRoom.ownerId, {
                id: `join-req-${roomId}-${user.uid}-${Date.now()}`,
                fromUid: user.uid,
                title: `${profile.name || profile.handle} · ${targetRoom.tag} katılım isteği gönderdi`,
                type: 'invite',
                avatar: profile.avatar || '',
                targetRoute: 'room-thread',
                targetId: roomId,
              }).catch(() => {});
            }
            showToast('Katılım isteğin gönderildi. Oda yöneticisinin onayı bekleniyor.');
            goBack('rooms');
          })
          .catch((err) => {
            console.error('Room join request error:', err);
            showToast('Katılım isteği gönderilemedi.');
          });
        return;
      }
      if (targetRoom && user) {
        const optimisticRoom: Room = {
          ...targetRoom,
          joined: true,
          updatedAtMs: Date.now(),
          memberIds: targetRoom.memberIds?.includes(user.uid)
            ? targetRoom.memberIds
            : [...(targetRoom.memberIds ?? []), user.uid],
        };
        upsertRoomInLists(optimisticRoom);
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
    [rooms, user, profile, navigate, goBack, upsertRoomInLists, showToast]
  );

  const handleJoinRoomByCode = useCallback(
    async (rawCode: string): Promise<void> => {
      if (!user || !emailVerified) {
        throw new Error('Önce doğrulanmış hesabınla giriş yap.');
      }
      try {
        const { roomId, roomTag, room, pendingApproval } = await joinRoomByInviteCode(
          user,
          profile,
          rawCode
        );
        if (pendingApproval) {
          showToast('Katılım isteğin gönderildi. Oda yöneticisinin onayı bekleniyor.');
          return;
        }
        const joinedRoom = room ?? (await fetchRoomById(roomId, user.uid));
        if (joinedRoom) {
          const normalized: Room = {
            ...joinedRoom,
            joined: true,
            updatedAtMs: Date.now(),
            memberIds: joinedRoom.memberIds?.includes(user.uid)
              ? joinedRoom.memberIds
              : [...(joinedRoom.memberIds ?? []), user.uid],
          };
          upsertRoomInLists(normalized);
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
    [user, emailVerified, profile, navigate, upsertRoomInLists, showToast]
  );

  const handleUpdateRoom = useCallback(
    (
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
    ) => {
      if (!user) return;
      const existingRoom =
        (liveActiveRoom?.id === roomId ? liveActiveRoom : null) ??
        rooms.find((r) => r.id === roomId);
      if (!existingRoom) return;
      const isRoomOwner = existingRoom.ownerId === user.uid;
      const optimisticRoom: Room = {
        ...existingRoom,
        ...patch,
        updatedAtMs: Date.now(),
      };
      setLiveActiveRoom((prev) => (prev?.id === roomId ? { ...prev, ...optimisticRoom } : prev));
      upsertRoomInLists(optimisticRoom);
      void updateRoomDetailsDoc(user, existingRoom, patch, isRoomOwner)
        .then((res) => {
          const nextRoom: Room = {
            ...optimisticRoom,
            inviteCode: res.inviteCode ?? existingRoom.inviteCode,
            updatedAtMs: Date.now(),
          };
          setLiveActiveRoom((prev) => (prev?.id === roomId ? { ...prev, ...nextRoom } : prev));
          upsertRoomInLists(nextRoom);
          const changedFields: string[] = [];
          if (patch.tag && patch.tag !== existingRoom.tag) changedFields.push('ad');
          if (patch.description !== undefined && patch.description !== existingRoom.description) changedFields.push('açıklama');
          if (patch.privacy && patch.privacy !== existingRoom.privacy) changedFields.push('gizlilik');
          if (
            patch.requireApproval !== undefined &&
            patch.requireApproval !== Boolean(existingRoom.requireApproval)
          ) {
            changedFields.push('katılım onayı');
          }
          if (patch.rules !== undefined && patch.rules !== existingRoom.rules) changedFields.push('kurallar');
          if (patch.announcement !== undefined && patch.announcement !== existingRoom.announcement) changedFields.push('duyuru');
          if (patch.slowModeSeconds !== undefined && patch.slowModeSeconds !== existingRoom.slowModeSeconds) changedFields.push('yavaş mod');
          if (patch.icon && patch.icon !== existingRoom.icon) changedFields.push('simge');
          void addRoomModLogDoc(roomId, {
            actorId: user.uid,
            actorName: profile.name || 'Yönetici',
            action: 'Oda ayarları güncellendi',
            details: changedFields.length > 0 ? changedFields.join(', ') : undefined,
          });
          showToast('Oda bilgileri güncellendi');
        })
        .catch((err) => {
          console.error('Update room error:', err);
          setLiveActiveRoom((prev) => (prev?.id === roomId ? existingRoom : prev));
          upsertRoomInLists(existingRoom);
          showToast('Oda güncellenemedi.');
        });
    },
    [user, rooms, liveActiveRoom, profile.name, upsertRoomInLists, showToast]
  );

  const handleToggleRoomModerator = useCallback(
    (roomId: string, memberUid: string) => {
      const target =
        (liveActiveRoom?.id === roomId ? liveActiveRoom : null) ??
        rooms.find((r) => r.id === roomId);
      if (!target) return;
      void toggleRoomModeratorDoc(target, memberUid)
        .then((nextMods) => {
          const stamp = Date.now();
          const apply = (list: Room[]) =>
            list.map((r) =>
              r.id === roomId ? { ...r, moderatorIds: nextMods, updatedAtMs: stamp } : r
            );
          setRemoteRooms(apply);
          setPrivateRooms(apply);
          setLiveActiveRoom((prev) =>
            prev?.id === roomId ? { ...prev, moderatorIds: nextMods, updatedAtMs: stamp } : prev
          );
          const added = nextMods.includes(memberUid);
          if (user) {
            void addRoomModLogDoc(roomId, {
              actorId: user.uid,
              actorName: profile.name || 'Yönetici',
              action: added ? 'Moderatör atandı' : 'Moderatörlük kaldırıldı',
              targetName: cloudUserMapRef.current.get(memberUid)?.name || memberUid,
            });
          }
          showToast(added ? 'Moderatör atandı' : 'Moderatörlük kaldırıldı');
        })
        .catch((err) => {
          console.error('Toggle moderator error:', err);
          showToast('Yetki güncellenemedi.');
        });
    },
    [rooms, liveActiveRoom, user, profile.name, showToast]
  );

  const handleTransferRoomOwnership = useCallback(
    (roomId: string, newOwnerUid: string) => {
      const target =
        (liveActiveRoom?.id === roomId ? liveActiveRoom : null) ??
        rooms.find((r) => r.id === roomId);
      if (!target) return;
      void transferRoomOwnershipDoc(target, newOwnerUid)
        .then(() => {
          const stamp = Date.now();
          const apply = (list: Room[]) =>
            list.map((r) =>
              r.id === roomId ? { ...r, ownerId: newOwnerUid, updatedAtMs: stamp } : r
            );
          setRemoteRooms(apply);
          setPrivateRooms(apply);
          setLiveActiveRoom((prev) =>
            prev?.id === roomId ? { ...prev, ownerId: newOwnerUid, updatedAtMs: stamp } : prev
          );
          if (user) {
            void addRoomModLogDoc(roomId, {
              actorId: user.uid,
              actorName: profile.name || 'Yönetici',
              action: 'Sahiplik devredildi',
              targetName: cloudUserMapRef.current.get(newOwnerUid)?.name || newOwnerUid,
            });
          }
          showToast('Oda sahipliği devredildi');
        })
        .catch((err) => {
          console.error('Transfer ownership error:', err);
          showToast('Sahiplik devredilemedi.');
        });
    },
    [rooms, liveActiveRoom, user, profile.name, showToast]
  );

  const handleBulkInviteMembers = useCallback(
    (roomId: string, memberUids: string[]) => {
      if (!user || memberUids.length === 0) return;
      const target = rooms.find((r) => r.id === roomId);
      if (!target) return;
      void inviteUsersToRoomDoc(
        user.uid,
        profile.name,
        profile.avatar || undefined,
        target,
        memberUids
      )
        .then(() => {
          showToast(`${memberUids.length} kişiye davet gönderildi`);
        })
        .catch((err) => {
          console.error('Bulk invite error:', err);
          showToast('Davet gönderilemedi.');
        });
    },
    [user, profile.name, profile.avatar, rooms, showToast]
  );

  const handleChangeAccentTheme = useCallback((id: AccentThemeId) => {
    setAccentTheme(id);
    applyAccentTheme(id);
  }, []);

  const handleChangeChatWallpaper = useCallback((id: ChatWallpaperId) => {
    setChatWallpaper(id);
    saveChatWallpaper(id);
  }, []);

  const handleDraftChange = useCallback((key: string, value: string) => {
    setDrafts((prev) => {
      if (!value.trim()) {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      if (prev[key] === value) return prev;
      return { ...prev, [key]: value };
    });
  }, []);

  const handleAddPersonalNote = useCallback(
    (noteText: string) => {
      if (!user) return;
      void addSavedItemDoc(user.uid, { kind: 'note', text: noteText })
        .then(() => showToast('Not kaydedildi'))
        .catch(() => showToast('Not kaydedilemedi'));
    },
    [user, showToast]
  );

  const handleDeleteSavedItem = useCallback(
    (itemId: string) => {
      if (!user) return;
      void deleteSavedItemDoc(user.uid, itemId)
        .then(() => showToast('Kayıt silindi'))
        .catch(() => showToast('Kayıt silinemedi'));
    },
    [user, showToast]
  );

  const handleToggleStarMessage = useCallback(
    (msg: ChatMessage, sourceType: 'dm' | 'room', sourceId: string, sourceLabel: string) => {
      if (!user) return;
      const existing = savedItems.find(
        (item) => item.kind === 'star' && item.messageId === msg.id
      );
      if (existing) {
        void deleteSavedItemDoc(user.uid, existing.id)
          .then(() => showToast('Yıldız kaldırıldı'))
          .catch(() => showToast('İşlem başarısız'));
        return;
      }
      const text =
        msg.text ||
        msg.pollQuestion ||
        msg.docName ||
        msg.locationTitle ||
        (msg.type === 'voice' ? `Sesli mesaj (${msg.voiceDuration || '0:01'})` : 'Fotoğraf');
      void addSavedItemDoc(user.uid, {
        kind: 'star',
        text,
        authorName: msg.sender === 'me' ? 'Sen' : msg.authorName || sourceLabel,
        sourceType,
        sourceId,
        sourceLabel,
        messageId: msg.id,
      })
        .then(() => showToast('Mesaj yıldızlandı'))
        .catch(() => showToast('Mesaj yıldızlanamadı'));
    },
    [user, savedItems, showToast]
  );

  const handleOpenSavedSource = useCallback(
    (item: SavedItem) => {
      if (!item.sourceId) return;
      if (item.sourceType === 'room') {
        navigate('room-thread', item.sourceId);
      } else {
        navigate('chat-thread', item.sourceId);
      }
    },
    [navigate]
  );

  // Handle ?join=<roomId>&code=<code> invite deep link once signed in
  useEffect(() => {
    if (!user || !emailVerified || onboardingNeeded || joinDeepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const joinRoomId = params.get('join');
    if (!joinRoomId) return;
    const joinCode = params.get('code')?.trim() || '';
    joinDeepLinkHandledRef.current = true;
    const cleanUrl = `${window.location.pathname}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
    void (async () => {
      if (joinCode) {
        try {
          const joined = await joinRoomByInviteCode(user, profile, joinCode);
          setActiveRoomId(joined.roomId);
          navigate('room-thread', joined.roomId);
          showToast(`${joined.roomTag} odasına katıldın`);
          return;
        } catch {
          // fall through to public lookup
        }
      }
      const found = rooms.find((r) => r.id === joinRoomId) || (await fetchRoomById(joinRoomId, user.uid).catch(() => null));
      if (found) {
        setActiveRoomId(found.id);
        if (found.privacy === 'private' && !(found.memberIds?.includes(user.uid) || found.ownerId === user.uid)) {
          navigate('join-room', found.id);
        } else {
          navigate('room-thread', found.id);
        }
      }
    })();
  }, [user, emailVerified, onboardingNeeded, rooms, profile, navigate, showToast]);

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

  const handleRemoveRoomMember = useCallback(
    (roomId: string, memberUid: string) => {
      const target = rooms.find((r) => r.id === roomId);
      if (!target) return;
      void removeMemberFromRoomDoc(target, memberUid)
        .then(() => {
          if (user) {
            void addRoomModLogDoc(roomId, {
              actorId: user.uid,
              actorName: profile.name || 'Yönetici',
              action: 'Üye çıkarıldı',
              targetName: cloudUserMapRef.current.get(memberUid)?.name || memberUid,
            });
          }
          showToast('Üye odadan çıkarıldı');
        })
        .catch((err) => {
          console.error('Remove member error:', err);
          showToast('Üye çıkarılamadı.');
        });
    },
    [rooms, user, profile.name, showToast]
  );

  const handleBanRoomMember = useCallback(
    (roomId: string, memberUid: string) => {
      const target =
        (liveActiveRoom?.id === roomId ? liveActiveRoom : null) ??
        rooms.find((r) => r.id === roomId);
      if (!target) return;
      void banMemberFromRoomDoc(target, memberUid)
        .then((nextBanned) => {
          const stamp = Date.now();
          const patchRoom = (r: Room): Room => ({
            ...r,
            bannedIds: nextBanned,
            memberIds: (r.memberIds ?? []).filter((id) => id !== memberUid),
            moderatorIds: (r.moderatorIds ?? []).filter((id) => id !== memberUid),
            updatedAtMs: stamp,
          });
          const apply = (list: Room[]) => list.map((r) => (r.id === roomId ? patchRoom(r) : r));
          setRemoteRooms(apply);
          setPrivateRooms(apply);
          setLiveActiveRoom((prev) => (prev?.id === roomId ? patchRoom(prev) : prev));
          if (user) {
            void addRoomModLogDoc(roomId, {
              actorId: user.uid,
              actorName: profile.name || 'Yönetici',
              action: 'Üye yasaklandı',
              targetName: cloudUserMapRef.current.get(memberUid)?.name || memberUid,
            });
          }
          showToast('Üye odadan yasaklandı');
        })
        .catch((err) => {
          console.error('Ban member error:', err);
          showToast('Üye yasaklanamadı.');
        });
    },
    [rooms, liveActiveRoom, user, profile.name, showToast]
  );

  const handleUnbanRoomMember = useCallback(
    (roomId: string, memberUid: string) => {
      const target =
        (liveActiveRoom?.id === roomId ? liveActiveRoom : null) ??
        rooms.find((r) => r.id === roomId);
      if (!target) return;
      void unbanMemberFromRoomDoc(target, memberUid)
        .then((nextBanned) => {
          const stamp = Date.now();
          const apply = (list: Room[]) =>
            list.map((r) =>
              r.id === roomId ? { ...r, bannedIds: nextBanned, updatedAtMs: stamp } : r
            );
          setRemoteRooms(apply);
          setPrivateRooms(apply);
          setLiveActiveRoom((prev) =>
            prev?.id === roomId ? { ...prev, bannedIds: nextBanned, updatedAtMs: stamp } : prev
          );
          if (user) {
            void addRoomModLogDoc(roomId, {
              actorId: user.uid,
              actorName: profile.name || 'Yönetici',
              action: 'Yasak kaldırıldı',
              targetName: cloudUserMapRef.current.get(memberUid)?.name || memberUid,
            });
          }
          showToast('Yasak kaldırıldı');
        })
        .catch((err) => {
          console.error('Unban member error:', err);
          showToast('Yasak kaldırılamadı.');
        });
    },
    [rooms, liveActiveRoom, user, profile.name, showToast]
  );

  const handleToggleMuteRoomMember = useCallback(
    (roomId: string, memberUid: string) => {
      const target =
        (liveActiveRoom?.id === roomId ? liveActiveRoom : null) ??
        rooms.find((r) => r.id === roomId);
      if (!target) return;
      const wasMuted = Boolean(target.mutedMemberIds?.includes(memberUid));
      void toggleMuteRoomMemberDoc(target, memberUid)
        .then((nextMuted) => {
          const stamp = Date.now();
          const apply = (list: Room[]) =>
            list.map((r) =>
              r.id === roomId ? { ...r, mutedMemberIds: nextMuted, updatedAtMs: stamp } : r
            );
          setRemoteRooms(apply);
          setPrivateRooms(apply);
          setLiveActiveRoom((prev) =>
            prev?.id === roomId ? { ...prev, mutedMemberIds: nextMuted, updatedAtMs: stamp } : prev
          );
          if (user) {
            void addRoomModLogDoc(roomId, {
              actorId: user.uid,
              actorName: profile.name || 'Yönetici',
              action: wasMuted ? 'Üyenin sesi açıldı' : 'Üye susturuldu',
              targetName: cloudUserMapRef.current.get(memberUid)?.name || memberUid,
            });
          }
          showToast(wasMuted ? 'Üyenin sesi açıldı' : 'Üye odada susturuldu');
        })
        .catch((err) => {
          console.error('Toggle mute member error:', err);
          showToast('İşlem tamamlanamadı.');
        });
    },
    [rooms, liveActiveRoom, user, profile.name, showToast]
  );

  const handleRegenerateRoomInviteCode = useCallback(
    async (roomId: string) => {
      if (!user) return;
      const target =
        (liveActiveRoom?.id === roomId ? liveActiveRoom : null) ??
        rooms.find((r) => r.id === roomId);
      if (!target) return;
      try {
        const nextCode = await regenerateRoomInviteCodeDoc(user, target);
        const stamp = Date.now();
        const apply = (list: Room[]) =>
          list.map((r) =>
            r.id === roomId ? { ...r, inviteCode: nextCode, updatedAtMs: stamp } : r
          );
        setRemoteRooms(apply);
        setPrivateRooms(apply);
        setLiveActiveRoom((prev) =>
          prev?.id === roomId ? { ...prev, inviteCode: nextCode, updatedAtMs: stamp } : prev
        );
        void addRoomModLogDoc(roomId, {
          actorId: user.uid,
          actorName: profile.name || 'Yönetici',
          action: 'Davet kodu yenilendi',
        });
        showToast(`Yeni davet kodu: ${nextCode}`);
      } catch (err) {
        console.error('Regenerate invite code error:', err);
        showToast('Davet kodu yenilenemedi.');
      }
    },
    [user, rooms, liveActiveRoom, profile.name, showToast]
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
      const expiresAtMs =
        thread?.disappearingSeconds && thread.disappearingSeconds > 0
          ? Date.now() + thread.disappearingSeconds * 1000
          : msg.expiresAtMs;
      const optimisticMsg: ChatMessage = {
        ...msg,
        ...(expiresAtMs ? { expiresAtMs } : {}),
        createdAtMs: undefined,
      };
      const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isOfflineNow) {
        const queuedMsg: ChatMessage = { ...optimisticMsg, pendingOffline: true };
        setDmMessages((prev) => ({
          ...prev,
          [chatId]: [...(prev[chatId] ?? []), queuedMsg],
        }));
        enqueueOutboxItem({
          id: optimisticMsg.id,
          scope: 'dm',
          targetId: chatId,
          msg: queuedMsg,
          createdAtMs: Date.now(),
        });
        showToast('Çevrimdışı: mesaj bağlantı gelince gönderilecek');
        return;
      }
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
          if (isLikelyOfflineError(err)) {
            const queuedMsg: ChatMessage = { ...optimisticMsg, pendingOffline: true };
            setDmMessages((prev) => ({
              ...prev,
              [chatId]: (prev[chatId] ?? []).map((m) => (m.id === msg.id ? queuedMsg : m)),
            }));
            enqueueOutboxItem({
              id: optimisticMsg.id,
              scope: 'dm',
              targetId: chatId,
              msg: queuedMsg,
              createdAtMs: Date.now(),
            });
            showToast('Bağlantı yok: mesaj sıraya alındı');
            return;
          }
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
    (roomId: string, pinned: PinnedMessageSummary | null, removeId?: string) => {
      if (!user) return;
      const prevRemote = remoteRooms;
      const prevPrivate = privateRooms;
      const prevLive = liveActiveRoom;
      const targetRoom =
        (liveActiveRoom?.id === roomId ? liveActiveRoom : null) ??
        privateRooms.find((r) => r.id === roomId) ??
        remoteRooms.find((r) => r.id === roomId);
      const currentList: PinnedMessageSummary[] =
        Array.isArray(targetRoom?.pinnedMessages) && targetRoom.pinnedMessages.length > 0
          ? targetRoom.pinnedMessages
          : targetRoom?.pinnedMessage
            ? [targetRoom.pinnedMessage]
            : [];
      const nextList = pinned
        ? mergePinnedMessages(currentList, pinned, 10)
        : removeId
          ? removePinnedMessage(currentList, removeId)
          : [];
      const nextPrimary = nextList[0] ?? null;
      const stamp = Date.now();
      const apply = (list: Room[]) =>
        list.map((r) =>
          r.id === roomId
            ? {
                ...r,
                pinnedMessage: nextPrimary,
                pinnedMessages: nextList,
                updatedAtMs: stamp,
              }
            : r
        );
      setRemoteRooms(apply);
      setPrivateRooms(apply);
      setLiveActiveRoom((prev) =>
        prev?.id === roomId
          ? {
              ...prev,
              pinnedMessage: nextPrimary,
              pinnedMessages: nextList,
              updatedAtMs: stamp,
            }
          : prev
      );
      void pinRoomMessageDoc(roomId, nextPrimary, nextList)
        .then(() => {
          showToast(pinned ? 'Mesaj odaya sabitlendi' : 'Sabitleme kaldırıldı');
        })
        .catch(() => {
          setRemoteRooms(prevRemote);
          setPrivateRooms(prevPrivate);
          setLiveActiveRoom(prevLive);
          showToast('Sabitleme güncellenemedi');
        });
    },
    [user, remoteRooms, privateRooms, liveActiveRoom, showToast]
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
      const nextMode: RoomNotifyMode = exists ? 'all' : 'muted';
      setRoomNotifyMode(roomId, nextMode);
      setRoomNotifyModes((prev) => ({ ...prev, [roomId]: nextMode }));
      if (user) {
        void saveUserSettingsPatch(user.uid, { mutedRooms: next }).catch(() => {});
      }
      showToast(exists ? 'Oda bildirimleri açıldı' : 'Oda sessize alındı');
    },
    [profile.mutedRooms, user, showToast]
  );

  const handleChangeRoomNotifyMode = useCallback(
    (roomId: string, mode: RoomNotifyMode) => {
      setRoomNotifyMode(roomId, mode);
      setRoomNotifyModes((prev) => ({ ...prev, [roomId]: mode }));
      const current = profile.mutedRooms ?? [];
      const isCurrentlyMuted = current.includes(roomId);
      const shouldBeMuted = mode === 'muted';
      if (isCurrentlyMuted !== shouldBeMuted) {
        const next = shouldBeMuted
          ? [...current, roomId]
          : current.filter((id) => id !== roomId);
        setProfile((prev) => ({ ...prev, mutedRooms: next }));
        if (user) {
          void saveUserSettingsPatch(user.uid, { mutedRooms: next }).catch(() => {});
        }
      }
      showToast(
        mode === 'mentions'
          ? 'Yalnızca @etiket bildirimleri açık'
          : mode === 'muted'
            ? 'Oda sessize alındı'
            : 'Tüm oda bildirimleri açık'
      );
    },
    [profile.mutedRooms, user, showToast]
  );

  const handleToggleMuteStoryUser = useCallback(
    (slug: string) => {
      const list = toggleMutedStoryUser(slug);
      const isNowMuted = list.includes(slug);
      setMutedStoryUsers(list);
      showToast(
        isNowMuted
          ? 'Bu kişinin hikayeleri sessize alındı'
          : 'Bu kişinin hikayeleri yeniden açıldı'
      );
    },
    [showToast]
  );

  const handleToggleArchiveChat = useCallback(
    (chatId: string) => {
      const current = profile.archivedChats ?? [];
      const exists = current.includes(chatId);
      const next = exists ? current.filter((id) => id !== chatId) : [...current, chatId];
      setProfile((prev) => ({ ...prev, archivedChats: next }));
      if (user) {
        void saveUserSettingsPatch(user.uid, { archivedChats: next }).catch(() => {});
      }
      showToast(exists ? 'Sohbet arşivden çıkarıldı' : 'Sohbet arşivlendi');
    },
    [profile.archivedChats, user, showToast]
  );

  const handleToggleManualUnread = useCallback(
    (chatId: string) => {
      const current = profile.manualUnreadChats ?? [];
      const exists = current.includes(chatId);
      const next = exists ? current.filter((id) => id !== chatId) : [...current, chatId];
      setProfile((prev) => ({ ...prev, manualUnreadChats: next }));
      if (user) {
        void saveUserSettingsPatch(user.uid, { manualUnreadChats: next }).catch(() => {});
      }
      showToast(exists ? 'Okundu olarak işaretlendi' : 'Okunmamış olarak işaretlendi');
    },
    [profile.manualUnreadChats, user, showToast]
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
      const isOfflineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (isOfflineNow) {
        const queuedMsg: ChatMessage = { ...stampedMsg, pendingOffline: true };
        setRoomMessages((prev) => ({
          ...prev,
          [roomId]: [...(prev[roomId] ?? []), queuedMsg],
        }));
        enqueueOutboxItem({
          id: stampedMsg.id,
          scope: 'room',
          targetId: roomId,
          msg: queuedMsg,
          createdAtMs: Date.now(),
        });
        showToast('Çevrimdışı: mesaj bağlantı gelince gönderilecek');
        return;
      }
      setRoomMessages((prev) => ({
        ...prev,
        [roomId]: [...(prev[roomId] ?? []), stampedMsg],
      }));
      void sendRoomMessageDoc(user, profile, roomId, stampedMsg)
        .then(() => {
          // Deliver real @mention notifications to tagged users
          if (stampedMsg.type === 'text' && stampedMsg.text && stampedMsg.text.includes('@')) {
            const roomObj = rooms.find((r) => r.id === roomId);
            const mentionedTokens = Array.from(
              new Set(
                (stampedMsg.text.match(/@[a-zA-Z0-9_.-]{2,32}/g) || []).map((t) => t.toLowerCase())
              )
            );
            if (roomObj && mentionedTokens.length > 0) {
              mentionedTokens.forEach((tok) => {
                const target = cloudUsers.find((u) => u.handle.toLowerCase() === tok);
                if (target && target.uid !== user.uid && !isEitherBlocked(target.uid, target.handle)) {
                  void createNotificationDoc(target.uid, {
                    id: `mtn-${roomId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    title: `${profile.name} seni ${roomObj.tag} odasında etiketledi`,
                    type: 'room',
                    avatar: profile.avatar || undefined,
                    fromUid: user.uid,
                    targetRoute: 'room-thread',
                    targetId: roomId,
                  });
                }
              });
            }
          }
        })
        .catch((err) => {
          console.error('Send room msg error:', err);
          if (isLikelyOfflineError(err)) {
            const queuedMsg: ChatMessage = { ...stampedMsg, pendingOffline: true };
            setRoomMessages((prev) => ({
              ...prev,
              [roomId]: (prev[roomId] ?? []).map((m) => (m.id === msg.id ? queuedMsg : m)),
            }));
            enqueueOutboxItem({
              id: stampedMsg.id,
              scope: 'room',
              targetId: roomId,
              msg: queuedMsg,
              createdAtMs: Date.now(),
            });
            showToast('Bağlantı yok: mesaj sıraya alındı');
            return;
          }
          setRoomMessages((prev) => ({
            ...prev,
            [roomId]: (prev[roomId] ?? []).filter((m) => m.id !== msg.id),
          }));
          showToast('Mesaj gönderilemedi. Tekrar dene.');
        });
    },
    [user, profile, rooms, cloudUsers, isEitherBlocked, showToast]
  );

  // Flush queued offline messages when connectivity returns or on session mount
  useEffect(() => {
    if (!user) return;
    const flushOutbox = async () => {
      if (outboxFlushingRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const pending = loadOutbox();
      if (pending.length === 0) return;
      outboxFlushingRef.current = true;
      let sentCount = 0;
      try {
        for (const item of pending) {
          const cleanMsg: ChatMessage = { ...item.msg, pendingOffline: false };
          try {
            if (item.scope === 'dm') {
              await sendDmMessageDoc(user, item.targetId, { ...cleanMsg, createdAtMs: undefined });
              setDmMessages((prev) => ({
                ...prev,
                [item.targetId]: (prev[item.targetId] ?? []).map((m) =>
                  m.id === item.id ? { ...m, pendingOffline: false } : m
                ),
              }));
              const thread = dmThreadsRef.current.find((t) => t.id === item.targetId);
              if (thread?.peerUid && thread.peerUid !== user.uid) {
                const preview =
                  cleanMsg.text ||
                  cleanMsg.docName ||
                  cleanMsg.locationTitle ||
                  (cleanMsg.type === 'voice' ? 'Sesli mesaj' : 'Fotoğraf');
                void createNotificationDoc(thread.peerUid, {
                  id: `dm-${item.targetId}-${Date.now()}`,
                  fromUid: user.uid,
                  title: `${profileRef.current.name}: ${preview}`,
                  type: 'dm',
                  targetRoute: 'chat-thread',
                  targetId: item.targetId,
                });
              }
            } else {
              await sendRoomMessageDoc(user, profileRef.current, item.targetId, cleanMsg);
              setRoomMessages((prev) => ({
                ...prev,
                [item.targetId]: (prev[item.targetId] ?? []).map((m) =>
                  m.id === item.id ? { ...m, pendingOffline: false } : m
                ),
              }));
            }
            removeOutboxItem(item.id);
            sentCount += 1;
          } catch (err) {
            if (isLikelyOfflineError(err)) {
              break;
            }
            // Drop permanently rejected items so they do not jam the queue
            removeOutboxItem(item.id);
          }
        }
        if (sentCount > 0) {
          showToast(`${sentCount} bekleyen mesaj gönderildi`);
        }
      } finally {
        outboxFlushingRef.current = false;
      }
    };

    void flushOutbox();
    const onOnline = () => {
      void flushOutbox();
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
    };
  }, [user, showToast]);

  const handleChangeDmDisappearingTimer = useCallback(
    (chatId: string, seconds: number) => {
      if (!user) return;
      void setDmDisappearingTimerDoc(chatId, seconds)
        .then(() => {
          showToast(seconds > 0 ? 'Süreli mesajlar güncellendi' : 'Süreli mesajlar kapatıldı');
        })
        .catch(() => {
          showToast('Ayar kaydedilemedi.');
        });
    },
    [user, showToast]
  );

  const handleForwardMessage = useCallback((message: ChatMessage, sourceLabel: string) => {
    setForwardPayload({ message, sourceLabel });
  }, []);

  const handleForwardToDm = useCallback(
    (targetChat: ChatThreadSummary) => {
      if (!forwardPayload) return;
      const src = forwardPayload.message;
      const cloned: ChatMessage = {
        id: `dm-fwd-${Date.now()}`,
        sender: 'me',
        type: src.type === 'layered-image' || src.type === 'poll' ? 'text' : src.type,
        text: src.type === 'poll' ? src.pollQuestion || src.text : src.text,
        mediaUrl: src.mediaUrl,
        mediaLabel: src.mediaLabel,
        docName: src.docName,
        docSize: src.docSize,
        docData: src.docData,
        locationTitle: src.locationTitle,
        locationSubtitle: src.locationSubtitle,
        voiceDuration: src.voiceDuration,
        audioData: src.audioData,
        forwarded: true,
        forwardedFrom: forwardPayload.sourceLabel,
        time: nowTime(),
      };
      setForwardPayload(null);
      handleSendDm(targetChat.id, cloned);
      showToast(`${targetChat.name} sohbetine iletildi`);
    },
    [forwardPayload, handleSendDm, showToast]
  );

  const handleForwardToRoom = useCallback(
    (targetRoom: Room) => {
      if (!forwardPayload) return;
      const src = forwardPayload.message;
      const cloned: ChatMessage = {
        id: `rm-fwd-${Date.now()}`,
        sender: 'me',
        type: src.type === 'layered-image' || src.type === 'poll' ? 'text' : src.type,
        text: src.type === 'poll' ? src.pollQuestion || src.text : src.text,
        mediaUrl: src.mediaUrl,
        mediaLabel: src.mediaLabel,
        docName: src.docName,
        docSize: src.docSize,
        docData: src.docData,
        locationTitle: src.locationTitle,
        locationSubtitle: src.locationSubtitle,
        voiceDuration: src.voiceDuration,
        audioData: src.audioData,
        forwarded: true,
        forwardedFrom: forwardPayload.sourceLabel,
        time: nowTime(),
      };
      setForwardPayload(null);
      handleSendRoomMessage(targetRoom.id, cloned);
      showToast(`${targetRoom.tag} odasına iletildi`);
    },
    [forwardPayload, handleSendRoomMessage, showToast]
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
        const publicPatch: Partial<
          Pick<
            ProfileState,
            'name' | 'bio' | 'avatar' | 'status' | 'statusNote' | 'profileLink' | 'interests'
          >
        > & {
          hideLastSeen?: boolean;
        } = {};
        if (safePatch.name !== undefined) publicPatch.name = safePatch.name;
        if (safePatch.bio !== undefined) publicPatch.bio = safePatch.bio;
        if (safePatch.statusNote !== undefined) publicPatch.statusNote = safePatch.statusNote;
        if (safePatch.profileLink !== undefined) publicPatch.profileLink = safePatch.profileLink;
        if (safePatch.interests !== undefined) publicPatch.interests = safePatch.interests;
        if (safePatch.avatar !== undefined) publicPatch.avatar = safePatch.avatar;
        if (safePatch.status !== undefined) publicPatch.status = safePatch.status;
        if (typeof patch.lastSeenVisible === 'boolean') {
          publicPatch.hideLastSeen = !patch.lastSeenVisible;
        }
        if (Object.keys(publicPatch).length > 0) {
          void saveUserPublicPatch(user.uid, publicPatch).catch(() => {});
        }
        const settingsPatch: Partial<{
          notificationsEnabled: boolean;
          roomInvitesEnabled: boolean;
          readReceiptsEnabled: boolean;
          lastSeenVisible: boolean;
          callSoundEnabled: boolean;
          ringtoneId: ProfileState['ringtoneId'];
          blockedUsers: string[];
          closeFriends: string[];
          mutedChats: string[];
          mutedRooms: string[];
          archivedChats: string[];
          manualUnreadChats: string[];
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
        if (typeof patch.lastSeenVisible === 'boolean') {
          settingsPatch.lastSeenVisible = patch.lastSeenVisible;
        }
        if (typeof patch.callSoundEnabled === 'boolean') {
          settingsPatch.callSoundEnabled = patch.callSoundEnabled;
          setCallSoundEnabled(patch.callSoundEnabled);
        }
        if (patch.ringtoneId !== undefined) {
          settingsPatch.ringtoneId = patch.ringtoneId;
          saveRingtoneId(patch.ringtoneId);
        }
        if (patch.blockedUsers !== undefined) settingsPatch.blockedUsers = patch.blockedUsers;
        if (patch.closeFriends !== undefined) settingsPatch.closeFriends = patch.closeFriends;
        if (patch.mutedChats !== undefined) settingsPatch.mutedChats = patch.mutedChats;
        if (patch.mutedRooms !== undefined) settingsPatch.mutedRooms = patch.mutedRooms;
        if (patch.archivedChats !== undefined) settingsPatch.archivedChats = patch.archivedChats;
        if (patch.manualUnreadChats !== undefined) settingsPatch.manualUnreadChats = patch.manualUnreadChats;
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
      } else if (typeof patch.lastSeenVisible === 'boolean') {
        showToast(patch.lastSeenVisible ? 'Son görülme bilgisi açıldı' : 'Son görülme gizlendi');
      } else if (typeof patch.callSoundEnabled === 'boolean') {
        showToast(patch.callSoundEnabled ? 'Gelen arama sesi açıldı' : 'Gelen arama sesi susturuldu');
      }
    },
    [user, showToast]
  );

  const handleCompleteOnboarding = useCallback(
    async (chosenName: string, chosenHandle: string) => {
      if (!user || !uid) return;
      setOnboardingBusy(true);
      try {
        try {
          window.localStorage.setItem(`skynet_pending_handle_${uid}`, chosenHandle);
        } catch {
          // ignore storage errors
        }
        if (chosenName !== user.displayName) {
          await updateProfile(user, { displayName: chosenName }).catch(() => {});
        }
        const hydrated = await ensureUserDocs(user, {
          ...EMPTY_PROFILE,
          name: chosenName,
          handle: chosenHandle,
          avatar: user.photoURL || '',
        });
        setProfile((prev) => ({
          ...prev,
          ...hydrated.profile,
          name: hydrated.profile.name || chosenName,
          handle: hydrated.profile.handle || chosenHandle,
          avatar: hydrated.profile.avatar || user.photoURL || '',
          mutedChats: hydrated.profile.mutedChats ?? [],
          mutedRooms: hydrated.profile.mutedRooms ?? [],
          archivedChats: hydrated.profile.archivedChats ?? [],
          manualUnreadChats: hydrated.profile.manualUnreadChats ?? [],
          closeFriends: hydrated.profile.closeFriends ?? [],
          statusNote: hydrated.profile.statusNote ?? '',
          clearedChats: hydrated.profile.clearedChats ?? {},
        }));
        setPinnedChatIds(hydrated.pinnedChats);
        setPinnedRoomIds(hydrated.pinnedRooms);
        await upsertDeviceSession(uid, deviceInfo);
        setOnboardingNeeded(false);
        showToast(`Hoş geldin ${chosenName}!`);
      } catch (err) {
        console.error('Onboarding error:', err);
        showToast('Profil oluşturulamadı, tekrar dene.');
      } finally {
        setOnboardingBusy(false);
      }
    },
    [user, uid, deviceInfo, showToast]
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
    clearOutbox();
    clearSensitiveLocalData({ preserveDeviceLock: true });
    setDrafts({});
    const retainedLock = getSavedPinLock();
    setPinLockState(retainedLock && retainedLock.requireOnRelogin !== false ? retainedLock : null);
    setIsAppLocked(false);
    setAuthLockPromptOpen(false);
    setAuthLockVerified(false);
    preVerifiedReloginRef.current = false;
    setQuietHours({ enabled: false, start: '23:00', end: '08:00' });
    setRoomNotifyModes({});
    setMutedStoryUsers([]);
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
    () =>
      displayChats.reduce(
        (sum, c) => (c.archived ? sum : sum + c.unreadCount + (c.unreadCount === 0 && c.manualUnread ? 1 : 0)),
        0
      ),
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
    if (peer.hideLastSeen) return 'Son görülme gizli';
    return isUserEffectivelyOnline(peer.isOnline, peer.lastSeenMs, peer.status, presenceNow)
      ? 'Çevrimiçi'
      : formatLastSeenLabel(peer.lastSeenMs, presenceNow);
  }, [activeChat, cloudUserMap, presenceNow]);

  const activeRoom = useMemo(() => {
    const listed = rooms.find((r) => r.id === activeRoomId);
    if (liveActiveRoom && liveActiveRoom.id === activeRoomId) {
      if (!listed) {
        return {
          ...liveActiveRoom,
          pinned: pinnedRoomIds.includes(liveActiveRoom.id),
          unreadCount: unreadByRoom[liveActiveRoom.id] ?? 0,
        };
      }
      const liveStamp = Math.max(liveActiveRoom.updatedAtMs ?? 0, liveActiveRoom.lastMessageAtMs ?? 0);
      const listStamp = Math.max(listed.updatedAtMs ?? 0, listed.lastMessageAtMs ?? 0);
      return liveStamp >= listStamp
        ? {
            ...liveActiveRoom,
            pinned: pinnedRoomIds.includes(liveActiveRoom.id),
            unreadCount: unreadByRoom[liveActiveRoom.id] ?? 0,
          }
        : listed;
    }
    return listed || (route === 'room-thread' ? undefined : rooms[0]);
  }, [rooms, liveActiveRoom, activeRoomId, route, pinnedRoomIds, unreadByRoom]);

  const canManageActiveRoom = Boolean(
    uid &&
      activeRoom &&
      (activeRoom.ownerId === uid || activeRoom.moderatorIds?.includes(uid))
  );

  const activeRoomIdForLogs = activeRoom?.id;
  useEffect(() => {
    if (!authReady || !uid || route !== 'room-thread' || !activeRoomIdForLogs) {
      setRoomMembers([]);
      return;
    }
    return subscribeRoomMembers(activeRoomIdForLogs, setRoomMembers);
  }, [authReady, uid, route, activeRoomIdForLogs]);

  const activeRoomLatestMsgMs = useMemo(() => {
    if (!activeRoomIdForLogs) return 0;
    const msgs = roomMessages[activeRoomIdForLogs] ?? [];
    return msgs.length > 0 ? msgs[msgs.length - 1].createdAtMs ?? 0 : 0;
  }, [activeRoomIdForLogs, roomMessages]);

  useEffect(() => {
    if (!authReady || !uid || route !== 'room-thread' || !activeRoomIdForLogs) return;
    if (!activeRoom?.joined) return;
    const key = `${activeRoomIdForLogs}:${activeRoomLatestMsgMs}`;
    if (lastRoomReadKeyRef.current === key) return;
    lastRoomReadKeyRef.current = key;
    void markRoomReadDoc(activeRoomIdForLogs, uid);
  }, [authReady, uid, route, activeRoomIdForLogs, activeRoom?.joined, activeRoomLatestMsgMs]);

  useEffect(() => {
    if (!authReady || !uid || route !== 'room-thread' || !activeRoomIdForLogs || !canManageActiveRoom) {
      setRoomModLogs([]);
      setRoomJoinRequests([]);
      return;
    }
    const unsubLogs = subscribeRoomModLogs(activeRoomIdForLogs, setRoomModLogs);
    const unsubReqs = subscribeRoomJoinRequests(activeRoomIdForLogs, setRoomJoinRequests);
    return () => {
      unsubLogs();
      unsubReqs();
    };
  }, [authReady, uid, route, activeRoomIdForLogs, canManageActiveRoom]);

  const handleApproveJoinRequest = useCallback(
    (req: RoomJoinRequest) => {
      if (!user || !activeRoom) return;
      void approveRoomJoinRequestDoc(activeRoom, req)
        .then(() => {
          void addRoomModLogDoc(activeRoom.id, {
            actorId: user.uid,
            actorName: profile.name || 'Yönetici',
            action: 'Katılım isteği onaylandı',
            targetName: req.name,
          });
          void createNotificationDoc(req.uid, {
            id: `join-approved-${activeRoom.id}-${req.uid}-${Date.now()}`,
            fromUid: user.uid,
            title: `${activeRoom.tag} katılım isteğin onaylandı`,
            type: 'invite',
            avatar: profile.avatar || '',
            targetRoute: 'room-thread',
            targetId: activeRoom.id,
          }).catch(() => {});
          showToast(`${req.name} odaya kabul edildi`);
        })
        .catch((err) => {
          console.error('Approve join request error:', err);
          showToast('İstek onaylanamadı.');
        });
    },
    [user, activeRoom, profile.name, profile.avatar, showToast]
  );

  const handleRejectJoinRequest = useCallback(
    (reqUid: string) => {
      if (!user || !activeRoom) return;
      const target = roomJoinRequests.find((r) => r.uid === reqUid);
      void rejectRoomJoinRequestDoc(activeRoom.id, reqUid)
        .then(() => {
          void addRoomModLogDoc(activeRoom.id, {
            actorId: user.uid,
            actorName: profile.name || 'Yönetici',
            action: 'Katılım isteği reddedildi',
            targetName: target?.name,
          });
          showToast('Katılım isteği reddedildi');
        })
        .catch((err) => {
          console.error('Reject join request error:', err);
          showToast('İstek reddedilemedi.');
        });
    },
    [user, activeRoom, roomJoinRequests, profile.name, showToast]
  );

  const activeContact = useMemo<ContactProfile>(() => {
    const peer = cloudUserMap.get(activeContactSlug);
    const masked = isEitherBlocked(activeContactSlug, peer?.handle);
    if (peer) {
      const online =
        !masked &&
        !peer.hideLastSeen &&
        isUserEffectivelyOnline(peer.isOnline, peer.lastSeenMs, peer.status, presenceNow);
      return {
        slug: peer.uid,
        name: peer.name,
        handle: peer.handle,
        avatar: masked ? '' : peer.avatar,
        bio: masked ? '' : peer.bio || 'SkyNet üyesi',
        statusNote: masked ? '' : peer.statusNote || '',
        profileLink: masked ? '' : peer.profileLink || '',
        interests: masked ? [] : peer.interests || [],
        hideLastSeen: Boolean(peer.hideLastSeen),
        online,
        statusText: masked
          ? ''
          : peer.hideLastSeen
            ? 'Son görülme gizli'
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

  const handleOpenMention = useCallback(
    (rawHandle: string) => {
      const normalized = rawHandle.trim().toLowerCase();
      if (!normalized) return;
      if (profile.handle && profile.handle.trim().toLowerCase() === normalized) {
        navigate('profile');
        return;
      }
      const target = cloudUsers.find((u) => u.handle.trim().toLowerCase() === normalized);
      if (target) {
        navigate('contact-profile', target.uid);
      } else {
        showToast('Kullanıcı profili bulunamadı.');
      }
    },
    [profile.handle, cloudUsers, navigate, showToast]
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
          deviceLock={!user ? pinLockState : null}
          deviceLockVerified={authLockVerified}
          onRequestDeviceUnlock={() => setAuthLockPromptOpen(true)}
          onClearDeviceLock={() => {
            clearPinLock();
            setPinLockState(null);
            setAuthLockVerified(false);
            setAuthLockPromptOpen(false);
            preVerifiedReloginRef.current = false;
            showToast('Cihaz kilidi kaldırıldı');
          }}
        />
        {authLockPromptOpen && pinLockState && !user && (
          <PinLockOverlay
            pinState={pinLockState}
            title="Cihaz Kilidini Doğrula"
            subtitle="Doğrulama tamamlandığında hesabına hızlıca devam edebilirsin."
            onStateChange={(next) => setPinLockState(next)}
            onCancel={() => setAuthLockPromptOpen(false)}
            onUnlock={() => {
              preVerifiedReloginRef.current = true;
              setAuthLockVerified(true);
              setAuthLockPromptOpen(false);
              showToast('Cihaz doğrulandı. Hesabınla devam et.');
            }}
          />
        )}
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
      case 'call': {
        const callThreadId = uid && activeContact.slug ? getDmThreadId(uid, activeContact.slug) : '';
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
            messages={callThreadId ? (dmMessages[callThreadId] ?? []) : []}
            onSendMessage={
              callThreadId && user
                ? (msgText) => {
                    const msg: ChatMessage = {
                      id: `dm-call-${Date.now()}`,
                      sender: 'me',
                      type: 'text',
                      text: msgText,
                      time: nowTime(),
                    };
                    handleSendDm(callThreadId, msg);
                  }
                : undefined
            }
            onEndCall={(reason, meta) => {
              const peerUid = activeContact.slug;
              const endedMode = meta?.mode ?? callMode;
              const peerName = activeContact.name;
              if (meta?.shouldLog && peerUid) {
                logCallOutcomeToDm(peerUid, meta);
              }
              setActiveCallSession({ callId: null, isCaller: true, offer: null });
              goBack('chat-thread');
              if (peerUid) {
                const outcomeLabel =
                  meta?.outcome === 'missed'
                    ? 'Cevapsız arama'
                    : meta?.outcome === 'declined'
                      ? 'Arama reddedildi'
                      : meta?.outcome === 'failed'
                        ? 'Bağlantı kesildi'
                        : reason || 'Arama sonlandı';
                setLastEndedCall({
                  peerUid,
                  name: peerName,
                  mode: endedMode,
                  outcomeLabel,
                });
              } else {
                showToast(reason || 'Arama sonlandı');
              }
            }}
            onShowToast={showToast}
          />
        );
      }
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
            onToggleArchiveChat={handleToggleArchiveChat}
            onToggleManualUnread={handleToggleManualUnread}
            onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
            readReceiptsEnabled={profile.readReceiptsEnabled}
            currentUid={uid}
            callHistory={callHistory}
            onStartCallFromHistory={handleStartCall}
            savedItemsCount={savedItems.length}
            onOpenSavedItems={() => setSavedItemsModalOpen(true)}
            drafts={drafts}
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
            drafts={drafts}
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
            drafts={drafts}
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
              onToggleArchiveChat={handleToggleArchiveChat}
              onToggleManualUnread={handleToggleManualUnread}
              onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
              readReceiptsEnabled={profile.readReceiptsEnabled}
              currentUid={uid}
              callHistory={callHistory}
              onStartCallFromHistory={handleStartCall}
              savedItemsCount={savedItems.length}
              onOpenSavedItems={() => setSavedItemsModalOpen(true)}
              drafts={drafts}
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
            onChangeDisappearingTimer={handleChangeDmDisappearingTimer}
            onForwardMessage={handleForwardMessage}
            starredMessageIds={starredMessageIds}
            onToggleStarMessage={(msg, label) =>
              handleToggleStarMessage(msg, 'dm', activeChat.id, label)
            }
            chatWallpaperClass={chatWallpaperClass}
            onDraftChange={handleDraftChange}
            initialUnreadCount={enteredUnreadRef.current.get(`dm:${activeChat.id}`) ?? 0}
            currentHandle={profile.handle}
            onMentionClick={handleOpenMention}
            cloudUsers={cloudUsers}
            currentUid={uid}
            currentName={profile.name || 'Sen'}
            currentAvatar={profile.avatar || ''}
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
            notifyMode={
              roomNotifyModes[activeRoom.id] ||
              (profile.mutedRooms?.includes(activeRoom.id) ? 'muted' : 'all')
            }
            onChangeNotifyMode={(mode) => handleChangeRoomNotifyMode(activeRoom.id, mode)}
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
            onRemoveMember={handleRemoveRoomMember}
            onRegenerateInviteCode={handleRegenerateRoomInviteCode}
            onToggleModerator={handleToggleRoomModerator}
            onTransferOwnership={handleTransferRoomOwnership}
            onBulkInviteMembers={handleBulkInviteMembers}
            onForwardMessage={handleForwardMessage}
            starredMessageIds={starredMessageIds}
            onToggleStarMessage={(msg, label) =>
              handleToggleStarMessage(msg, 'room', activeRoom.id, label)
            }
            chatWallpaperClass={chatWallpaperClass}
            onDraftChange={handleDraftChange}
            currentHandle={profile.handle}
            initialUnreadCount={enteredUnreadRef.current.get(`room:${activeRoom.id}`) ?? 0}
            onBanMember={handleBanRoomMember}
            onUnbanMember={handleUnbanRoomMember}
            onToggleMuteMember={handleToggleMuteRoomMember}
            modLogs={roomModLogs}
            roomMembers={roomMembers}
            joinRequests={roomJoinRequests}
            onApproveJoinRequest={handleApproveJoinRequest}
            onRejectJoinRequest={handleRejectJoinRequest}
            currentUser={
              uid
                ? {
                    uid,
                    name: profile.name || 'Sen',
                    handle: profile.handle || '',
                    avatar: profile.avatar || '',
                  }
                : undefined
            }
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
            drafts={drafts}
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
            highlights={contactHighlights}
            onOpenHighlight={(item) => {
              const idx = Math.max(0, contactHighlights.findIndex((h) => h.id === item.id));
              setCustomStoryViewer({
                stories: [
                  {
                    id: `hl-${activeContact.slug}`,
                    slug: activeContact.slug,
                    name: activeContact.name,
                    avatar: activeContact.avatar,
                    isSelf: false,
                    items: contactHighlights,
                  },
                ],
                initialUserIndex: 0,
                initialItemIndex: idx,
              });
            }}
            hasUnseenStory={Boolean(
              activeContactStoryUser && hasUnseenStoryItems(activeContactStoryUser.items, seenStoryIds, uid)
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
            accentTheme={accentTheme}
            onChangeAccentTheme={handleChangeAccentTheme}
            chatWallpaper={chatWallpaper}
            onChangeChatWallpaper={handleChangeChatWallpaper}
            mutedChatLabels={(profile.mutedChats || []).map((id) => {
              const found = displayChats.find((c) => c.id === id);
              return { id, label: found?.name || id };
            })}
            mutedRoomLabels={(profile.mutedRooms || []).map((id) => {
              const found = rooms.find((r) => r.id === id);
              return { id, label: found?.tag || id };
            })}
            onUnmuteChat={(id) => {
              const found = displayChats.find((c) => c.id === id);
              handleToggleMuteChat(id, found?.name || 'Sohbet');
            }}
            onUnmuteRoom={(id) => handleToggleMuteRoom(id)}
            cloudUsers={cloudUsers}
            onToggleCloseFriend={(friendUid) => {
              const current = profile.closeFriends ?? [];
              const next = current.includes(friendUid)
                ? current.filter((id) => id !== friendUid)
                : [...current, friendUid];
              handleUpdateProfile({ closeFriends: next });
            }}
            quietHours={quietHours}
            onChangeQuietHours={(next) => {
              setQuietHours(next);
              saveQuietHours(next);
            }}
            pinEnabled={Boolean(pinLockState)}
            pinLockState={pinLockState}
            onSetPin={async (pin, currentPin) => {
              if (hasConfiguredPin(pinLockState)) {
                const ok = await verifyPinLock(currentPin || '', pinLockState!);
                if (!ok) {
                  showToast('Mevcut PIN kodu hatalı.');
                  return false;
                }
              }
              const saved = await savePinLock(pin, pinLockState, uid || undefined);
              setPinLockState(saved);
              showToast(hasConfiguredPin(pinLockState) ? 'PIN kodu güncellendi' : 'Uygulama PIN kilidi etkinleştirildi');
              return true;
            }}
            onDisablePin={async (currentPin) => {
              if (hasConfiguredPin(pinLockState)) {
                const ok = await verifyPinLock(currentPin || '', pinLockState!);
                if (!ok) {
                  showToast('Mevcut PIN kodu hatalı.');
                  return false;
                }
              }
              clearPinLock();
              setPinLockState(null);
              setIsAppLocked(false);
              showToast('Cihaz kilidi kaldırıldı');
              return true;
            }}
            onEnableBiometric={async () => {
              const targetUid = uid || 'skynet-user';
              const displayName = profile.name || user?.email || 'SkyNet Kullanıcısı';
              const result = await registerBiometricCredential(targetUid, displayName);
              if (!result.ok) {
                showToast(result.error);
                return false;
              }
              const next = saveLockPreferences(pinLockState, {
                ownerUid: targetUid,
                biometricEnabled: true,
                biometricCredentialId: result.credentialId,
                preferBiometricOnOpen: true,
              });
              setPinLockState(next);
              showToast('Biyometrik kilit etkinleştirildi');
              return true;
            }}
            onDisableBiometric={() => {
              if (!pinLockState) return;
              if (!hasConfiguredPin(pinLockState) && hasConfiguredBiometric(pinLockState)) {
                clearPinLock();
                setPinLockState(null);
                setIsAppLocked(false);
                showToast('Biyometrik kilit kapatıldı');
                return;
              }
              const next = saveLockPreferences(pinLockState, {
                biometricEnabled: false,
                biometricCredentialId: undefined,
              });
              setPinLockState(next);
              showToast('Biyometrik doğrulama devre dışı bırakıldı');
            }}
            onUpdateLockPrefs={(patch) => {
              const next = saveLockPreferences(pinLockState, patch);
              setPinLockState(next);
            }}
            onLockNow={() => setIsAppLocked(true)}
            archivedStories={archivedStories}
            onOpenArchivedStory={(item) => {
              const idx = Math.max(0, archivedStories.findIndex((s) => s.id === item.id));
              setCustomStoryViewer({
                stories: [
                  {
                    id: `arch-${uid || 'self'}`,
                    slug: uid || 'self',
                    name: profile.name,
                    avatar: profile.avatar || user?.photoURL || '',
                    isSelf: true,
                    items: archivedStories,
                  },
                ],
                initialUserIndex: 0,
                initialItemIndex: idx,
              });
            }}
            onToggleStoryHighlight={handleToggleStoryHighlight}
            exportChats={displayChats.map((c) => ({ id: c.id, label: c.name }))}
            exportRooms={rooms
              .filter((r) => r.joined || (uid && r.ownerId === uid))
              .map((r) => ({ id: r.id, label: r.tag }))}
            onExportChat={async (chatId, format) => {
              if (!uid) return;
              const target = displayChats.find((c) => c.id === chatId);
              if (!target) return;
              try {
                const loaded = dmMessages[chatId];
                const msgs =
                  loaded && loaded.length > 0
                    ? loaded
                    : await fetchDmMessagesOnce(chatId, uid, 120);
                const base = sanitizeExportFilename(target.name);
                if (format === 'txt') {
                  downloadTextFile(`${base}.txt`, formatChatAsTxt(target.name, msgs, profile.name || 'Sen'), 'text/plain');
                } else {
                  downloadTextFile(`${base}.json`, formatChatAsJson(target.name, msgs, profile.name || 'Sen'), 'application/json');
                }
                showToast(`${target.name} ${format.toUpperCase()} olarak indirildi`);
              } catch {
                showToast('Sohbet dışa aktarılamadı.');
              }
            }}
            onExportRoom={async (roomId, format) => {
              if (!uid) return;
              const target = rooms.find((r) => r.id === roomId);
              if (!target) return;
              try {
                const loaded = roomMessages[roomId];
                const msgs =
                  loaded && loaded.length > 0
                    ? loaded
                    : await fetchRoomMessagesOnce(roomId, uid, 120);
                const base = sanitizeExportFilename(target.tag);
                if (format === 'txt') {
                  downloadTextFile(`${base}.txt`, formatChatAsTxt(target.tag, msgs, profile.name || 'Sen'), 'text/plain');
                } else {
                  downloadTextFile(`${base}.json`, formatChatAsJson(target.tag, msgs, profile.name || 'Sen'), 'application/json');
                }
                showToast(`${target.tag} ${format.toUpperCase()} olarak indirildi`);
              } catch {
                showToast('Oda dışa aktarılamadı.');
              }
            }}
            onExportAllData={async (format) => {
              if (!uid) return;
              try {
                const myRooms = rooms.filter((r) => r.joined || r.ownerId === uid);
                const entries: BulkExportEntry[] = [];
                for (const chat of displayChats) {
                  const loaded = dmMessages[chat.id];
                  const msgs =
                    loaded && loaded.length > 0
                      ? loaded
                      : await fetchDmMessagesOnce(chat.id, uid, 120).catch(() => []);
                  entries.push({ kind: 'dm', title: chat.name, messages: msgs });
                }
                for (const room of myRooms) {
                  const loaded = roomMessages[room.id];
                  const msgs =
                    loaded && loaded.length > 0
                      ? loaded
                      : await fetchRoomMessagesOnce(room.id, uid, 120).catch(() => []);
                  entries.push({ kind: 'room', title: room.tag, messages: msgs });
                }
                const stamp = new Date().toISOString().slice(0, 10);
                if (format === 'txt') {
                  downloadTextFile(`skynet_yedek_${stamp}.txt`, formatBulkBackupAsTxt(entries, profile.name || 'Sen'), 'text/plain');
                } else {
                  downloadTextFile(`skynet_yedek_${stamp}.json`, formatBulkBackupAsJson(entries, profile.name || 'Sen'), 'application/json');
                }
                showToast(`Tüm veriler ${format.toUpperCase()} olarak indirildi`);
              } catch {
                showToast('Yedek oluşturulamadı.');
              }
            }}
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
            onOpenStory={(index, itemIndex = 0) => {
              setStoryViewerItemIdx(itemIndex);
              setStoryViewerIndex(index);
            }}
            onOpenStoryCreator={() => setStoryCreatorOpen(true)}
            onOpenCreateRoom={() => setCreateRoomOpen(true)}
            onOpenNewChat={() => setNewChatOpen(true)}
            onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
            onStartCloudChat={(person) => void handleStartCloudChat(person)}
            readReceiptsEnabled={profile.readReceiptsEnabled}
            currentUid={uid}
            mutedStoryUsers={mutedStoryUsers}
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
          onOpenGlobalSearch={() => setGlobalSearchOpen(true)}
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
      {(customStoryViewer !== null || storyViewerIndex !== null) && (
        <StoryViewerModal
          stories={customStoryViewer ? customStoryViewer.stories : liveStories}
          initialUserIndex={customStoryViewer ? customStoryViewer.initialUserIndex : storyViewerIndex!}
          initialItemIndex={customStoryViewer ? customStoryViewer.initialItemIndex : storyViewerItemIdx}
          currentUid={uid}
          viewerDirectory={cloudUsers}
          onClose={() => {
            setCustomStoryViewer(null);
            setStoryViewerIndex(null);
            setStoryViewerItemIdx(0);
          }}
          onMarkSeen={handleMarkStorySeen}
          onStoryView={handleStoryView}
          onOpenProfile={handleOpenProfileFromStory}
          onReplyStory={handleReplyStory}
          onReactStory={handleReactStory}
          onDeleteStory={handleDeleteStory}
          onToggleHighlight={handleToggleStoryHighlight}
          onArchiveStory={handleArchiveStory}
          mutedStoryUsers={mutedStoryUsers}
          onToggleMuteUser={handleToggleMuteStoryUser}
          onShowToast={showToast}
        />
      )}

      {globalSearchOpen && (
        <GlobalSearchModal
          chats={displayChats}
          rooms={rooms}
          dmMessages={dmMessages}
          roomMessages={roomMessages}
          users={cloudUserRecords}
          currentUid={uid}
          onClose={() => setGlobalSearchOpen(false)}
          onNavigate={navigate}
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
          closeFriendsCount={profile.closeFriends?.length ?? 0}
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

      {forwardPayload && (
        <ForwardMessageModal
          message={forwardPayload.message}
          chats={displayChats}
          rooms={rooms}
          onClose={() => setForwardPayload(null)}
          onSelectDm={handleForwardToDm}
          onSelectRoom={handleForwardToRoom}
        />
      )}

      {savedItemsModalOpen && (
        <SavedItemsModal
          items={savedItems}
          onClose={() => setSavedItemsModalOpen(false)}
          onAddNote={handleAddPersonalNote}
          onDeleteItem={handleDeleteSavedItem}
          onOpenSource={handleOpenSavedSource}
        />
      )}

      {onboardingNeeded && user && (
        <UsernameOnboardingModal
          defaultName={user.displayName || ''}
          defaultHandleSuggestion={user.email?.split('@')[0] || user.displayName || ''}
          email={user.email}
          busy={onboardingBusy}
          onSubmit={handleCompleteOnboarding}
          onSignOut={() => {
            setOnboardingNeeded(false);
            void handleSignOut();
          }}
        />
      )}

      {/* Floating One-Tap Redial Prompt */}
      {lastEndedCall && route !== 'call' && (
        <div
          role="status"
          aria-live="polite"
          className="skynet-toast-in fixed bottom-24 lg:bottom-8 left-1/2 -translate-x-1/2 z-[59] w-[calc(100%-2rem)] max-w-[380px] rounded-[22px] bg-surface-elevated border border-outline-variant shadow-2xl px-4 py-3 flex items-center gap-3"
        >
          <span className="w-9 h-9 rounded-full bg-primary/15 border border-primary/40 text-primary flex items-center justify-center shrink-0">
            {lastEndedCall.mode === 'video' ? (
              <Video className="w-4 h-4" />
            ) : (
              <Phone className="w-4 h-4" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-white truncate">
              {lastEndedCall.name}
            </p>
            <p className="text-[11px] text-on-surface-variant truncate">
              {lastEndedCall.outcomeLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const target = lastEndedCall;
              setLastEndedCall(null);
              handleStartCall(target.mode, target.peerUid);
            }}
            className="px-3.5 py-2 rounded-full bg-primary hover:bg-primary-hover text-white text-[12px] font-semibold shrink-0 active:scale-95 transition-all cursor-pointer"
          >
            Geri Ara
          </button>
          <button
            type="button"
            onClick={() => setLastEndedCall(null)}
            aria-label="Kapat"
            className="w-8 h-8 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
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
      {/* App Biometric / PIN Lock Overlay */}
      {isAppLocked && pinLockState && (
        <PinLockOverlay
          pinState={pinLockState}
          onStateChange={(next) => setPinLockState(next)}
          onUnlock={() => setIsAppLocked(false)}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  );
}
