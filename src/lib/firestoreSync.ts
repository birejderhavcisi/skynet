import type { User } from 'firebase/auth';
import {
  Timestamp,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  generateInviteCode,
  getMyReactionsFromMap,
  isMessageExpired,
  isStoryActive,
} from '../utils/chatLogic';
import type {
  ActiveSession,
  AppNotification,
  ChatMessage,
  ChatThreadSummary,
  PinnedMessageSummary,
  ProfileState,
  RingtoneId,
  Room,
  RoomJoinRequest,
  RoomMemberRead,
  RoomModLog,
  RouteName,
  SavedItem,
  StoryItem,
  StoryUser,
  UserStatusOption,
} from '../types';
import { OperationType, db, handleFirestoreError } from './firebase';

const VALID_STATUSES: UserStatusOption[] = [
  'Çevrimiçi',
  'Meşgul',
  'Rahatsız Etme',
  'Görünmez',
];

export function clampString(value: string | undefined, maxLen: number): string {
  const cleaned = (value ?? '').trim();
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 64);
  return cleaned || `id-${Date.now()}`;
}

export function sanitizeHandle(raw: string | undefined, fallbackName = 'kullanici'): string {
  const base = (raw || fallbackName)
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, '');
  const trimmed = base.slice(0, 30) || 'skynet';
  return `@${trimmed}`;
}

export function isLegacyDefaultAvatar(url: string | undefined): boolean {
  if (!url) return false;
  return url.startsWith('/src/assets/images/avatar_');
}

/**
 * Ensures only safe, compact URLs (<= 500 chars) are persisted to Firestore.
 * Large Base64 data URLs stay local to avoid Firestore's 1 MiB doc limit and write costs.
 */
export function sanitizeSafeUrl(
  url: string | undefined,
  fallback = ''
): string {
  if (!url || isLegacyDefaultAvatar(url)) return fallback;
  if (url.length <= 500 && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/'))) {
    return url;
  }
  return fallback;
}

/**
 * Validates profile avatar URLs: allows compact http(s)/relative URLs (<= 500)
 * OR compressed Base64 data:image/* strings up to 200,000 chars for UserPublic.
 */
export function sanitizeAvatarUrl(
  url: string | undefined,
  fallback = ''
): string {
  if (!url || isLegacyDefaultAvatar(url)) return fallback;
  if (url.length <= 500 && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/'))) {
    return url;
  }
  if (url.startsWith('data:image/') && url.length <= 200000) {
    return url;
  }
  return fallback;
}

/**
 * Validates chat message image URLs: allows compact http(s)/relative URLs
 * OR compressed data:image/* Base64 strings up to 500,000 chars.
 * Never substitutes an unrelated fallback portrait.
 */
export function sanitizeMessageImageUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  if (url.length <= 500 && (url.startsWith('https://') || url.startsWith('http://') || url.startsWith('/'))) {
    return url;
  }
  if (url.startsWith('data:image/') && url.length <= 500000) {
    return url;
  }
  return undefined;
}

