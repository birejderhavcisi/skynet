export type RouteName =
  | 'auth'
  | 'home'
  | 'chats'
  | 'rooms'
  | 'profile'
  | 'chat-thread'
  | 'room-thread'
  | 'join-room'
  | 'contact-profile'
  | 'call';

export type RoomIconKey =
  | 'hash'
  | 'forum'
  | 'music_note'
  | 'sports_esports'
  | 'palette'
  | 'code'
  | 'local_cafe';

export type UserStatusOption =
  | 'Çevrimiçi'
  | 'Meşgul'
  | 'Rahatsız Etme'
  | 'Görünmez';

export type RingtoneId = 'melody' | 'crystal' | 'classic';

export type AccentThemeId = 'magenta' | 'cyan' | 'emerald' | 'amber' | 'violet';

export type ChatWallpaperId = 'night' | 'grid' | 'stars' | 'aurora' | 'carbon';

export interface SavedItem {
  id: string;
  ownerId: string;
  kind: 'note' | 'star';
  text: string;
  authorName?: string;
  sourceType?: 'dm' | 'room';
  sourceId?: string;
  sourceLabel?: string;
  messageId?: string;
  createdAtMs: number;
}

export interface StoryItem {
  id: string;
  media: string;
  time: string;
  music: string;
  location: string;
  caption: string;
  createdAtMs?: number;
  reactions?: Record<string, number>;
  reactionUsers?: Record<string, string[]>;
  viewerIds?: string[];
  audience?: 'all' | 'close_friends';
  allowedViewerIds?: string[];
  isHighlight?: boolean;
  highlightTitle?: string;
  archived?: boolean;
  durationHours?: 6 | 12 | 24;
  expiresAtMs?: number;
}

export interface StoryUser {
  id: string;
  slug: string;
  name: string;
  avatar: string;
  isSelf?: boolean;
  items: StoryItem[];
}

export interface ContactProfile {
  slug: string;
  name: string;
  handle: string;
  avatar: string;
  bio: string;
  online: boolean;
  statusText: string;
  statusNote?: string;
  profileLink?: string;
  interests?: string[];
  hideLastSeen?: boolean;
}

export interface PinnedMessageSummary {
  id: string;
  text: string;
  authorName: string;
}

export interface Room {
  id: string;
  tag: string;
  description: string;
  activeCount: number;
  icon: RoomIconKey;
  pinned?: boolean;
  joined?: boolean;
  isNew?: boolean;
  unreadCount?: number;
  lastActivity: string;
  lastSenderId?: string;
  lastMessageAtMs?: number;
  updatedAtMs?: number;
  ownerId?: string;
  inviteCode?: string;
  memberIds?: string[];
  moderatorIds?: string[];
  bannedIds?: string[];
  mutedMemberIds?: string[];
  rules?: string;
  announcement?: string;
  slowModeSeconds?: number;
  requireApproval?: boolean;
  pinnedMessage?: PinnedMessageSummary | null;
  pinnedMessages?: PinnedMessageSummary[];
  category: 'popular' | 'interest';
  privacy: 'public' | 'private';
}

export interface RoomMemberRead {
  uid: string;
  name: string;
  handle: string;
  avatar: string;
  lastReadAtMs: number;
}

export interface RoomJoinRequest {
  uid: string;
  name: string;
  handle: string;
  avatar: string;
  status: 'pending' | 'approved' | 'rejected';
  inviteCode?: string;
  createdAtMs: number;
}

export interface RoomModLog {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetName?: string;
  details?: string;
  createdAtMs: number;
}

export interface ChatThreadSummary {
  id: string;
  contactSlug: string;
  name: string;
  avatar: string;
  lastMessage: string;
  lastSenderId?: string;
  pinnedMessage?: PinnedMessageSummary | null;
  disappearingSeconds?: number;
  time: string;
  unreadCount: number;
  online: boolean;
  readStatus?: 'sent' | 'read';
  avatarZoom?: boolean;
  pinned?: boolean;
  archived?: boolean;
  manualUnread?: boolean;
}

export interface PollOption {
  label: string;
  votes: number;
}

export interface MessageQuote {
  messageId?: string;
  author: string;
  text: string;
}

export interface ChatMessage {
  id: string;
  sender: 'me' | 'other' | 'system';
  authorName?: string;
  authorColor?: string;
  authorAvatar?: string;
  authorSlug?: string;
  text?: string;
  time: string;
  type: 'text' | 'image' | 'layered-image' | 'voice' | 'document' | 'location' | 'poll' | 'system';
  mediaUrl?: string;
  mediaUrls?: string[];
  mediaLabel?: string;
  docName?: string;
  docSize?: string;
  docData?: string;
  locationTitle?: string;
  locationSubtitle?: string;
  voiceDuration?: string;
  audioData?: string;
  pollQuestion?: string;
  pollOptions?: PollOption[];
  pollVotes?: Record<string, number>;
  pollSelectedIndex?: number;
  quote?: MessageQuote;
  liked?: boolean;
  disliked?: boolean;
  edited?: boolean;
  forwarded?: boolean;
  forwardedFrom?: string;
  expiresAtMs?: number;
  reactions?: Record<string, number>;
  reactionUsers?: Record<string, string[]>;
  myReactions?: string[];
  createdAtMs?: number;
  pendingOffline?: boolean;
}

export interface AppNotification {
  id: string;
  title: string;
  time: string;
  unread: boolean;
  type: 'dm' | 'room' | 'invite' | 'story' | 'call';
  avatar?: string;
  fromUid?: string;
  targetRoute: RouteName;
  targetId?: string;
}

export interface ActiveSession {
  id: string;
  device: string;
  location: string;
  status: string;
  isCurrent: boolean;
  isMobile?: boolean;
}

export interface ProfileState {
  name: string;
  handle: string;
  bio: string;
  avatar: string;
  status: UserStatusOption;
  statusNote?: string;
  profileLink?: string;
  interests?: string[];
  notificationsEnabled: boolean;
  roomInvitesEnabled: boolean;
  readReceiptsEnabled: boolean;
  lastSeenVisible: boolean;
  callSoundEnabled: boolean;
  ringtoneId: RingtoneId;
  blockedUsers: string[];
  closeFriends: string[];
  mutedChats: string[];
  mutedRooms: string[];
  archivedChats: string[];
  manualUnreadChats: string[];
  clearedChats: Record<string, number>;
  sessions: ActiveSession[];
}

export interface SharedMediaItem {
  id: string;
  src: string;
  alt: string;
  date: string;
  liked: boolean;
}