export function formatFirestoreTime(ts: unknown): string {
  if (ts instanceof Timestamp) {
    const d = ts.toDate();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface HydratedCloudProfile {
  profile: Partial<ProfileState>;
  pinnedChats: string[];
  pinnedRooms: string[];
}

export async function checkUserDocExists(uid: string): Promise<boolean> {
  const publicRef = doc(db, 'users', uid);
  try {
    const snap = await getDocFromServer(publicRef);
    return snap.exists();
  } catch {
    try {
      const snap = await getDoc(publicRef);
      return snap.exists();
    } catch {
      return false;
    }
  }
}

export async function ensureUserDocs(
  user: User,
  fallbackProfile: ProfileState
): Promise<HydratedCloudProfile> {
  const uid = user.uid;
  const publicPath = `users/${uid}`;
  const settingsPath = `users/${uid}/private/settings`;

  const publicRef = doc(db, 'users', uid);
  const settingsRef = doc(db, 'users', uid, 'private', 'settings');

  let publicSnap;
  try {
    try {
      publicSnap = await getDocFromServer(publicRef);
    } catch {
      publicSnap = await getDoc(publicRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, publicPath);
  }

  let settingsSnap;
  try {
    try {
      settingsSnap = await getDocFromServer(settingsRef);
    } catch {
      settingsSnap = await getDoc(settingsRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  const defaultName = clampString(user.displayName || fallbackProfile.name, 40) || 'Kullanıcı';
  let pendingHandle = '';
  try {
    pendingHandle = window.localStorage.getItem(`skynet_pending_handle_${uid}`) || '';
  } catch {
    // ignore storage errors
  }
  const emailLocal = user.email?.split('@')[0] || defaultName;
  const defaultHandle = sanitizeHandle(pendingHandle || emailLocal, defaultName);
  const defaultAvatar = sanitizeSafeUrl(user.photoURL || fallbackProfile.avatar, '');

  let hydratedName = defaultName;
  let hydratedHandle = defaultHandle;
  let hydratedBio = clampString(fallbackProfile.bio, 160);
  let hydratedAvatar = defaultAvatar;
  let hydratedStatus: UserStatusOption = VALID_STATUSES.includes(fallbackProfile.status)
    ? fallbackProfile.status
    : 'Çevrimiçi';
  let hydratedStatusNote = clampString(fallbackProfile.statusNote, 80);
  let hydratedProfileLink = clampString(fallbackProfile.profileLink, 200);
  let hydratedInterests: string[] = Array.isArray(fallbackProfile.interests)
    ? fallbackProfile.interests.filter((x): x is string => typeof x === 'string').slice(0, 8)
    : [];

  const clearPendingHandle = () => {
    if (!pendingHandle) return;
    try {
      window.localStorage.removeItem(`skynet_pending_handle_${uid}`);
    } catch {
      // ignore storage errors
    }
  };

  const applyPublicData = (data: Record<string, unknown>) => {
    hydratedName = typeof data.name === 'string' && data.name.trim() ? data.name : defaultName;
    hydratedHandle = typeof data.handle === 'string' ? data.handle : defaultHandle;
    hydratedBio = typeof data.bio === 'string' ? data.bio : hydratedBio;
    hydratedStatusNote = typeof data.statusNote === 'string' ? data.statusNote : hydratedStatusNote;
    hydratedProfileLink = typeof data.profileLink === 'string' ? data.profileLink : hydratedProfileLink;
    if (Array.isArray(data.interests)) {
      hydratedInterests = data.interests
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .slice(0, 8);
    }
    const rawAvatar = typeof data.avatar === 'string' ? data.avatar : '';
    hydratedAvatar = isLegacyDefaultAvatar(rawAvatar) ? '' : rawAvatar || defaultAvatar;
    if (VALID_STATUSES.includes(data.status as UserStatusOption)) {
      hydratedStatus = data.status as UserStatusOption;
    }
    clearPendingHandle();
  };

  const isPermissionDenied = (err: unknown): boolean => {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    return code === 'permission-denied';
  };

  if (!publicSnap.exists()) {
    const publicPayload = {
      uid,
      name: defaultName,
      handle: defaultHandle,
      bio: hydratedBio,
      avatar: defaultAvatar,
      status: hydratedStatus,
      statusNote: hydratedStatusNote,
      isPublic: true,
      isOnline: true,
      hideLastSeen: !fallbackProfile.lastSeenVisible,
      lastSeenAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(publicRef, publicPayload);
      clearPendingHandle();
    } catch (error) {
      if (isPermissionDenied(error)) {
        try {
          const recheck = await getDocFromServer(publicRef);
          if (recheck.exists()) {
            applyPublicData(recheck.data() as Record<string, unknown>);
            await updateDoc(publicRef, {
              isOnline: true,
              lastSeenAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          } else {
            await user.getIdToken(true);
            await setDoc(publicRef, publicPayload);
            clearPendingHandle();
          }
        } catch (retryError) {
          handleFirestoreError(retryError, OperationType.CREATE, publicPath);
        }
      } else {
        handleFirestoreError(error, OperationType.CREATE, publicPath);
      }
    }
  } else {
    applyPublicData(publicSnap.data() as Record<string, unknown>);
  }

  let notificationsEnabled = fallbackProfile.notificationsEnabled;
  let roomInvitesEnabled = fallbackProfile.roomInvitesEnabled;
  let readReceiptsEnabled = fallbackProfile.readReceiptsEnabled;
  let lastSeenVisible = fallbackProfile.lastSeenVisible;
  let callSoundEnabled = fallbackProfile.callSoundEnabled;
  let ringtoneId: RingtoneId = fallbackProfile.ringtoneId || 'melody';
  let blockedUsers = fallbackProfile.blockedUsers.slice(0, 50);
  let closeFriends = (fallbackProfile.closeFriends ?? []).slice(0, 100);
  let pinnedChats: string[] = [];
  let pinnedRooms: string[] = [];
  let mutedChats: string[] = fallbackProfile.mutedChats.slice(0, 50);
  let mutedRooms: string[] = fallbackProfile.mutedRooms.slice(0, 50);
  let archivedChats: string[] = (fallbackProfile.archivedChats ?? []).slice(0, 50);
  let manualUnreadChats: string[] = (fallbackProfile.manualUnreadChats ?? []).slice(0, 50);
  let clearedChats: Record<string, number> = { ...fallbackProfile.clearedChats };

  const applySettingsData = (s: Record<string, unknown>) => {
    notificationsEnabled = Boolean(s.notificationsEnabled ?? notificationsEnabled);
    roomInvitesEnabled = Boolean(s.roomInvitesEnabled ?? roomInvitesEnabled);
    readReceiptsEnabled = Boolean(s.readReceiptsEnabled ?? readReceiptsEnabled);
    if (typeof s.lastSeenVisible === 'boolean') lastSeenVisible = s.lastSeenVisible;
    if (typeof s.callSoundEnabled === 'boolean') callSoundEnabled = s.callSoundEnabled;
    if (s.ringtoneId === 'melody' || s.ringtoneId === 'crystal' || s.ringtoneId === 'classic') {
      ringtoneId = s.ringtoneId;
    }
    blockedUsers = Array.isArray(s.blockedUsers) ? s.blockedUsers.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    closeFriends = Array.isArray(s.closeFriends) ? s.closeFriends.filter((x): x is string => typeof x === 'string').slice(0, 100) : [];
    pinnedChats = Array.isArray(s.pinnedChats) ? s.pinnedChats.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    pinnedRooms = Array.isArray(s.pinnedRooms) ? s.pinnedRooms.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    mutedChats = Array.isArray(s.mutedChats) ? s.mutedChats.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    mutedRooms = Array.isArray(s.mutedRooms) ? s.mutedRooms.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    archivedChats = Array.isArray(s.archivedChats) ? s.archivedChats.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    manualUnreadChats = Array.isArray(s.manualUnreadChats) ? s.manualUnreadChats.filter((x): x is string => typeof x === 'string').slice(0, 50) : [];
    if (s.clearedChats && typeof s.clearedChats === 'object') {
      const parsed: Record<string, number> = {};
      for (const [k, v] of Object.entries(s.clearedChats as Record<string, unknown>)) {
        if (typeof v === 'number' && Number.isFinite(v)) parsed[k] = v;
      }
      clearedChats = parsed;
    }
  };

  if (!settingsSnap.exists()) {
    const settingsPayload = {
      ownerId: uid,
      email: clampString(user.email || '', 160),
      notificationsEnabled,
      roomInvitesEnabled,
      readReceiptsEnabled,
      lastSeenVisible,
      callSoundEnabled,
      ringtoneId,
      blockedUsers,
      closeFriends,
      pinnedChats,
      pinnedRooms,
      mutedChats,
      mutedRooms,
      archivedChats,
      manualUnreadChats,
      clearedChats,
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(settingsRef, settingsPayload);
    } catch (error) {
      if (isPermissionDenied(error)) {
        try {
          const recheck = await getDocFromServer(settingsRef);
          if (recheck.exists()) {
            applySettingsData(recheck.data() as Record<string, unknown>);
          } else {
            await user.getIdToken(true);
            await setDoc(settingsRef, settingsPayload);
          }
        } catch (retryError) {
          handleFirestoreError(retryError, OperationType.CREATE, settingsPath);
        }
      } else {
        handleFirestoreError(error, OperationType.CREATE, settingsPath);
      }
    }
  } else {
    applySettingsData(settingsSnap.data() as Record<string, unknown>);
  }

  return {
    profile: {
      name: hydratedName,
      handle: hydratedHandle,
      bio: hydratedBio,
      avatar: hydratedAvatar,
      status: hydratedStatus,
      statusNote: hydratedStatusNote,
      profileLink: hydratedProfileLink,
      interests: hydratedInterests,
      notificationsEnabled,
      roomInvitesEnabled,
      readReceiptsEnabled,
      lastSeenVisible,
      callSoundEnabled,
      ringtoneId,
      blockedUsers,
      closeFriends,
      mutedChats,
      mutedRooms,
      archivedChats,
      manualUnreadChats,
      clearedChats,
    },
    pinnedChats,
    pinnedRooms,
  };
}

export async function saveUserPublicPatch(
  uid: string,
  patch: Partial<
    Pick<ProfileState, 'name' | 'bio' | 'avatar' | 'status' | 'statusNote' | 'profileLink' | 'interests'>
  > & {
    hideLastSeen?: boolean;
  }
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.name !== undefined) {
    const cleanName = clampString(patch.name, 40);
    if (cleanName) payload.name = cleanName;
  }
  if (patch.bio !== undefined) payload.bio = clampString(patch.bio, 160);
  if (patch.avatar !== undefined) payload.avatar = sanitizeAvatarUrl(patch.avatar, '');
  if (patch.status !== undefined && VALID_STATUSES.includes(patch.status)) {
    payload.status = patch.status;
  }
  if (patch.statusNote !== undefined) {
    payload.statusNote = clampString(patch.statusNote, 80);
  }
  if (patch.profileLink !== undefined) {
    payload.profileLink = clampString(patch.profileLink, 200);
  }
  if (Array.isArray(patch.interests)) {
    payload.interests = patch.interests
      .map((t) => clampString(t, 24))
      .filter(Boolean)
      .slice(0, 8);
  }
  if (typeof patch.hideLastSeen === 'boolean') {
    payload.hideLastSeen = patch.hideLastSeen;
  }
  if (Object.keys(payload).length <= 1) return;
  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveUserSettingsPatch(
  uid: string,
  patch: Partial<{
    notificationsEnabled: boolean;
    roomInvitesEnabled: boolean;
    readReceiptsEnabled: boolean;
    lastSeenVisible: boolean;
    callSoundEnabled: boolean;
    ringtoneId: RingtoneId;
    blockedUsers: string[];
    closeFriends: string[];
    pinnedChats: string[];
    pinnedRooms: string[];
    mutedChats: string[];
    mutedRooms: string[];
    archivedChats: string[];
    manualUnreadChats: string[];
    clearedChats: Record<string, number>;
  }>
): Promise<void> {
  const path = `users/${uid}/private/settings`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof patch.notificationsEnabled === 'boolean') payload.notificationsEnabled = patch.notificationsEnabled;
  if (typeof patch.roomInvitesEnabled === 'boolean') payload.roomInvitesEnabled = patch.roomInvitesEnabled;
  if (typeof patch.readReceiptsEnabled === 'boolean') payload.readReceiptsEnabled = patch.readReceiptsEnabled;
  if (typeof patch.lastSeenVisible === 'boolean') payload.lastSeenVisible = patch.lastSeenVisible;
  if (typeof patch.callSoundEnabled === 'boolean') payload.callSoundEnabled = patch.callSoundEnabled;
  if (patch.ringtoneId === 'melody' || patch.ringtoneId === 'crystal' || patch.ringtoneId === 'classic') {
    payload.ringtoneId = patch.ringtoneId;
  }
  if (patch.blockedUsers) payload.blockedUsers = patch.blockedUsers.slice(0, 50);
  if (patch.closeFriends) payload.closeFriends = Array.from(new Set(patch.closeFriends)).slice(0, 100);
  if (patch.pinnedChats) payload.pinnedChats = patch.pinnedChats.slice(0, 50);
  if (patch.pinnedRooms) payload.pinnedRooms = patch.pinnedRooms.slice(0, 50);
  if (patch.mutedChats) payload.mutedChats = patch.mutedChats.slice(0, 50);
  if (patch.mutedRooms) payload.mutedRooms = patch.mutedRooms.slice(0, 50);
  if (patch.archivedChats) payload.archivedChats = Array.from(new Set(patch.archivedChats)).slice(0, 50);
  if (patch.manualUnreadChats) payload.manualUnreadChats = Array.from(new Set(patch.manualUnreadChats)).slice(0, 50);
  if (patch.clearedChats) payload.clearedChats = patch.clearedChats;
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'settings'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export const ONLINE_WINDOW_MS = 3 * 60 * 1000;
export const TYPING_TTL_MS = 10 * 1000;

export interface PublicUserRecord {
  uid: string;
  name: string;
  handle: string;
  avatar: string;
  bio: string;
  status: UserStatusOption;
  statusNote?: string;
  profileLink?: string;
  interests?: string[];
  isOnline: boolean;
  hideLastSeen?: boolean;
  lastSeenMs: number;
}

export interface TypingEntry {
  uid: string;
  name: string;
  avatar: string;
  updatedAtMs: number;
}

export function isUserEffectivelyOnline(
  isOnline: boolean | undefined,
  lastSeenMs: number | undefined,
  status: UserStatusOption | undefined,
  nowMs = Date.now()
): boolean {
  if (status === 'Görünmez') return false;
  if (!isOnline || !lastSeenMs) return false;
  return nowMs - lastSeenMs <= ONLINE_WINDOW_MS;
}

export function formatLastSeenLabel(
  lastSeenMs: number | undefined,
  nowMs = Date.now()
): string {
  if (!lastSeenMs) return 'Çevrimdışı';
  const diffMs = Math.max(0, nowMs - lastSeenMs);
  if (diffMs < 60 * 1000) return 'Az önce aktifti';
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const d = new Date(lastSeenMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `Son görülme ${hh}:${mm}`;
}

function mapDocToPublicUser(docId: string, data: Record<string, unknown>): PublicUserRecord {
  const lastSeenRaw = data.lastSeenAt;
  const lastSeenMs =
    lastSeenRaw instanceof Timestamp
      ? lastSeenRaw.toMillis()
      : data.updatedAt instanceof Timestamp
        ? data.updatedAt.toMillis()
        : 0;
  const rawAvatar = typeof data.avatar === 'string' ? data.avatar : '';
  return {
    uid: String(data.uid || docId),
    name: String(data.name || 'Kullanıcı'),
    handle: String(data.handle || '@skynet'),
    avatar: isLegacyDefaultAvatar(rawAvatar) ? '' : rawAvatar,
    bio: typeof data.bio === 'string' ? data.bio : '',
    status: VALID_STATUSES.includes(data.status as UserStatusOption)
      ? (data.status as UserStatusOption)
      : 'Çevrimiçi',
    statusNote: typeof data.statusNote === 'string' ? data.statusNote : '',
    profileLink: typeof data.profileLink === 'string' ? data.profileLink : '',
    interests: Array.isArray(data.interests)
      ? data.interests.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 8)
      : [],
    isOnline: Boolean(data.isOnline),
    hideLastSeen: Boolean(data.hideLastSeen),
    lastSeenMs,
  };
}

export async function updateUserPresence(uid: string, isOnline: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal if user doc does not exist yet or during tab unload
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code !== 'not-found' && code !== 'permission-denied') {
      console.warn('Presence update warning:', error);
    }
    void path;
  }
}

export function subscribePublicUsersPresence(
  onData: (users: PublicUserRecord[]) => void
): () => void {
  const path = 'users';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(60));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => mapDocToPublicUser(d.id, d.data() as Record<string, unknown>)));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchPublicUsers(): Promise<PublicUserRecord[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), where('isPublic', '==', true), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToPublicUser(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

function parsePinnedMessage(raw: unknown): PinnedMessageSummary | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.authorName !== 'string') return null;
  return {
    id: obj.id,
    text: typeof obj.text === 'string' ? obj.text : '',
    authorName: obj.authorName,
  };
}

function parsePinnedMessagesList(raw: unknown, fallback: PinnedMessageSummary | null): PinnedMessageSummary[] {
  if (Array.isArray(raw)) {
    const parsed = raw
      .map((item) => parsePinnedMessage(item))
      .filter((item): item is PinnedMessageSummary => Boolean(item))
      .slice(0, 10);
    if (parsed.length > 0) return parsed;
  }
  return fallback ? [fallback] : [];
}

function mapDocToRoom(
  docId: string,
  data: Record<string, unknown>,
  pinnedRoomIds: string[],
  myUid = '',
  hasPendingWrites = false
): Room {
  const id = String(data.id || docId);
  const ownerId = typeof data.ownerId === 'string' ? data.ownerId : undefined;
  const memberIds = Array.isArray(data.memberIds)
    ? data.memberIds.filter((x): x is string => typeof x === 'string')
    : undefined;
  const moderatorIds = Array.isArray(data.moderatorIds)
    ? data.moderatorIds.filter((x): x is string => typeof x === 'string')
    : undefined;
  const bannedIds = Array.isArray(data.bannedIds)
    ? data.bannedIds.filter((x): x is string => typeof x === 'string')
    : undefined;
  const mutedMemberIds = Array.isArray(data.mutedMemberIds)
    ? data.mutedMemberIds.filter((x): x is string => typeof x === 'string')
    : undefined;
  const lastMessageAtMs =
    data.lastMessageAt instanceof Timestamp
      ? data.lastMessageAt.toMillis()
      : data.updatedAt instanceof Timestamp
        ? data.updatedAt.toMillis()
        : hasPendingWrites
          ? Date.now()
          : 0;
  const updatedAtMs =
    data.updatedAt instanceof Timestamp
      ? data.updatedAt.toMillis()
      : hasPendingWrites
        ? Date.now()
        : lastMessageAtMs;
  const joined = myUid
    ? ownerId === myUid || Boolean(memberIds && memberIds.includes(myUid))
    : true;
  return {
    id,
    tag: String(data.tag || `#${id}`),
    description: String(data.description || ''),
    activeCount: typeof data.activeCount === 'number' ? data.activeCount : Math.max(1, memberIds?.length ?? 1),
    icon: (data.icon as Room['icon']) || 'hash',
    category: data.category === 'interest' ? 'interest' : 'popular',
    privacy: data.privacy === 'private' ? 'private' : 'public',
    requireApproval: Boolean(data.requireApproval),
    lastActivity: String(data.lastActivity || 'Oda aktif'),
    lastSenderId: typeof data.lastSenderId === 'string' ? data.lastSenderId : undefined,
    lastMessageAtMs,
    updatedAtMs,
    ownerId,
    inviteCode: typeof data.inviteCode === 'string' ? data.inviteCode : undefined,
    memberIds,
    moderatorIds,
    bannedIds,
    mutedMemberIds,
    rules: typeof data.rules === 'string' ? data.rules : undefined,
    announcement: typeof data.announcement === 'string' ? data.announcement : undefined,
    slowModeSeconds:
      typeof data.slowModeSeconds === 'number' && Number.isFinite(data.slowModeSeconds)
        ? data.slowModeSeconds
        : 0,
    pinnedMessage: parsePinnedMessage(data.pinnedMessage),
    pinnedMessages: parsePinnedMessagesList(data.pinnedMessages, parsePinnedMessage(data.pinnedMessage)),
    pinned: pinnedRoomIds.includes(id),
    joined,
    unreadCount: 0,
  };
}

export function subscribePublicRooms(
  pinnedRoomIds: string[],
  onData: (rooms: Room[]) => void,
  myUid = ''
): () => void {
  const path = 'rooms';
  const q = query(collection(db, path), where('privacy', '==', 'public'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(
        snapshot.docs.map((d) =>
          mapDocToRoom(
            d.id,
            d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>,
            pinnedRoomIds,
            myUid,
            d.metadata.hasPendingWrites
          )
        )
      );
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMyPrivateRooms(
  myUid: string,
  pinnedRoomIds: string[],
  onData: (rooms: Room[]) => void
): () => void {
  const path = 'rooms';
  const ownerMap = new Map<string, Room>();
  const invitedMap = new Map<string, Room>();

  const emit = () => {
    const merged = new Map<string, Room>();
    ownerMap.forEach((v, k) => merged.set(k, v));
    invitedMap.forEach((v, k) => {
      const prev = merged.get(k);
      if (!prev || (v.updatedAtMs ?? 0) >= (prev.updatedAtMs ?? 0)) {
        merged.set(k, v);
      }
    });
    onData(Array.from(merged.values()));
  };

  const qOwned = query(collection(db, path), where('ownerId', '==', myUid), limit(40));
  const qMember = query(collection(db, path), where('memberIds', 'array-contains', myUid), limit(60));

  const unsubOwned = onSnapshot(
    qOwned,
    (snapshot) => {
      ownerMap.clear();
      snapshot.docs.forEach((d) => {
        const mapped = mapDocToRoom(
          d.id,
          d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>,
          pinnedRoomIds,
          myUid,
          d.metadata.hasPendingWrites
        );
        ownerMap.set(mapped.id, mapped);
      });
      emit();
    },
    (error) => {
      console.warn('My owned rooms listener warning:', error);
    }
  );

  const unsubMember = onSnapshot(
    qMember,
    (snapshot) => {
      invitedMap.clear();
      snapshot.docs.forEach((d) => {
        const mapped = mapDocToRoom(
          d.id,
          d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>,
          pinnedRoomIds,
          myUid,
          d.metadata.hasPendingWrites
        );
        invitedMap.set(mapped.id, mapped);
      });
      emit();
    },
    (error) => {
      console.warn('My member rooms listener warning:', error);
    }
  );

  return () => {
    unsubOwned();
    unsubMember();
  };
}

export async function fetchPublicRooms(pinnedRoomIds: string[] = []): Promise<Room[]> {
  const path = 'rooms';
  try {
    const q = query(collection(db, path), where('privacy', '==', 'public'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapDocToRoom(d.id, d.data() as Record<string, unknown>, pinnedRoomIds)
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function pinRoomMessageDoc(
  roomId: string,
  pinned: PinnedMessageSummary | null,
  pinnedList?: PinnedMessageSummary[]
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const path = `rooms/${safeRoomId}`;
  const sanitizePin = (p: PinnedMessageSummary) => ({
    id: sanitizeId(p.id),
    text: clampString(p.text, 200),
    authorName: clampString(p.authorName, 40) || 'Üye',
  });
  try {
    const payload: Record<string, unknown> = {
      pinnedMessage: pinned ? sanitizePin(pinned) : null,
      updatedAt: serverTimestamp(),
    };
    if (Array.isArray(pinnedList)) {
      payload.pinnedMessages = pinnedList.slice(0, 10).map(sanitizePin);
    }
    await updateDoc(doc(db, 'rooms', safeRoomId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createRoomDoc(user: User, profile: ProfileState, room: Room): Promise<{ roomId: string; inviteCode: string }> {
  const roomId = sanitizeId(room.id);
  const roomPath = `rooms/${roomId}`;
  const memberPath = `rooms/${roomId}/members/${user.uid}`;
  const inviteCode = (room.inviteCode || generateInviteCode()).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const tag = clampString(room.tag, 40) || `#${roomId}`;
  try {
    await setDoc(doc(db, 'rooms', roomId), {
      id: roomId,
      tag,
      description: clampString(room.description, 160),
      activeCount: Math.max(1, Math.min(100000, Math.round(room.activeCount || 1))),
      icon: room.icon,
      category: room.category,
      privacy: room.privacy,
      ownerId: user.uid,
      inviteCode,
      memberIds: [user.uid],
      lastActivity: clampString(room.lastActivity || 'Yeni oda kuruldu', 200),
      lastSenderId: user.uid,
      lastMessageAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'rooms', roomId, 'members', user.uid), {
      uid: user.uid,
      name: clampString(profile.name, 40) || 'Kullanıcı',
      handle: sanitizeHandle(profile.handle, profile.name),
      avatar: sanitizeSafeUrl(profile.avatar, ''),
      joinedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'roomInvites', inviteCode), {
      code: inviteCode,
      roomId,
      roomTag: tag,
      privacy: room.privacy,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    });
    return { roomId, inviteCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${roomPath} | ${memberPath}`);
  }
}

export async function fetchRoomById(roomId: string, myUid: string): Promise<Room | null> {
  const safeRoomId = sanitizeId(roomId);
  try {
    const snap = await getDoc(doc(db, 'rooms', safeRoomId));
    if (!snap.exists()) return null;
    return mapDocToRoom(snap.id, snap.data() as Record<string, unknown>, [], myUid);
  } catch (error) {
    console.warn('Fetch room warning:', error);
    return null;
  }
}

export async function updateRoomMetaDoc(
  roomId: string,
  patch: Partial<Pick<Room, 'tag' | 'description' | 'privacy' | 'icon'>>,
  existingRoom?: Pick<Room, 'tag' | 'privacy' | 'inviteCode' | 'ownerId'>
): Promise<string | undefined> {
  const safeRoomId = sanitizeId(roomId);
  const path = `rooms/${safeRoomId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.tag !== undefined) payload.tag = clampString(patch.tag, 40);
  if (patch.description !== undefined) payload.description = clampString(patch.description, 160);
  if (patch.privacy !== undefined) payload.privacy = patch.privacy;
  if (patch.icon !== undefined) payload.icon = patch.icon;
  let resolvedCode = existingRoom?.inviteCode?.trim().toUpperCase();
  if (patch.privacy === 'private' && !resolvedCode) {
    resolvedCode = generateInviteCode().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    payload.inviteCode = resolvedCode;
  }
  try {
    await updateDoc(doc(db, 'rooms', safeRoomId), payload);
    if (resolvedCode && existingRoom?.ownerId && (patch.privacy !== undefined || patch.tag !== undefined)) {
      const inviteRef = doc(db, 'roomInvites', resolvedCode);
      const nextTag = clampString(patch.tag ?? existingRoom.tag, 40) || `#${safeRoomId}`;
      const nextPrivacy = patch.privacy ?? existingRoom.privacy;
      const inviteSnap = await getDoc(inviteRef).catch(() => null);
      if (inviteSnap && inviteSnap.exists()) {
        await updateDoc(inviteRef, {
          roomTag: nextTag,
          privacy: nextPrivacy,
        }).catch((err) => console.warn('Room invite sync warning:', err));
      } else {
        await setDoc(inviteRef, {
          code: resolvedCode,
          roomId: safeRoomId,
          roomTag: nextTag,
          privacy: nextPrivacy,
          ownerId: existingRoom.ownerId,
          createdAt: serverTimestamp(),
        }).catch((err) => console.warn('Room invite create warning:', err));
      }
    }
    return resolvedCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeRoomDoc(
  roomId: string,
  myUid: string,
  onData: (room: Room) => void,
  onEvicted: (reason: 'deleted' | 'revoked') => void
): () => void {
  const safeRoomId = sanitizeId(roomId);
  return onSnapshot(
    doc(db, 'rooms', safeRoomId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onEvicted('deleted');
        return;
      }
      onData(
        mapDocToRoom(
          snapshot.id,
          snapshot.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>,
          [],
          myUid,
          snapshot.metadata.hasPendingWrites
        )
      );
    },
    (error) => {
      const code =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code: unknown }).code)
          : '';
      if (code === 'not-found') {
        onEvicted('deleted');
      } else if (code === 'permission-denied') {
        onEvicted('revoked');
      } else {
        console.warn('Room doc listener warning:', error);
      }
    }
  );
}

export async function deleteRoomDoc(roomId: string, inviteCode?: string): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const path = `rooms/${safeRoomId}`;
  try {
    // Best-effort cleanup of messages and members before closing the room doc so everyone is evicted cleanly
    const [membersSnap, messagesSnap] = await Promise.all([
      getDocs(query(collection(db, 'rooms', safeRoomId, 'members'), limit(100))).catch(() => null),
      getDocs(query(collection(db, 'rooms', safeRoomId, 'messages'), limit(100))).catch(() => null),
    ]);
    const deletes: Promise<unknown>[] = [];
    messagesSnap?.docs.forEach((d) => {
      deletes.push(deleteDoc(d.ref).catch(() => {}));
    });
    membersSnap?.docs.forEach((d) => {
      deletes.push(deleteDoc(d.ref).catch(() => {}));
    });
    if (deletes.length > 0) {
      await Promise.all(deletes);
    }
    if (inviteCode) {
      await deleteDoc(doc(db, 'roomInvites', sanitizeId(inviteCode.toUpperCase()))).catch(() => {});
    }
    await deleteDoc(doc(db, 'rooms', safeRoomId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function inviteUserToRoomDoc(params: {
  room: Room;
  inviter: User;
  inviterProfile: ProfileState;
  invitee: { uid: string; name: string; handle: string; avatar?: string };
}): Promise<void> {
  const safeRoomId = sanitizeId(params.room.id);
  const notifPath = `users/${params.invitee.uid}/notifications`;
  try {
    // Private rooms strictly require entering the invite code; never auto-add the invitee to members/memberIds.
    const isPrivate = params.room.privacy === 'private';
    const inviteTitle = isPrivate
      ? `${params.inviterProfile.name} seni ${params.room.tag} özel odasına davet etti. Katılmak için oda kodunu gir.`
      : `${params.inviterProfile.name} seni ${params.room.tag} odasına davet etti`;
    await createNotificationDoc(params.invitee.uid, {
      id: `inv-${safeRoomId}-${Date.now()}`,
      fromUid: params.inviter.uid,
      title: inviteTitle,
      type: 'invite',
      avatar: sanitizeSafeUrl(params.inviterProfile.avatar, ''),
      targetRoute: isPrivate ? 'rooms' : 'room-thread',
      targetId: safeRoomId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, notifPath);
  }
}

export async function joinRoomDoc(
  user: User,
  profile: ProfileState,
  room: Room,
  enteredInviteCode?: string
): Promise<void> {
  const roomId = sanitizeId(room.id);
  const memberPath = `rooms/${roomId}/members/${user.uid}`;
  try {
    const memberPayload: Record<string, unknown> = {
      uid: user.uid,
      name: clampString(profile.name, 40) || 'Kullanıcı',
      handle: sanitizeHandle(profile.handle, profile.name),
      avatar: sanitizeSafeUrl(profile.avatar, ''),
      joinedAt: serverTimestamp(),
    };
    const cleanedCode = (enteredInviteCode || room.inviteCode || '').trim().toUpperCase();
    if (room.privacy === 'private' && cleanedCode) {
      memberPayload.inviteCode = clampString(cleanedCode, 16);
    }
    await setDoc(doc(db, 'rooms', roomId, 'members', user.uid), memberPayload);
    const alreadyMember = Boolean(room.memberIds?.includes(user.uid));
    const roomUpdate: Record<string, unknown> = {
      memberIds: arrayUnion(user.uid),
      lastActivity: clampString(`${profile.handle.replace('@', '')} odaya katıldı.`, 200),
      updatedAt: serverTimestamp(),
    };
    if (!alreadyMember) {
      roomUpdate.activeCount = increment(1);
    }
    await updateDoc(doc(db, 'rooms', roomId), roomUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, memberPath);
  }
}

export async function joinRoomByInviteCode(
  user: User,
  profile: ProfileState,
  rawCode: string
): Promise<{ roomId: string; roomTag: string; room: Room | null; pendingApproval?: boolean }> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 4 || code.length > 16) {
    throw new Error('Geçerli bir davet kodu gir.');
  }
  const mapJoinError = (err: unknown): Error => {
    const errCode =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (errCode === 'permission-denied') {
      return new Error('Bu odaya katılma iznin yok. Davet kodunu kontrol edip e-posta doğrulamanı tamamla.');
    }
    if (errCode === 'not-found') {
      return new Error('Bu davet koduyla eşleşen bir oda bulunamadı.');
    }
    return err instanceof Error ? err : new Error('Davet koduyla odaya katılınamadı.');
  };

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'roomInvites', code));
  } catch (err) {
    throw mapJoinError(err);
  }
  if (!inviteSnap.exists()) {
    throw new Error('Bu davet koduyla eşleşen bir oda bulunamadı.');
  }
  const inviteData = inviteSnap.data() as Record<string, unknown>;
  const roomId = sanitizeId(String(inviteData.roomId || ''));
  const roomTag = String(inviteData.roomTag || `#${roomId}`);
  const inviteOwnerId = typeof inviteData.ownerId === 'string' ? inviteData.ownerId : '';

  // Always send inviteCode so private room rules pass even if privacy was toggled after invite creation.
  const memberPayload: Record<string, unknown> = {
    uid: user.uid,
    name: clampString(profile.name, 40) || 'Kullanıcı',
    handle: sanitizeHandle(profile.handle, profile.name),
    avatar: sanitizeSafeUrl(profile.avatar, ''),
    inviteCode: code,
    joinedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'rooms', roomId, 'members', user.uid), memberPayload);
  } catch (err) {
    const errCode =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (errCode === 'permission-denied') {
      // Private room may require owner/moderator approval — submit a join request cleanly.
      try {
        await submitRoomJoinRequestDoc(user, profile, roomId, code);
        if (inviteOwnerId && inviteOwnerId !== user.uid) {
          await createNotificationDoc(inviteOwnerId, {
            id: `join-req-${roomId}-${user.uid}-${Date.now()}`,
            fromUid: user.uid,
            title: `${profile.name || profile.handle} · ${roomTag} katılım isteği gönderdi`,
            type: 'invite',
            avatar: sanitizeSafeUrl(profile.avatar, ''),
            targetRoute: 'room-thread',
            targetId: roomId,
          }).catch(() => {});
        }
        return { roomId, roomTag, room: null, pendingApproval: true };
      } catch (reqErr) {
        throw mapJoinError(reqErr);
      }
    }
    throw mapJoinError(err);
  }

  let joinedRoom: Room | null = null;
  try {
    const roomSnap = await getDoc(doc(db, 'rooms', roomId));
    if (roomSnap.exists()) {
      const rData = roomSnap.data() as Record<string, unknown>;
      const memberIds = Array.isArray(rData.memberIds) ? (rData.memberIds as string[]) : [];
      const currentCount =
        typeof rData.activeCount === 'number' ? rData.activeCount : Math.max(1, memberIds.length);
      const alreadyMember = memberIds.includes(user.uid);
      const nextCount = alreadyMember ? Math.max(1, currentCount) : Math.max(1, currentCount + 1);
      const nextActivity = clampString(`${profile.handle.replace('@', '')} odaya katıldı.`, 200);
      await updateDoc(doc(db, 'rooms', roomId), {
        memberIds: arrayUnion(user.uid),
        activeCount: nextCount,
        lastActivity: nextActivity,
        updatedAt: serverTimestamp(),
      });
      joinedRoom = {
        ...mapDocToRoom(roomId, rData, [], user.uid),
        joined: true,
        activeCount: nextCount,
        lastActivity: nextActivity,
        memberIds: alreadyMember ? memberIds : [...memberIds, user.uid],
      };
    }
  } catch (err) {
    // Member doc is already created, so log non-fatal metadata update warning instead of blocking entry
    console.warn('Room metadata update warning after invite join:', err);
  }
  return { roomId, roomTag, room: joinedRoom };
}

export async function leaveRoomDoc(user: User, room: Room): Promise<void> {
  const roomId = sanitizeId(room.id);
  const memberPath = `rooms/${roomId}/members/${user.uid}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'members', user.uid));
    const memberInList = Boolean(room.memberIds?.includes(user.uid));
    const leaveUpdate: Record<string, unknown> = {
      memberIds: arrayRemove(user.uid),
      updatedAt: serverTimestamp(),
    };
    if (memberInList && room.activeCount > 0) {
      leaveUpdate.activeCount = increment(-1);
    }
    await updateDoc(doc(db, 'rooms', roomId), leaveUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export async function removeMemberFromRoomDoc(room: Room, memberUid: string): Promise<void> {
  const roomId = sanitizeId(room.id);
  const safeMemberUid = sanitizeId(memberUid);
  const memberPath = `rooms/${roomId}/members/${safeMemberUid}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'members', safeMemberUid));
    const removeUpdate: Record<string, unknown> = {
      memberIds: arrayRemove(safeMemberUid),
      updatedAt: serverTimestamp(),
    };
    if (room.activeCount > 1) {
      removeUpdate.activeCount = increment(-1);
    }
    await updateDoc(doc(db, 'rooms', roomId), removeUpdate);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export async function regenerateRoomInviteCodeDoc(user: User, room: Room): Promise<string> {
  const roomId = sanitizeId(room.id);
  const oldCode = room.inviteCode?.trim().toUpperCase();
  let newCode = generateInviteCode().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (oldCode && newCode === oldCode) {
    newCode = generateInviteCode(Date.now() % 1000 / 1000 + 0.13).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  }
  const path = `rooms/${roomId}`;
  try {
    await setDoc(doc(db, 'roomInvites', newCode), {
      code: newCode,
      roomId,
      roomTag: clampString(room.tag, 40) || `#${roomId}`,
      privacy: room.privacy,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'rooms', roomId), {
      inviteCode: newCode,
      updatedAt: serverTimestamp(),
    });
    if (oldCode && oldCode !== newCode) {
      await deleteDoc(doc(db, 'roomInvites', sanitizeId(oldCode))).catch(() => {});
    }
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoomDetailsDoc(
  user: User,
  room: Room,
  patch: {
    tag?: string;
    description?: string;
    icon?: Room['icon'];
    privacy?: 'public' | 'private';
    requireApproval?: boolean;
    rules?: string;
    announcement?: string;
    slowModeSeconds?: number;
  },
  isOwner: boolean
): Promise<{ inviteCode?: string }> {
  const roomId = sanitizeId(room.id);
  const path = `rooms/${roomId}`;
  const updateData: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  let nextInviteCode: string | undefined;

  if (typeof patch.tag === 'string') {
    const rawTag = patch.tag.trim();
    const formatted = rawTag.startsWith('#') ? rawTag : `#${rawTag}`;
    if (formatted.length >= 2) {
      const nextTag = clampString(formatted, 40);
      if (nextTag !== room.tag) updateData.tag = nextTag;
    }
  }
  if (typeof patch.description === 'string') {
    const nextDesc = clampString(patch.description, 160);
    if (nextDesc !== room.description) updateData.description = nextDesc;
  }
  if (typeof patch.rules === 'string') {
    const nextRules = clampString(patch.rules, 500);
    if (nextRules !== (room.rules ?? '')) updateData.rules = nextRules;
  }
  if (typeof patch.announcement === 'string') {
    const nextAnnouncement = clampString(patch.announcement, 300);
    if (nextAnnouncement !== (room.announcement ?? '')) updateData.announcement = nextAnnouncement;
  }
  if (typeof patch.slowModeSeconds === 'number' && Number.isFinite(patch.slowModeSeconds)) {
    const nextSlow = Math.max(0, Math.min(300, Math.round(patch.slowModeSeconds)));
    if (nextSlow !== (room.slowModeSeconds ?? 0)) updateData.slowModeSeconds = nextSlow;
  }
  if (patch.icon && patch.icon !== room.icon) {
    updateData.icon = patch.icon;
  }
  if (isOwner && typeof patch.requireApproval === 'boolean' && patch.requireApproval !== Boolean(room.requireApproval)) {
    updateData.requireApproval = patch.requireApproval;
  }
  let inviteCodeToSync: string | undefined;
  let nextPrivacy: 'public' | 'private' = room.privacy;
  if (isOwner && patch.privacy && patch.privacy !== room.privacy) {
    updateData.privacy = patch.privacy;
    nextPrivacy = patch.privacy;
    if (patch.privacy === 'private') {
      const code = (room.inviteCode?.trim() || generateInviteCode())
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      updateData.inviteCode = code;
      nextInviteCode = code;
      inviteCodeToSync = code;
    } else if (room.inviteCode) {
      inviteCodeToSync = sanitizeId(room.inviteCode.toUpperCase());
    }
  } else if (isOwner && updateData.tag !== undefined && room.inviteCode) {
    inviteCodeToSync = sanitizeId(room.inviteCode.toUpperCase());
  }

  // Skip no-op writes when nothing actually changed
  if (Object.keys(updateData).length === 1 && !inviteCodeToSync) {
    return { inviteCode: nextInviteCode };
  }

  try {
    // Update the room document first so invite sync can never block real-time room updates
    await updateDoc(doc(db, 'rooms', roomId), updateData);
    if (inviteCodeToSync) {
      const safeCode = sanitizeId(inviteCodeToSync.toUpperCase());
      const inviteRef = doc(db, 'roomInvites', safeCode);
      const nextTag = clampString((updateData.tag as string) || room.tag, 40) || `#${roomId}`;
      const inviteSnap = await getDoc(inviteRef).catch(() => null);
      if (inviteSnap && inviteSnap.exists()) {
        // Preserve createdAt to satisfy firestore.rules roomInvites update constraint
        await updateDoc(inviteRef, {
          roomTag: nextTag,
          privacy: nextPrivacy,
        }).catch((err) => console.warn('Room invite sync warning:', err));
      } else {
        await setDoc(inviteRef, {
          code: safeCode,
          roomId,
          roomTag: nextTag,
          privacy: nextPrivacy,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
        }).catch((err) => console.warn('Room invite create warning:', err));
      }
    }
    return { inviteCode: nextInviteCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function banMemberFromRoomDoc(room: Room, memberUid: string): Promise<string[]> {
  const roomId = sanitizeId(room.id);
  const safeUid = sanitizeId(memberUid);
  const currentBanned = Array.isArray(room.bannedIds) ? room.bannedIds : [];
  const nextBanned = Array.from(new Set([...currentBanned, safeUid])).slice(0, 50);
  try {
    await deleteDoc(doc(db, 'rooms', roomId, 'members', safeUid)).catch(() => {});
    const banUpdate: Record<string, unknown> = {
      bannedIds: nextBanned,
      memberIds: arrayRemove(safeUid),
      updatedAt: serverTimestamp(),
    };
    if (room.memberIds?.includes(safeUid) && room.activeCount > 1) {
      banUpdate.activeCount = increment(-1);
    }
    await updateDoc(doc(db, 'rooms', roomId), banUpdate);
    return nextBanned;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function unbanMemberFromRoomDoc(room: Room, memberUid: string): Promise<string[]> {
  const roomId = sanitizeId(room.id);
  const safeUid = sanitizeId(memberUid);
  const currentBanned = Array.isArray(room.bannedIds) ? room.bannedIds : [];
  const nextBanned = currentBanned.filter((id) => id !== safeUid);
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      bannedIds: nextBanned,
      updatedAt: serverTimestamp(),
    });
    return nextBanned;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function toggleMuteRoomMemberDoc(room: Room, memberUid: string): Promise<string[]> {
  const roomId = sanitizeId(room.id);
  const safeUid = sanitizeId(memberUid);
  const current = Array.isArray(room.mutedMemberIds) ? room.mutedMemberIds : [];
  const next = current.includes(safeUid)
    ? current.filter((id) => id !== safeUid)
    : Array.from(new Set([...current, safeUid])).slice(0, 50);
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      mutedMemberIds: next,
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function toggleRoomModeratorDoc(
  room: Room,
  memberUid: string
): Promise<string[]> {
  const roomId = sanitizeId(room.id);
  const safeUid = sanitizeId(memberUid);
  const current = Array.isArray(room.moderatorIds) ? room.moderatorIds : [];
  const exists = current.includes(safeUid);
  const next = exists
    ? current.filter((id) => id !== safeUid)
    : Array.from(new Set([...current, safeUid])).slice(0, 20);
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      moderatorIds: next,
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function transferRoomOwnershipDoc(
  room: Room,
  newOwnerUid: string
): Promise<void> {
  const roomId = sanitizeId(room.id);
  const safeNewOwner = sanitizeId(newOwnerUid);
  const prevOwner = room.ownerId;
  const currentMods = Array.isArray(room.moderatorIds) ? room.moderatorIds : [];
  const nextMods = Array.from(
    new Set([...currentMods.filter((id) => id !== safeNewOwner), ...(prevOwner ? [prevOwner] : [])])
  ).slice(0, 20);
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      ownerId: safeNewOwner,
      moderatorIds: nextMods,
      updatedAt: serverTimestamp(),
    });
    if (room.inviteCode) {
      const safeCode = sanitizeId(room.inviteCode.toUpperCase());
      const inviteRef = doc(db, 'roomInvites', safeCode);
      const inviteSnap = await getDoc(inviteRef).catch(() => null);
      if (inviteSnap && inviteSnap.exists()) {
        await updateDoc(inviteRef, {
          roomTag: clampString(room.tag, 40) || `#${roomId}`,
          privacy: room.privacy,
        }).catch(() => {});
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function inviteUsersToRoomDoc(
  senderUid: string,
  senderName: string,
  senderAvatar: string | undefined,
  room: Room,
  targetUids: string[]
): Promise<void> {
  const uniqueTargets = Array.from(new Set(targetUids)).filter(
    (uid) => uid && uid !== senderUid
  );
  const safeCode = room.inviteCode ? ` (Kod: ${room.inviteCode})` : '';
  await Promise.all(
    uniqueTargets.slice(0, 25).map((targetUid) =>
      createNotificationDoc(targetUid, {
        id: `inv-${room.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: clampString(
          `${senderName} seni ${room.tag} odasına davet etti${room.privacy === 'private' ? safeCode : ''}`,
          155
        ),
        type: 'invite',
        avatar: senderAvatar,
        fromUid: senderUid,
        targetRoute: room.privacy === 'private' ? 'join-room' : 'room-thread',
        targetId: room.id,
      })
    )
  );
}

function parseReactionUsers(raw: unknown): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (Array.isArray(v)) {
      const cleaned = v.filter((x): x is string => typeof x === 'string' && x.length > 0);
      if (cleaned.length > 0) out[k] = cleaned;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function parsePollVotes(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function mapDocToChatMessage(id: string, data: Record<string, unknown>, myUid: string): ChatMessage {
  const senderId = String(data.senderId || '');
  const isSystem = data.type === 'system';
  const reactionUsers = parseReactionUsers(data.reactionUsers);
  const pollVotes = parsePollVotes(data.pollVotes);
  const createdAtMs = data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0;
  return {
    id,
    sender: isSystem ? 'system' : senderId === myUid ? 'me' : 'other',
    authorName: typeof data.authorName === 'string' ? data.authorName : undefined,
    authorColor: typeof data.authorColor === 'string' ? data.authorColor : undefined,
    authorAvatar: typeof data.authorAvatar === 'string' ? data.authorAvatar : undefined,
    authorSlug: senderId || undefined,
    type: (data.type as ChatMessage['type']) || 'text',
    text: typeof data.text === 'string' ? data.text : undefined,
    mediaUrl: typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined,
    mediaUrls: Array.isArray(data.mediaUrls)
      ? data.mediaUrls.filter((u): u is string => typeof u === 'string' && u.length > 0).slice(0, 4)
      : undefined,
    mediaLabel: typeof data.mediaLabel === 'string' ? data.mediaLabel : undefined,
    docName: typeof data.docName === 'string' ? data.docName : undefined,
    docSize: typeof data.docSize === 'string' ? data.docSize : undefined,
    docData: typeof data.docData === 'string' ? data.docData : undefined,
    locationTitle: typeof data.locationTitle === 'string' ? data.locationTitle : undefined,
    locationSubtitle: typeof data.locationSubtitle === 'string' ? data.locationSubtitle : undefined,
    voiceDuration: typeof data.voiceDuration === 'string' ? data.voiceDuration : undefined,
    audioData: typeof data.audioData === 'string' ? data.audioData : undefined,
    pollQuestion: typeof data.pollQuestion === 'string' ? data.pollQuestion : undefined,
    pollOptions: Array.isArray(data.pollOptions)
      ? (data.pollOptions as ChatMessage['pollOptions'])
      : undefined,
    pollVotes,
    pollSelectedIndex: pollVotes && typeof pollVotes[myUid] === 'number' ? pollVotes[myUid] : undefined,
    quote:
      typeof data.quoteAuthor === 'string' && typeof data.quoteText === 'string'
        ? {
            messageId: typeof data.quoteMessageId === 'string' && data.quoteMessageId ? data.quoteMessageId : undefined,
            author: data.quoteAuthor,
            text: data.quoteText,
          }
        : undefined,
    edited: Boolean(data.edited),
    forwarded: Boolean(data.forwarded),
    forwardedFrom: typeof data.forwardedFrom === 'string' ? data.forwardedFrom : undefined,
    expiresAtMs: typeof data.expiresAtMs === 'number' && Number.isFinite(data.expiresAtMs) ? data.expiresAtMs : undefined,
    reactions:
      data.reactions && typeof data.reactions === 'object'
        ? (data.reactions as Record<string, number>)
        : undefined,
    reactionUsers,
    myReactions: getMyReactionsFromMap(reactionUsers, myUid),
    liked: Boolean(reactionUsers?.['❤️']?.includes(myUid)),
    createdAtMs,
    time: formatFirestoreTime(data.createdAt),
  };
}

export function subscribeRoomMessages(
  roomId: string,
  myUid: string,
  onData: (messages: ChatMessage[]) => void,
  messageLimit = 80
): () => void {
  const safeRoomId = sanitizeId(roomId);
  const path = `rooms/${safeRoomId}/messages`;
  const q = query(
    collection(db, 'rooms', safeRoomId, 'messages'),
    orderBy('createdAt', 'asc'),
    limitToLast(messageLimit)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const nowMs = Date.now();
      const msgs = snapshot.docs
        .filter((d) => {
          const data = d.data();
          const deletedFor = data.deletedFor;
          if (Array.isArray(deletedFor) && deletedFor.includes(myUid)) return false;
          if (isMessageExpired(typeof data.expiresAtMs === 'number' ? data.expiresAtMs : undefined, nowMs)) {
            return false;
          }
          return true;
        })
        .map((d) =>
          mapDocToChatMessage(d.id, d.data() as Record<string, unknown>, myUid)
        );
      onData(msgs);
    },
    (error) => {
      console.warn(`Room messages listener warning (${path}):`, error);
    }
  );
}

export async function sendRoomMessageDoc(
  user: User,
  profile: ProfileState,
  roomId: string,
  msg: ChatMessage
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const msgId = sanitizeId(msg.id);
  const path = `rooms/${safeRoomId}/messages/${msgId}`;
  const payload: Record<string, unknown> = {
    senderId: user.uid,
    authorName: clampString(profile.name, 40),
    authorColor: 'text-highlight-yellow',
    authorAvatar: sanitizeSafeUrl(profile.avatar, ''),
    type: msg.type === 'layered-image' ? 'image' : msg.type,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (msg.text) payload.text = clampString(msg.text, 1000);
  const safeMediaUrl = sanitizeMessageImageUrl(msg.mediaUrl);
  if (safeMediaUrl) payload.mediaUrl = safeMediaUrl;
  if (Array.isArray(msg.mediaUrls) && msg.mediaUrls.length > 0) {
    const safeUrls = msg.mediaUrls
      .map((u) => sanitizeMessageImageUrl(u))
      .filter((u): u is string => Boolean(u))
      .slice(0, 4);
    if (safeUrls.length > 0) payload.mediaUrls = safeUrls;
  }
  if (msg.mediaLabel) payload.mediaLabel = clampString(msg.mediaLabel, 120);
  if (msg.docName) payload.docName = clampString(msg.docName, 120);
  if (msg.docSize) payload.docSize = clampString(msg.docSize, 32);
  if (msg.docData && msg.docData.length <= 500000) payload.docData = msg.docData;
  if (msg.locationTitle) payload.locationTitle = clampString(msg.locationTitle, 100);
  if (msg.locationSubtitle) payload.locationSubtitle = clampString(msg.locationSubtitle, 160);
  if (msg.voiceDuration) payload.voiceDuration = clampString(msg.voiceDuration, 16);
  if (msg.audioData && msg.audioData.length <= 500000) payload.audioData = msg.audioData;
  if (msg.quote) {
    if (msg.quote.messageId) payload.quoteMessageId = clampString(msg.quote.messageId, 128);
    payload.quoteAuthor = clampString(msg.quote.author, 60);
    payload.quoteText = clampString(msg.quote.text, 200);
  }
  if (msg.forwarded) payload.forwarded = true;
  if (msg.forwardedFrom) payload.forwardedFrom = clampString(msg.forwardedFrom, 60);
  if (typeof msg.expiresAtMs === 'number' && msg.expiresAtMs > 0) {
    payload.expiresAtMs = Math.round(msg.expiresAtMs);
  }
  if (msg.pollQuestion) payload.pollQuestion = clampString(msg.pollQuestion, 160);
  if (msg.pollOptions) payload.pollOptions = msg.pollOptions.slice(0, 6);

  try {
    await setDoc(doc(db, 'rooms', safeRoomId, 'messages', msgId), payload);
    const preview =
      msg.pollQuestion ||
      msg.text ||
      msg.docName ||
      msg.locationTitle ||
      (msg.type === 'voice' ? 'Sesli mesaj' : 'Fotoğraf');
    await updateDoc(doc(db, 'rooms', safeRoomId), {
      lastActivity: clampString(preview, 200),
      lastSenderId: user.uid,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function editRoomMessageDoc(
  roomId: string,
  msgId: string,
  newText: string
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const safeMsgId = sanitizeId(msgId);
  const path = `rooms/${safeRoomId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'rooms', safeRoomId, 'messages', safeMsgId), {
      text: clampString(newText, 1000),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRoomMessageDoc(roomId: string, msgId: string): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const safeMsgId = sanitizeId(msgId);
  const path = `rooms/${safeRoomId}/messages/${safeMsgId}`;
  try {
    await deleteDoc(doc(db, 'rooms', safeRoomId, 'messages', safeMsgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function hideRoomMessageForMeDoc(
  roomId: string,
  msgId: string,
  myUid: string
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const safeMsgId = sanitizeId(msgId);
  const path = `rooms/${safeRoomId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'rooms', safeRoomId, 'messages', safeMsgId), {
      deletedFor: arrayUnion(myUid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reactRoomMessageDoc(
  roomId: string,
  msgId: string,
  reactions: Record<string, number>,
  reactionUsers: Record<string, string[]>
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const safeMsgId = sanitizeId(msgId);
  const path = `rooms/${safeRoomId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'rooms', safeRoomId, 'messages', safeMsgId), {
      reactions,
      reactionUsers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function voteRoomPollDoc(
  roomId: string,
  msgId: string,
  pollOptions: { label: string; votes: number }[],
  pollVotes: Record<string, number>
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const safeMsgId = sanitizeId(msgId);
  const path = `rooms/${safeRoomId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'rooms', safeRoomId, 'messages', safeMsgId), {
      pollOptions: pollOptions.slice(0, 6),
      pollVotes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function mapStoryDocs(
  docs: { id: string; data: () => Record<string, unknown> }[],
  myUid: string
): StoryUser[] {
  const now = Date.now();
  const grouped = new Map<string, StoryUser & { _latestMs: number }>();
  docs.forEach((d) => {
    const data = d.data();
    const authorId = String(data.authorId || '');
    const media = sanitizeMessageImageUrl(
      typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined
    );
    if (!authorId || !media) return;
    const createdAtMs =
      data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : now;
    const rawDuration = data.durationHours;
    const durationHours: StoryItem['durationHours'] =
      rawDuration === 6 || rawDuration === 12 || rawDuration === 24 ? rawDuration : 24;
    const expiresAtMs =
      typeof data.expiresAtMs === 'number' && Number.isFinite(data.expiresAtMs) && data.expiresAtMs > 0
        ? data.expiresAtMs
        : undefined;
    if (!isStoryActive(createdAtMs, now, expiresAtMs)) return;
    const reactionUsers = parseReactionUsers(data.reactionUsers);
    const reactions =
      data.reactions && typeof data.reactions === 'object'
        ? (data.reactions as Record<string, number>)
        : undefined;
    const viewerIds = Array.isArray(data.viewerIds)
      ? data.viewerIds.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : undefined;
    const audience: StoryItem['audience'] =
      data.audience === 'close_friends' ? 'close_friends' : 'all';
    const allowedViewerIds = Array.isArray(data.allowedViewerIds)
      ? data.allowedViewerIds.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : undefined;
    const item: StoryItem = {
      id: d.id,
      media,
      time: formatFirestoreTime(data.createdAt),
      music: typeof data.music === 'string' ? data.music : '',
      location: typeof data.location === 'string' ? data.location : '',
      caption: typeof data.caption === 'string' ? data.caption : '',
      createdAtMs,
      durationHours,
      expiresAtMs,
      reactions,
      reactionUsers,
      viewerIds,
      audience,
      allowedViewerIds,
      isHighlight: Boolean(data.isHighlight),
      highlightTitle: typeof data.highlightTitle === 'string' ? data.highlightTitle : undefined,
      archived: Boolean(data.archived),
    };
    const existing = grouped.get(authorId);
    if (existing) {
      existing.items.push(item);
      existing._latestMs = Math.max(existing._latestMs, createdAtMs);
    } else {
      grouped.set(authorId, {
        id: `story-${authorId}`,
        slug: authorId,
        name: String(data.authorName || 'Kullanıcı'),
        avatar: sanitizeSafeUrl(typeof data.authorAvatar === 'string' ? data.authorAvatar : undefined),
        isSelf: authorId === myUid,
        items: [item],
        _latestMs: createdAtMs,
      });
    }
  });
  return Array.from(grouped.values())
    .sort((a, b) => Number(Boolean(b.isSelf)) - Number(Boolean(a.isSelf)) || b._latestMs - a._latestMs)
    .map(({ _latestMs, ...user }) => {
      void _latestMs;
      return {
        ...user,
        items: user.items.sort((x, y) => (x.createdAtMs ?? 0) - (y.createdAtMs ?? 0)),
      };
    });
}

export function subscribePublicStories(
  myUid: string,
  onData: (stories: StoryUser[]) => void
): () => void {
  const path = 'stories';
  let publicDocs: QueryDocumentSnapshot<DocumentData>[] = [];
  let closeFriendDocs: QueryDocumentSnapshot<DocumentData>[] = [];
  let myDocs: QueryDocumentSnapshot<DocumentData>[] = [];

  const emitMerged = () => {
    const map = new Map<string, { id: string; data: () => Record<string, unknown> }>();
    const addDocs = (list: QueryDocumentSnapshot<DocumentData>[]) => {
      for (const d of list) {
        const estimated = d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>;
        map.set(d.id, { id: d.id, data: () => estimated });
      }
    };
    addDocs(publicDocs);
    addDocs(closeFriendDocs);
    addDocs(myDocs);
    const mergedDocs = Array.from(map.values()).filter((d) => !d.data()?.archived);
    onData(mapStoryDocs(mergedDocs, myUid));
  };

  const qPublic = query(collection(db, path), where('isPublic', '==', true), limit(200));
  const unsubPublic = onSnapshot(
    qPublic,
    (snapshot) => {
      publicDocs = snapshot.docs;
      emitMerged();
    },
    (error) => {
      console.warn('Stories listener warning:', error);
    }
  );

  let unsubClose = () => {};
  let unsubMine = () => {};
  if (myUid) {
    const qClose = query(
      collection(db, path),
      where('allowedViewerIds', 'array-contains', myUid),
      limit(100)
    );
    unsubClose = onSnapshot(
      qClose,
      (snapshot) => {
        closeFriendDocs = snapshot.docs;
        emitMerged();
      },
      (error) => {
        console.warn('Close friends stories listener warning:', error);
      }
    );

    const qMine = query(
      collection(db, path),
      where('authorId', '==', myUid),
      limit(50)
    );
    unsubMine = onSnapshot(
      qMine,
      (snapshot) => {
        myDocs = snapshot.docs;
        emitMerged();
      },
      (error) => {
        console.warn('My stories listener warning:', error);
      }
    );
  }

  return () => {
    unsubPublic();
    unsubClose();
    unsubMine();
  };
}

export async function fetchPublicStories(myUid: string): Promise<StoryUser[]> {
  const path = 'stories';
  try {
    const q = query(collection(db, path), where('isPublic', '==', true), limit(50));
    const snap = await getDocs(q);
    return mapStoryDocs(snap.docs, myUid);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function publishStoryDoc(
  user: User,
  profile: ProfileState,
  item: StoryItem
): Promise<string> {
  const storyId = sanitizeId(item.id);
  const path = `stories/${storyId}`;
  const safeMedia = sanitizeMessageImageUrl(item.media);
  if (!safeMedia) {
    throw new Error('Hikaye görseli geçersiz veya boyutu çok büyük.');
  }
  const isCloseFriends = item.audience === 'close_friends';
  const durationHours: 6 | 12 | 24 =
    item.durationHours === 6 || item.durationHours === 12 || item.durationHours === 24
      ? item.durationHours
      : 24;
  const expiresAtMs =
    typeof item.expiresAtMs === 'number' && Number.isFinite(item.expiresAtMs) && item.expiresAtMs > 0
      ? item.expiresAtMs
      : Date.now() + durationHours * 60 * 60 * 1000;
  const allowedViewerIds = isCloseFriends
    ? Array.from(new Set([user.uid, ...(profile.closeFriends ?? [])])).slice(0, 100)
    : undefined;
  const docPayload: Record<string, unknown> = {
    authorId: user.uid,
    authorName: clampString(profile.name, 40) || 'Kullanıcı',
    authorHandle: sanitizeHandle(profile.handle, profile.name),
    authorAvatar: sanitizeSafeUrl(profile.avatar, ''),
    mediaUrl: safeMedia,
    location: clampString(item.location, 60),
    caption: clampString(item.caption, 120),
    music: clampString(item.music, 80),
    isPublic: !isCloseFriends,
    audience: isCloseFriends ? 'close_friends' : 'all',
    durationHours,
    expiresAtMs,
    createdAt: serverTimestamp(),
  };
  if (allowedViewerIds) {
    docPayload.allowedViewerIds = allowedViewerIds;
  }
  try {
    await setDoc(doc(db, 'stories', storyId), docPayload);
    return storyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStoryDoc(storyId: string): Promise<void> {
  const safeId = sanitizeId(storyId);
  const path = `stories/${safeId}`;
  try {
    await deleteDoc(doc(db, 'stories', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function reactStoryDoc(
  storyId: string,
  reactions: Record<string, number>,
  reactionUsers: Record<string, string[]>
): Promise<void> {
  const safeId = sanitizeId(storyId);
  const path = `stories/${safeId}`;
  try {
    await updateDoc(doc(db, 'stories', safeId), {
      reactions,
      reactionUsers,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markStoryViewedDoc(storyId: string, viewerUid: string): Promise<void> {
  const safeId = sanitizeId(storyId);
  try {
    await updateDoc(doc(db, 'stories', safeId), {
      viewerIds: arrayUnion(viewerUid),
    });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code !== 'not-found' && code !== 'permission-denied') {
      console.warn('Story view record warning:', error);
    }
  }
}

export async function updateStoryHighlightDoc(
  storyId: string,
  patch: { isHighlight?: boolean; highlightTitle?: string; archived?: boolean }
): Promise<void> {
  const safeId = sanitizeId(storyId);
  const path = `stories/${safeId}`;
  const payload: Record<string, unknown> = {};
  if (typeof patch.isHighlight === 'boolean') payload.isHighlight = patch.isHighlight;
  if (typeof patch.highlightTitle === 'string') payload.highlightTitle = clampString(patch.highlightTitle, 40);
  if (typeof patch.archived === 'boolean') payload.archived = patch.archived;
  try {
    await updateDoc(doc(db, 'stories', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function mapRawStoryItem(d: QueryDocumentSnapshot<DocumentData>): StoryItem | null {
  const data = d.data() as Record<string, unknown>;
  const media = sanitizeMessageImageUrl(
    typeof data.mediaUrl === 'string' ? data.mediaUrl : undefined
  );
  if (!media) return null;
  const createdAtMs =
    data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
  return {
    id: d.id,
    media,
    time: formatFirestoreTime(data.createdAt),
    music: typeof data.music === 'string' ? data.music : '',
    location: typeof data.location === 'string' ? data.location : '',
    caption: typeof data.caption === 'string' ? data.caption : '',
    createdAtMs,
    reactions:
      data.reactions && typeof data.reactions === 'object'
        ? (data.reactions as Record<string, number>)
        : undefined,
    reactionUsers: parseReactionUsers(data.reactionUsers),
    viewerIds: Array.isArray(data.viewerIds)
      ? data.viewerIds.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : undefined,
    audience: data.audience === 'close_friends' ? 'close_friends' : 'all',
    allowedViewerIds: Array.isArray(data.allowedViewerIds)
      ? data.allowedViewerIds.filter((x): x is string => typeof x === 'string' && x.length > 0)
      : undefined,
    isHighlight: Boolean(data.isHighlight),
    highlightTitle: typeof data.highlightTitle === 'string' ? data.highlightTitle : undefined,
    archived: Boolean(data.archived),
  };
}

export function subscribeMyStoriesArchive(
  myUid: string,
  onData: (items: StoryItem[]) => void
): () => void {
  const q = query(
    collection(db, 'stories'),
    where('authorId', '==', myUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map(mapRawStoryItem)
        .filter((x): x is StoryItem => Boolean(x))
        .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onData(items);
    },
    (error) => {
      console.warn('Story archive listener warning:', error);
    }
  );
}

export function subscribeUserHighlights(
  targetUid: string,
  onData: (items: StoryItem[]) => void
): () => void {
  const q = query(
    collection(db, 'stories'),
    where('authorId', '==', targetUid),
    where('isPublic', '==', true),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map(mapRawStoryItem)
        .filter((x): x is StoryItem => Boolean(x && x.isHighlight))
        .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onData(items);
    },
    (error) => {
      console.warn('User highlights listener warning:', error);
    }
  );
}

export async function addRoomModLogDoc(
  roomId: string,
  entry: {
    actorId: string;
    actorName: string;
    action: string;
    targetName?: string;
    details?: string;
  }
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const logId = `log_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: Record<string, unknown> = {
    id: logId,
    actorId: sanitizeId(entry.actorId),
    actorName: clampString(entry.actorName, 40) || 'Yönetici',
    action: clampString(entry.action, 40) || 'işlem',
    createdAt: serverTimestamp(),
  };
  if (entry.targetName) payload.targetName = clampString(entry.targetName, 60);
  if (entry.details) payload.details = clampString(entry.details, 200);
  try {
    await setDoc(doc(db, 'rooms', safeRoomId, 'modLogs', logId), payload);
  } catch (error) {
    console.warn('Room mod log write warning:', error);
  }
}

export function subscribeRoomModLogs(
  roomId: string,
  onData: (logs: RoomModLog[]) => void
): () => void {
  const safeRoomId = sanitizeId(roomId);
  const q = query(
    collection(db, 'rooms', safeRoomId, 'modLogs'),
    orderBy('createdAt', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const logs: RoomModLog[] = snapshot.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          actorId: String(data.actorId || ''),
          actorName: String(data.actorName || 'Yönetici'),
          action: String(data.action || ''),
          targetName: typeof data.targetName === 'string' ? data.targetName : undefined,
          details: typeof data.details === 'string' ? data.details : undefined,
          createdAtMs: data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now(),
        };
      });
      onData(logs);
    },
    (error) => {
      console.warn('Room mod logs listener warning:', error);
    }
  );
}

export function getDmThreadId(uidA: string, uidB: string): string {
  return [sanitizeId(uidA), sanitizeId(uidB)].sort().join('__');
}

export interface DmThreadRecord {
  id: string;
  participantIds: string[];
  peerUid: string;
  lastMessage: string;
  lastSenderId?: string;
  lastMessageAtMs: number;
  peerLastReadMs: number;
  pinnedMessage: PinnedMessageSummary | null;
  disappearingSeconds: number;
  updatedAtMs: number;
  time: string;
}

export async function ensureDmThread(myUid: string, peerUid: string): Promise<string> {
  const threadId = getDmThreadId(myUid, peerUid);
  const path = `dmThreads/${threadId}`;
  const ref = doc(db, 'dmThreads', threadId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        participantIds: [myUid, peerUid].sort(),
        lastMessage: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return threadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMyDmThreads(
  myUid: string,
  onData: (threads: DmThreadRecord[]) => void
): () => void {
  const path = 'dmThreads';
  const q = query(
    collection(db, path),
    where('participantIds', 'array-contains', myUid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const threads = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const participantIds = Array.isArray(data.participantIds)
            ? data.participantIds.filter((x): x is string => typeof x === 'string')
            : [];
          const peerUid = participantIds.find((p) => p !== myUid) || myUid;
          const updatedAtMs =
            data.updatedAt instanceof Timestamp
              ? data.updatedAt.toMillis()
              : data.createdAt instanceof Timestamp
                ? data.createdAt.toMillis()
                : 0;
          const lastMessageAtMs =
            data.lastMessageAt instanceof Timestamp
              ? data.lastMessageAt.toMillis()
              : updatedAtMs;
          const lastReadRaw = data.lastReadAt as Record<string, unknown> | undefined;
          const peerReadTs = lastReadRaw?.[peerUid];
          const peerLastReadMs =
            peerReadTs instanceof Timestamp
              ? peerReadTs.toMillis()
              : typeof peerReadTs === 'number'
                ? peerReadTs
                : 0;
          return {
            id: d.id,
            participantIds,
            peerUid,
            lastMessage: typeof data.lastMessage === 'string' ? data.lastMessage : '',
            lastSenderId: typeof data.lastSenderId === 'string' ? data.lastSenderId : undefined,
            lastMessageAtMs,
            peerLastReadMs,
            pinnedMessage: parsePinnedMessage(data.pinnedMessage),
            disappearingSeconds:
              typeof data.disappearingSeconds === 'number' && Number.isFinite(data.disappearingSeconds)
                ? Math.max(0, Math.min(604800, Math.round(data.disappearingSeconds)))
                : 0,
            updatedAtMs,
            time: formatFirestoreTime(data.lastMessageAt || data.updatedAt || data.createdAt),
          };
        })
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(threads);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function markDmReadDoc(threadId: string, myUid: string): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  try {
    await updateDoc(doc(db, 'dmThreads', safeThreadId), {
      [`lastReadAt.${myUid}`]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal if thread is brand new or missing
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code !== 'not-found' && code !== 'permission-denied') {
      console.warn('Mark DM read warning:', error);
    }
  }
}

export async function pinDmMessageDoc(
  threadId: string,
  pinned: PinnedMessageSummary | null
): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  const path = `dmThreads/${safeThreadId}`;
  try {
    await updateDoc(doc(db, 'dmThreads', safeThreadId), {
      pinnedMessage: pinned
        ? {
            id: sanitizeId(pinned.id),
            text: clampString(pinned.text, 200),
            authorName: clampString(pinned.authorName, 40) || 'Üye',
          }
        : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setDmDisappearingTimerDoc(
  threadId: string,
  seconds: number
): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  const path = `dmThreads/${safeThreadId}`;
  const clamped = Math.max(0, Math.min(604800, Math.round(seconds)));
  try {
    await updateDoc(doc(db, 'dmThreads', safeThreadId), {
      disappearingSeconds: clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserInbox(uid: string): Promise<ChatThreadSummary[]> {
  const path = `userChats/${uid}/threads`;
  try {
    const q = query(collection(db, 'userChats', uid, 'threads'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.threadId || d.id),
        contactSlug: String(data.contactUid || d.id),
        name: String(data.name || 'Sohbet'),
        avatar: sanitizeSafeUrl(typeof data.avatar === 'string' ? data.avatar : undefined),
        lastMessage: String(data.lastMessage || ''),
        time: formatFirestoreTime(data.updatedAt),
        unreadCount: typeof data.unreadCount === 'number' ? data.unreadCount : 0,
        online: true,
        pinned: Boolean(data.pinned),
        readStatus: data.readStatus === 'read' ? 'read' : 'sent',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function upsertInboxThread(
  uid: string,
  summary: ChatThreadSummary
): Promise<void> {
  const threadId = sanitizeId(summary.id);
  const path = `userChats/${uid}/threads/${threadId}`;
  try {
    await setDoc(doc(db, 'userChats', uid, 'threads', threadId), {
      ownerId: uid,
      threadId,
      contactUid: sanitizeId(summary.contactSlug),
      name: clampString(summary.name, 40) || 'Sohbet',
      avatar: sanitizeSafeUrl(summary.avatar),
      lastMessage: clampString(summary.lastMessage, 200),
      unreadCount: Math.max(0, Math.min(9999, Math.round(summary.unreadCount || 0))),
      pinned: Boolean(summary.pinned),
      readStatus: summary.readStatus === 'read' ? 'read' : 'sent',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeDmMessages(
  threadId: string,
  myUid: string,
  onData: (messages: ChatMessage[]) => void,
  messageLimit = 80
): () => void {
  const safeThreadId = sanitizeId(threadId);
  const path = `dmThreads/${safeThreadId}/messages`;
  const q = query(
    collection(db, 'dmThreads', safeThreadId, 'messages'),
    orderBy('createdAt', 'asc'),
    limitToLast(messageLimit)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const nowMs = Date.now();
      const msgs = snapshot.docs
        .filter((d) => {
          const data = d.data();
          const deletedFor = data.deletedFor;
          if (Array.isArray(deletedFor) && deletedFor.includes(myUid)) return false;
          if (isMessageExpired(typeof data.expiresAtMs === 'number' ? data.expiresAtMs : undefined, nowMs)) {
            return false;
          }
          return true;
        })
        .map((d) =>
          mapDocToChatMessage(d.id, d.data() as Record<string, unknown>, myUid)
        );
      onData(msgs);
    },
    (error) => {
      console.warn(`DM messages listener warning (${path}):`, error);
    }
  );
}

export async function sendDmMessageDoc(
  user: User,
  threadId: string,
  msg: ChatMessage
): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  const msgId = sanitizeId(msg.id);
  const path = `dmThreads/${safeThreadId}/messages/${msgId}`;
  const payload: Record<string, unknown> = {
    senderId: user.uid,
    type: msg.type === 'layered-image' || msg.type === 'poll' ? 'text' : msg.type,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (msg.text) payload.text = clampString(msg.text, 1000);
  const safeMediaUrl = sanitizeMessageImageUrl(msg.mediaUrl);
  if (safeMediaUrl) payload.mediaUrl = safeMediaUrl;
  if (Array.isArray(msg.mediaUrls) && msg.mediaUrls.length > 0) {
    const safeUrls = msg.mediaUrls
      .map((u) => sanitizeMessageImageUrl(u))
      .filter((u): u is string => Boolean(u))
      .slice(0, 4);
    if (safeUrls.length > 0) payload.mediaUrls = safeUrls;
  }
  if (msg.mediaLabel) payload.mediaLabel = clampString(msg.mediaLabel, 120);
  if (msg.docName) payload.docName = clampString(msg.docName, 120);
  if (msg.docSize) payload.docSize = clampString(msg.docSize, 32);
  if (msg.docData && msg.docData.length <= 500000) payload.docData = msg.docData;
  if (msg.locationTitle) payload.locationTitle = clampString(msg.locationTitle, 100);
  if (msg.locationSubtitle) payload.locationSubtitle = clampString(msg.locationSubtitle, 160);
  if (msg.voiceDuration) payload.voiceDuration = clampString(msg.voiceDuration, 16);
  if (msg.audioData && msg.audioData.length <= 500000) payload.audioData = msg.audioData;
  if (msg.quote) {
    if (msg.quote.messageId) payload.quoteMessageId = clampString(msg.quote.messageId, 128);
    payload.quoteAuthor = clampString(msg.quote.author, 60);
    payload.quoteText = clampString(msg.quote.text, 200);
  }
  if (msg.forwarded) payload.forwarded = true;
  if (msg.forwardedFrom) payload.forwardedFrom = clampString(msg.forwardedFrom, 60);
  if (typeof msg.expiresAtMs === 'number' && msg.expiresAtMs > 0) {
    payload.expiresAtMs = Math.round(msg.expiresAtMs);
  }
  const preview =
    msg.text ||
    msg.docName ||
    msg.locationTitle ||
    (msg.type === 'voice' ? '🎤 Sesli mesaj' : '📷 Fotoğraf');
  try {
    await setDoc(doc(db, 'dmThreads', safeThreadId, 'messages', msgId), payload);
    await updateDoc(doc(db, 'dmThreads', safeThreadId), {
      lastMessage: clampString(preview, 200),
      lastSenderId: user.uid,
      lastMessageAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function editDmMessageDoc(
  threadId: string,
  msgId: string,
  newText: string
): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  const safeMsgId = sanitizeId(msgId);
  const path = `dmThreads/${safeThreadId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'dmThreads', safeThreadId, 'messages', safeMsgId), {
      text: clampString(newText, 1000),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDmMessageDoc(threadId: string, msgId: string): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  const safeMsgId = sanitizeId(msgId);
  const path = `dmThreads/${safeThreadId}/messages/${safeMsgId}`;
  try {
    await deleteDoc(doc(db, 'dmThreads', safeThreadId, 'messages', safeMsgId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function hideDmMessageForMeDoc(
  threadId: string,
  msgId: string,
  myUid: string
): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  const safeMsgId = sanitizeId(msgId);
  const path = `dmThreads/${safeThreadId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'dmThreads', safeThreadId, 'messages', safeMsgId), {
      deletedFor: arrayUnion(myUid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reactDmMessageDoc(
  threadId: string,
  msgId: string,
  reactions: Record<string, number>,
  reactionUsers: Record<string, string[]>
): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  const safeMsgId = sanitizeId(msgId);
  const path = `dmThreads/${safeThreadId}/messages/${safeMsgId}`;
  try {
    await updateDoc(doc(db, 'dmThreads', safeThreadId, 'messages', safeMsgId), {
      reactions,
      reactionUsers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function mapTypingDoc(id: string, data: Record<string, unknown>): TypingEntry | null {
  if (!data.isTyping) return null;
  const updatedAtMs = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
  return {
    uid: String(data.uid || id),
    name: clampString(typeof data.name === 'string' ? data.name : 'Kullanıcı', 40) || 'Kullanıcı',
    avatar: sanitizeSafeUrl(typeof data.avatar === 'string' ? data.avatar : undefined),
    updatedAtMs,
  };
}

export async function setRoomTypingStatus(
  user: User,
  profile: ProfileState,
  roomId: string,
  isTyping: boolean
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const ref = doc(db, 'rooms', safeRoomId, 'typing', user.uid);
  try {
    if (!isTyping) {
      await deleteDoc(ref);
      return;
    }
    await setDoc(ref, {
      uid: user.uid,
      name: clampString(profile.name, 40) || 'Kullanıcı',
      avatar: sanitizeSafeUrl(profile.avatar, ''),
      isTyping: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code !== 'not-found' && code !== 'permission-denied') {
      console.warn('Room typing update warning:', error);
    }
  }
}

export function subscribeRoomTyping(
  roomId: string,
  myUid: string,
  onData: (entries: TypingEntry[]) => void
): () => void {
  const safeRoomId = sanitizeId(roomId);
  const path = `rooms/${safeRoomId}/typing`;
  const q = query(collection(db, 'rooms', safeRoomId, 'typing'), limit(10));
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const active = snapshot.docs
        .map((d) => mapTypingDoc(d.id, d.data() as Record<string, unknown>))
        .filter((e): e is TypingEntry => Boolean(e && e.uid !== myUid && now - e.updatedAtMs <= TYPING_TTL_MS));
      onData(active);
    },
    (error) => {
      console.warn(`Typing listener warning (${path}):`, error);
    }
  );
}

export async function setDmTypingStatus(
  user: User,
  profile: ProfileState,
  threadId: string,
  isTyping: boolean
): Promise<void> {
  const safeThreadId = sanitizeId(threadId);
  const ref = doc(db, 'dmThreads', safeThreadId, 'typing', user.uid);
  try {
    if (!isTyping) {
      await deleteDoc(ref);
      return;
    }
    await setDoc(ref, {
      uid: user.uid,
      name: clampString(profile.name, 40) || 'Kullanıcı',
      avatar: sanitizeSafeUrl(profile.avatar, ''),
      isTyping: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    if (code !== 'not-found' && code !== 'permission-denied') {
      console.warn('DM typing update warning:', error);
    }
  }
}

export function subscribeDmTyping(
  threadId: string,
  myUid: string,
  onData: (entries: TypingEntry[]) => void
): () => void {
  const safeThreadId = sanitizeId(threadId);
  const path = `dmThreads/${safeThreadId}/typing`;
  const q = query(collection(db, 'dmThreads', safeThreadId, 'typing'), limit(4));
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const active = snapshot.docs
        .map((d) => mapTypingDoc(d.id, d.data() as Record<string, unknown>))
        .filter((e): e is TypingEntry => Boolean(e && e.uid !== myUid && now - e.updatedAtMs <= TYPING_TTL_MS));
      onData(active);
    },
    (error) => {
      console.warn(`Typing listener warning (${path}):`, error);
    }
  );
}

// ---- Real Device Active Sessions ----
export async function upsertDeviceSession(
  uid: string,
  session: {
    sessionId: string;
    deviceName: string;
    browser: string;
    os: string;
    isMobile: boolean;
  }
): Promise<void> {
  const safeId = sanitizeId(session.sessionId);
  const ref = doc(db, 'users', uid, 'sessions', safeId);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        sessionId: safeId,
        ownerId: uid,
        deviceName: clampString(session.deviceName, 80) || 'Web Cihazı',
        browser: clampString(session.browser, 40),
        os: clampString(session.os, 40),
        isMobile: Boolean(session.isMobile),
        createdAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        deviceName: clampString(session.deviceName, 80) || 'Web Cihazı',
        browser: clampString(session.browser, 40),
        os: clampString(session.os, 40),
        isMobile: Boolean(session.isMobile),
        lastActiveAt: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Device session upsert warning:', error);
  }
}

export function subscribeDeviceSessions(
  uid: string,
  currentSessionId: string,
  formatRelTime: (ms: number) => string,
  onData: (sessions: ActiveSession[]) => void
): () => void {
  const safeCurrent = sanitizeId(currentSessionId);
  const q = query(
    collection(db, 'users', uid, 'sessions'),
    where('ownerId', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const lastMs =
            data.lastActiveAt instanceof Timestamp ? data.lastActiveAt.toMillis() : 0;
          const id = String(data.sessionId || d.id);
          return {
            id,
            device: String(data.deviceName || 'Web Cihazı'),
            location: id === safeCurrent ? 'Bu cihaz' : String(data.os || 'Oturum'),
            status: id === safeCurrent ? 'Şimdi aktif' : formatRelTime(lastMs),
            isCurrent: id === safeCurrent,
            isMobile: Boolean(data.isMobile),
            _sort: lastMs,
          };
        })
        .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b._sort - a._sort)
        .map(({ _sort, ...rest }) => {
          void _sort;
          return rest;
        });
      onData(items);
    },
    (error) => {
      console.warn('Device sessions listener warning:', error);
    }
  );
}

export async function deleteDeviceSession(uid: string, sessionId: string): Promise<void> {
  const safeId = sanitizeId(sessionId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/sessions/${safeId}`);
  }
}

// ---- Persistent Notifications ----
export async function createNotificationDoc(
  uid: string,
  item: {
    id: string;
    fromUid?: string;
    title: string;
    type: AppNotification['type'];
    avatar?: string;
    targetRoute: RouteName;
    targetId?: string;
  }
): Promise<void> {
  const safeId = sanitizeId(item.id);
  const path = `users/${uid}/notifications/${safeId}`;
  try {
    const payload: Record<string, unknown> = {
      id: safeId,
      ownerId: uid,
      title: clampString(item.title, 160) || 'Yeni bildirim',
      unread: true,
      type: item.type,
      targetRoute: clampString(item.targetRoute, 40),
      createdAt: serverTimestamp(),
    };
    if (item.fromUid) payload.fromUid = sanitizeId(item.fromUid);
    if (item.avatar) {
      const safeAv = sanitizeSafeUrl(item.avatar, '');
      if (safeAv) payload.avatar = safeAv;
    }
    if (item.targetId) payload.targetId = sanitizeId(item.targetId);
    await setDoc(doc(db, 'users', uid, 'notifications', safeId), payload);
  } catch (error) {
    console.warn(`Notification create warning (${path}):`, error);
  }
}

export function subscribeNotifications(
  uid: string,
  onData: (items: AppNotification[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'notifications'),
    where('ownerId', '==', uid),
    limit(30)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const createdMs =
            data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0;
          const rawType = String(data.type || 'dm');
          const safeType: AppNotification['type'] =
            rawType === 'room' || rawType === 'invite' || rawType === 'story' || rawType === 'call'
              ? rawType
              : 'dm';
          return {
            id: String(data.id || d.id),
            fromUid: typeof data.fromUid === 'string' ? data.fromUid : undefined,
            title: String(data.title || 'Bildirim'),
            time: formatFirestoreTime(data.createdAt),
            unread: Boolean(data.unread),
            type: safeType,
            avatar: typeof data.avatar === 'string' ? data.avatar : undefined,
            targetRoute: (data.targetRoute as RouteName) || 'chats',
            targetId: typeof data.targetId === 'string' ? data.targetId : undefined,
            _sort: createdMs,
          };
        })
        .sort((a, b) => b._sort - a._sort)
        .map(({ _sort, ...rest }) => {
          void _sort;
          return rest;
        });
      onData(items);
    },
    (error) => {
      console.warn('Notifications listener warning:', error);
    }
  );
}

export async function markNotificationReadDoc(uid: string, notifId: string): Promise<void> {
  const safeId = sanitizeId(notifId);
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', safeId), {
      unread: false,
    });
  } catch (error) {
    console.warn('Mark notification read warning:', error);
  }
}

export async function markAllNotificationsReadDoc(
  uid: string,
  unreadIds: string[]
): Promise<void> {
  await Promise.all(unreadIds.slice(0, 30).map((id) => markNotificationReadDoc(uid, id)));
}

export async function deleteNotificationDoc(uid: string, notifId: string): Promise<void> {
  const safeId = sanitizeId(notifId);
  await deleteDoc(doc(db, 'users', uid, 'notifications', safeId));
}

export async function clearAllNotificationsDoc(
  uid: string,
  notifIds: string[]
): Promise<void> {
  const uniqueIds = Array.from(new Set(notifIds)).slice(0, 100);
  await Promise.all(
    uniqueIds.map((id) =>
      deleteDoc(doc(db, 'users', uid, 'notifications', sanitizeId(id))).catch(() => {})
    )
  );
}

export async function setUserBlockDoc(
  blockerUid: string,
  targetUid: string,
  blocked: boolean
): Promise<void> {
  if (!blockerUid || !targetUid || blockerUid === targetUid) return;
  const safeTarget = sanitizeId(targetUid);
  const safeBlocker = sanitizeId(blockerUid);
  const ref = doc(db, 'users', safeTarget, 'blockedBy', safeBlocker);
  if (blocked) {
    await setDoc(ref, {
      blockerId: safeBlocker,
      blockedId: safeTarget,
      createdAt: serverTimestamp(),
    });
  } else {
    await deleteDoc(ref);
  }
}

export function subscribeBlockedByMe(
  myUid: string,
  onData: (blockerUids: string[]) => void
): () => void {
  const q = query(
    collection(db, 'users', myUid, 'blockedBy'),
    where('blockedId', '==', myUid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const ids = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          return typeof data.blockerId === 'string' ? data.blockerId : d.id;
        })
        .filter(Boolean);
      onData(ids);
    },
    (error) => {
      console.warn('BlockedBy listener warning:', error);
    }
  );
}

export function subscribeSavedItems(
  uid: string,
  onData: (items: SavedItem[]) => void
): () => void {
  const q = query(
    collection(db, 'users', uid, 'savedItems'),
    where('ownerId', '==', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: SavedItem[] = snapshot.docs
        .map((d) => {
          const data = d.data() as Record<string, unknown>;
          const createdAtMs =
            data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
          const kind: SavedItem['kind'] = data.kind === 'star' ? 'star' : 'note';
          const sourceType: SavedItem['sourceType'] =
            data.sourceType === 'dm' || data.sourceType === 'room'
              ? data.sourceType
              : undefined;
          return {
            id: String(data.id || d.id),
            ownerId: String(data.ownerId || uid),
            kind,
            text: String(data.text || ''),
            authorName: typeof data.authorName === 'string' ? data.authorName : undefined,
            sourceType,
            sourceId: typeof data.sourceId === 'string' ? data.sourceId : undefined,
            sourceLabel: typeof data.sourceLabel === 'string' ? data.sourceLabel : undefined,
            messageId: typeof data.messageId === 'string' ? data.messageId : undefined,
            createdAtMs,
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(items);
    },
    (error) => {
      console.warn('SavedItems listener warning:', error);
    }
  );
}

export async function addSavedItemDoc(
  uid: string,
  input: {
    id?: string;
    kind: 'note' | 'star';
    text: string;
    authorName?: string;
    sourceType?: 'dm' | 'room';
    sourceId?: string;
    sourceLabel?: string;
    messageId?: string;
  }
): Promise<string> {
  const safeId = sanitizeId(
    input.id ||
      (input.kind === 'star' && input.messageId
        ? `star-${input.sourceType || 'm'}-${input.messageId}`
        : `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`)
  );
  const text = clampString(input.text, 1000);
  if (!text) return safeId;
  const payload: Record<string, unknown> = {
    id: safeId,
    ownerId: uid,
    kind: input.kind,
    text,
    createdAt: serverTimestamp(),
  };
  if (input.authorName) payload.authorName = clampString(input.authorName, 60);
  if (input.sourceType) payload.sourceType = input.sourceType;
  if (input.sourceId) payload.sourceId = sanitizeId(input.sourceId);
  if (input.sourceLabel) payload.sourceLabel = clampString(input.sourceLabel, 80);
  if (input.messageId) payload.messageId = sanitizeId(input.messageId);
  await setDoc(doc(db, 'users', uid, 'savedItems', safeId), payload);
  return safeId;
}

export async function deleteSavedItemDoc(uid: string, itemId: string): Promise<void> {
  const safeId = sanitizeId(itemId);
  await deleteDoc(doc(db, 'users', uid, 'savedItems', safeId));
}

export async function fetchDmMessagesOnce(
  threadId: string,
  myUid: string,
  messageLimit = 120
): Promise<ChatMessage[]> {
  const safeThreadId = sanitizeId(threadId);
  const q = query(
    collection(db, 'dmThreads', safeThreadId, 'messages'),
    orderBy('createdAt', 'asc'),
    limitToLast(messageLimit)
  );
  const snapshot = await getDocs(q);
  const nowMs = Date.now();
  return snapshot.docs
    .filter((d) => {
      const data = d.data();
      const deletedFor = data.deletedFor;
      if (Array.isArray(deletedFor) && deletedFor.includes(myUid)) return false;
      if (isMessageExpired(typeof data.expiresAtMs === 'number' ? data.expiresAtMs : undefined, nowMs)) {
        return false;
      }
      return true;
    })
    .map((d) => mapDocToChatMessage(d.id, d.data() as Record<string, unknown>, myUid));
}

export async function fetchRoomMessagesOnce(
  roomId: string,
  myUid: string,
  messageLimit = 120
): Promise<ChatMessage[]> {
  const safeRoomId = sanitizeId(roomId);
  const q = query(
    collection(db, 'rooms', safeRoomId, 'messages'),
    orderBy('createdAt', 'asc'),
    limitToLast(messageLimit)
  );
  const snapshot = await getDocs(q);
  const nowMs = Date.now();
  return snapshot.docs
    .filter((d) => {
      const data = d.data();
      const deletedFor = data.deletedFor;
      if (Array.isArray(deletedFor) && deletedFor.includes(myUid)) return false;
      if (isMessageExpired(typeof data.expiresAtMs === 'number' ? data.expiresAtMs : undefined, nowMs)) {
        return false;
      }
      return true;
    })
    .map((d) => mapDocToChatMessage(d.id, d.data() as Record<string, unknown>, myUid));
}

export function subscribeRoomMembers(
  roomId: string,
  onData: (members: RoomMemberRead[]) => void
): () => void {
  const safeRoomId = sanitizeId(roomId);
  const q = query(collection(db, 'rooms', safeRoomId, 'members'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const members: RoomMemberRead[] = snapshot.docs.map((d) => {
        const data = d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>;
        const lastReadAtMs =
          data.lastReadAt instanceof Timestamp
            ? data.lastReadAt.toMillis()
            : 0;
        return {
          uid: String(data.uid || d.id),
          name: clampString(typeof data.name === 'string' ? data.name : '', 40) || 'Kullanıcı',
          handle: sanitizeHandle(
            typeof data.handle === 'string' ? data.handle : undefined,
            typeof data.name === 'string' ? data.name : 'kullanici'
          ),
          avatar: sanitizeSafeUrl(typeof data.avatar === 'string' ? data.avatar : undefined, ''),
          lastReadAtMs,
        };
      });
      onData(members);
    },
    (error) => {
      console.warn('Room members listener warning:', error);
    }
  );
}

export async function markRoomReadDoc(roomId: string, uid: string): Promise<void> {
  if (!roomId || !uid) return;
  const safeRoomId = sanitizeId(roomId);
  const safeUid = sanitizeId(uid);
  try {
    await updateDoc(doc(db, 'rooms', safeRoomId, 'members', safeUid), {
      lastReadAt: serverTimestamp(),
    });
  } catch (err) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code: unknown }).code)
        : '';
    if (code !== 'not-found' && code !== 'permission-denied') {
      console.warn('markRoomReadDoc warning:', err);
    }
  }
}

export async function submitRoomJoinRequestDoc(
  user: User,
  profile: ProfileState,
  roomId: string,
  inviteCode?: string
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const payload: Record<string, unknown> = {
    uid: user.uid,
    name: clampString(profile.name, 40) || 'Kullanıcı',
    handle: sanitizeHandle(profile.handle, profile.name),
    avatar: sanitizeSafeUrl(profile.avatar, ''),
    status: 'pending',
    createdAt: serverTimestamp(),
  };
  if (inviteCode && inviteCode.trim()) {
    payload.inviteCode = clampString(inviteCode.trim().toUpperCase(), 16);
  }
  await setDoc(doc(db, 'rooms', safeRoomId, 'joinRequests', user.uid), payload);
}

export function subscribeRoomJoinRequests(
  roomId: string,
  onData: (requests: RoomJoinRequest[]) => void
): () => void {
  const safeRoomId = sanitizeId(roomId);
  const q = query(
    collection(db, 'rooms', safeRoomId, 'joinRequests'),
    where('status', '==', 'pending'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const requests: RoomJoinRequest[] = snapshot.docs
        .map((d) => {
          const data = d.data({ serverTimestamps: 'estimate' }) as Record<string, unknown>;
          const status: RoomJoinRequest['status'] =
            data.status === 'approved' || data.status === 'rejected'
              ? data.status
              : 'pending';
          const createdAtMs =
            data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : 0;
          return {
            uid: String(data.uid || d.id),
            name: clampString(typeof data.name === 'string' ? data.name : '', 40) || 'Kullanıcı',
            handle: sanitizeHandle(
              typeof data.handle === 'string' ? data.handle : undefined,
              typeof data.name === 'string' ? data.name : 'kullanici'
            ),
            avatar: sanitizeSafeUrl(typeof data.avatar === 'string' ? data.avatar : undefined, ''),
            inviteCode: typeof data.inviteCode === 'string' ? data.inviteCode : undefined,
            status,
            createdAtMs,
          };
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onData(requests);
    },
    (error) => {
      console.warn('Room join requests listener warning:', error);
    }
  );
}

export async function approveRoomJoinRequestDoc(
  room: Room,
  req: RoomJoinRequest
): Promise<void> {
  const roomId = sanitizeId(room.id);
  const safeUid = sanitizeId(req.uid);
  const path = `rooms/${roomId}/joinRequests/${safeUid}`;
  try {
    const memberPayload: Record<string, unknown> = {
      uid: safeUid,
      name: clampString(req.name, 40) || 'Kullanıcı',
      handle: sanitizeHandle(req.handle, req.name),
      avatar: sanitizeSafeUrl(req.avatar, ''),
      joinedAt: serverTimestamp(),
    };
    if (room.privacy === 'private' && room.inviteCode) {
      memberPayload.inviteCode = clampString(room.inviteCode.toUpperCase(), 16);
    }
    await setDoc(doc(db, 'rooms', roomId, 'members', safeUid), memberPayload);
    const alreadyMember = Boolean(room.memberIds?.includes(safeUid));
    const roomUpdate: Record<string, unknown> = {
      memberIds: arrayUnion(safeUid),
      lastActivity: clampString(`${req.handle.replace('@', '')} odaya katıldı.`, 200),
      updatedAt: serverTimestamp(),
    };
    if (!alreadyMember) {
      roomUpdate.activeCount = increment(1);
    }
    await updateDoc(doc(db, 'rooms', roomId), roomUpdate);
    await updateDoc(doc(db, 'rooms', roomId, 'joinRequests', safeUid), {
      status: 'approved',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectRoomJoinRequestDoc(
  roomId: string,
  reqUid: string
): Promise<void> {
  const safeRoomId = sanitizeId(roomId);
  const safeUid = sanitizeId(reqUid);
  const path = `rooms/${safeRoomId}/joinRequests/${safeUid}`;
  try {
    await updateDoc(doc(db, 'rooms', safeRoomId, 'joinRequests', safeUid), {
      status: 'rejected',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}


