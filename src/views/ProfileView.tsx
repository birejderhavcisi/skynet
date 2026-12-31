import { useEffect, useState } from 'react';
import {
  Archive,
  Bell,
  Check,
  ChevronDown,
  ChevronUp,
  Cloud,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Fingerprint,
  History,
  ImagePlus,
  KeyRound,
  Laptop,
  Link2,
  Lock,
  LogOut,
  Moon,
  Music2,
  Palette,
  Pencil,
  Play,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Star,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AccentThemeId,
  AppNotification,
  ChatWallpaperId,
  ProfileState,
  RouteName,
  StoryItem,
  UserStatusOption,
} from '../types';
import type { CloudDirectoryUser } from '../components/modals/NewChatModal';
import { Header } from '../components/Header';
import {
  computeTimedMuteUntilMs,
  formatMuteUntilLabel,
  isTimedMuteActive,
  normalizeInterestTags,
  normalizeProfileUrl,
} from '../utils/chatLogic';
import { PWAInstallButton } from '../components/PWAUI';
import { SafeImage } from '../components/SkyNetLogo';
import { compressImageToDataUrl } from '../utils/image';
import { isIosSafariNotStandalone } from '../utils/notifications';
import { RINGTONE_OPTIONS, previewRingtone } from '../utils/ringtone';
import {
  ACCENT_THEMES,
  AUTO_LOCK_OPTIONS,
  CHAT_WALLPAPERS,
  formatAutoLockLabel,
  hasConfiguredBiometric,
  hasConfiguredPin,
  isBiometricSupported,
  type AutoLockDelayOption,
  type PinLockState,
  type QuietHoursConfig,
} from '../utils/preferences';

interface ProfileViewProps {
  profile: ProfileState;
  notifications: AppNotification[];
  onMarkAllNotificationsRead: () => void;
  onMarkNotificationRead?: (id: string) => void;
  onDeleteNotification?: (id: string) => void;
  onClearAllNotifications?: () => void;
  onOpenNotification?: (item: AppNotification) => void;
  onNavigate: (route: RouteName, targetId?: string) => void;
  onUpdateProfile: (patch: Partial<ProfileState>) => void;
  onUnblockUser: (handle: string) => void;
  onEndSession: (sessionId: string) => void;
  onSignOut: () => void;
  onShowToast: (msg: string) => void;
  cloudUserEmail?: string | null;
  onGoogleLogin?: () => Promise<void> | void;
  authBusy?: boolean;
  isPasswordProvider?: boolean;
  onChangePassword?: (currentPassword: string, newPassword: string) => Promise<void>;
  notificationPermission?: 'granted' | 'denied' | 'default' | 'unsupported';
  onRequestNotificationPermission?: () => Promise<void>;
  onSendTestNotification?: () => void;
  accentTheme?: AccentThemeId;
  onChangeAccentTheme?: (id: AccentThemeId) => void;
  chatWallpaper?: ChatWallpaperId;
  onChangeChatWallpaper?: (id: ChatWallpaperId) => void;
  mutedChatLabels?: { id: string; label: string }[];
  mutedRoomLabels?: { id: string; label: string }[];
  onUnmuteChat?: (id: string) => void;
  onUnmuteRoom?: (id: string) => void;
  cloudUsers?: CloudDirectoryUser[];
  onToggleCloseFriend?: (uid: string) => void;
  quietHours?: QuietHoursConfig;
  onChangeQuietHours?: (next: QuietHoursConfig) => void;
  pinEnabled?: boolean;
  pinLockState?: PinLockState | null;
  onSetPin?: (pin: string, currentPin?: string) => Promise<boolean>;
  onDisablePin?: (currentPin?: string) => Promise<boolean>;
  onEnableBiometric?: () => Promise<boolean>;
  onDisableBiometric?: () => void;
  onUpdateLockPrefs?: (patch: Partial<Pick<PinLockState, 'autoLockMinutes' | 'requireOnRelogin' | 'preferBiometricOnOpen'>>) => void;
  onLockNow?: () => void;
  archivedStories?: StoryItem[];
  onOpenArchivedStory?: (item: StoryItem) => void;
  onToggleStoryHighlight?: (storyId: string, isHighlight: boolean, title?: string) => void;
  exportChats?: { id: string; label: string }[];
  exportRooms?: { id: string; label: string }[];
  onExportChat?: (chatId: string, format: 'txt' | 'json') => Promise<void> | void;
  onExportRoom?: (roomId: string, format: 'txt' | 'json') => Promise<void> | void;
  onExportAllData?: (format: 'txt' | 'json') => Promise<void> | void;
}

const STATUS_OPTIONS: { value: UserStatusOption; dot: string }[] = [
  { value: 'Çevrimiçi', dot: 'bg-status-connected' },
  { value: 'Meşgul', dot: 'bg-highlight-yellow' },
  { value: 'Rahatsız Etme', dot: 'bg-primary' },
  { value: 'Görünmez', dot: 'bg-outline' },
];

export function ProfileView({
  profile,
  notifications,
  onMarkAllNotificationsRead,
  onMarkNotificationRead,
  onDeleteNotification,
  onClearAllNotifications,
  onOpenNotification,
  onNavigate,
  onUpdateProfile,
  onUnblockUser,
  onEndSession,
  onSignOut,
  onShowToast,
  cloudUserEmail,
  onGoogleLogin,
  authBusy = false,
  isPasswordProvider = false,
  onChangePassword,
  notificationPermission = 'default',
  onRequestNotificationPermission,
  onSendTestNotification,
  accentTheme = 'magenta',
  onChangeAccentTheme,
  chatWallpaper = 'night',
  onChangeChatWallpaper,
  mutedChatLabels = [],
  mutedRoomLabels = [],
  onUnmuteChat,
  onUnmuteRoom,
  cloudUsers = [],
  onToggleCloseFriend,
  quietHours = { enabled: false, start: '23:00', end: '07:00' },
  onChangeQuietHours,
  pinEnabled = false,
  pinLockState = null,
  onSetPin,
  onDisablePin,
  onEnableBiometric,
  onDisableBiometric,
  onUpdateLockPrefs,
  onLockNow,
  archivedStories = [],
  onOpenArchivedStory,
  onToggleStoryHighlight,
  exportChats = [],
  exportRooms = [],
  onExportChat,
  onExportRoom,
  onExportAllData,
}: ProfileViewProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ringtoneOpen, setRingtoneOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [mutedOpen, setMutedOpen] = useState(false);
  const [closeFriendsOpen, setCloseFriendsOpen] = useState(false);
  const [pinOpen, setPinOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportBusyKey, setExportBusyKey] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinCurrent, setPinCurrent] = useState('');
  const [pinChangeOpen, setPinChangeOpen] = useState(false);
  const [pinRemoveConfirm, setPinRemoveConfirm] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioSupported, setBioSupported] = useState<boolean | null>(null);
  const [statusNoteDraft, setStatusNoteDraft] = useState(profile.statusNote ?? '');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  const highlightedStories = archivedStories.filter((s) => s.isHighlight);

  useEffect(() => {
    setStatusNoteDraft(profile.statusNote ?? '');
  }, [profile.statusNote]);

  useEffect(() => {
    if (!pinOpen || bioSupported !== null) return;
    let active = true;
    void isBiometricSupported().then((ok) => {
      if (active) setBioSupported(ok);
    });
    return () => {
      active = false;
    };
  }, [pinOpen, bioSupported]);

  useEffect(() => {
    if (!editOpen && !signOutOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditOpen(false);
        setSignOutOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [editOpen, signOutOpen]);

  const [draftName, setDraftName] = useState(profile.name);
  const [draftBio, setDraftBio] = useState(profile.bio);
  const [draftAvatar, setDraftAvatar] = useState(profile.avatar);
  const [draftProfileLink, setDraftProfileLink] = useState(profile.profileLink || '');
  const [draftInterestsText, setDraftInterestsText] = useState((profile.interests ?? []).join(', '));
  const [nameError, setNameError] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  const openEdit = () => {
    setDraftName(profile.name);
    setDraftBio(profile.bio);
    setDraftAvatar(profile.avatar);
    setDraftProfileLink(profile.profileLink || '');
    setDraftInterestsText((profile.interests ?? []).join(', '));
    setNameError(null);
    setLinkError(null);
    setEditOpen(true);
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName) {
      setNameError('İsim boş bırakılamaz.');
      return;
    }
    const rawLink = draftProfileLink.trim();
    let safeLink = '';
    if (rawLink) {
      const normalized = normalizeProfileUrl(rawLink);
      if (!normalized) {
        setLinkError('Geçerli bir web bağlantısı gir (ör. github.com/ad).');
        return;
      }
      safeLink = normalized;
    }
    setNameError(null);
    setLinkError(null);
    onUpdateProfile({
      name: cleanName,
      bio: draftBio.trim(),
      avatar: draftAvatar,
      profileLink: safeLink,
      interests: normalizeInterestTags(draftInterestsText),
    });
    setEditOpen(false);
    onShowToast('Profil güncellendi');
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 220, 0.72);
      setDraftAvatar(dataUrl);
    } catch {
      onShowToast('Görsel işlenemedi, farklı bir fotoğraf dene.');
    }
    e.target.value = '';
  };

  const currentDot =
    STATUS_OPTIONS.find((s) => s.value === profile.status)?.dot ||
    'bg-status-connected';

  return (
    <>
    <div className="skynet-page-in flex-1 flex flex-col min-h-screen bg-surface-elevated">
      <Header
        notifications={notifications}
        onMarkAllRead={onMarkAllNotificationsRead}
        onMarkNotificationRead={onMarkNotificationRead}
        onDeleteNotification={onDeleteNotification}
        onClearAllNotifications={onClearAllNotifications}
        onOpenNotification={onOpenNotification}
        onNavigate={onNavigate}
        pageTitle="Profil"
      />

      <main className="flex-1 bg-background rounded-t-[28px] lg:rounded-t-none lg:border-t lg:border-outline-variant/60 px-5 sm:px-6 lg:px-8 pt-6 pb-28 lg:pb-12">
        <div className="max-w-3xl mx-auto flex flex-col gap-6">
          {/* Identity Card */}
          <section className="rounded-[24px] bg-surface-container border border-outline-variant p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              <div className="relative shrink-0">
                <SafeImage
                  src={profile.avatar}
                  alt={profile.name}
                  fallbackLabel={profile.name}
                  className="w-16 h-16 rounded-full object-cover border-2 border-primary/50"
                />
                <span
                  className={`absolute bottom-0.5 right-0.5 w-3.5 h-3.5 rounded-full border-2 border-surface-container ${currentDot}`}
                />
              </div>
              <div className="min-w-0">
                <h2 className="text-[19px] font-semibold text-white truncate">
                  {profile.name}
                </h2>
                <p className="text-[13px] text-on-surface-variant truncate">
                  {profile.status} · {profile.handle}
                </p>
                <p className="text-[12px] text-white/75 truncate mt-0.5">
                  {profile.bio}
                </p>
                {(() => {
                  const safeUrl = normalizeProfileUrl(profile.profileLink);
                  const tags = profile.interests ?? [];
                  if (!safeUrl && tags.length === 0) return null;
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {safeUrl && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-background/80 border border-outline-variant hover:border-primary text-[11px] font-medium text-primary truncate max-w-[200px]"
                        >
                          <Link2 className="w-3 h-3 shrink-0" />
                          <span className="truncate">{safeUrl.replace(/^https?:\/\/(www\.)?/i, '')}</span>
                        </a>
                      )}
                      {tags.map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-full bg-background/70 border border-outline-variant text-[11px] text-white/80"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>

            <button
              type="button"
              onClick={openEdit}
              aria-label="Profili düzenle"
              className="w-10 h-10 rounded-full bg-surface-container-high border border-outline-variant flex items-center justify-center text-white hover:border-primary active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </section>

          {/* Status & Note Dropdown */}
          <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
            <button
              type="button"
              onClick={() => setStatusOpen((v) => !v)}
              className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className={`w-3 h-3 rounded-full shrink-0 ${currentDot}`} />
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-white">Durum ve Not</p>
                  <p className="text-[12px] text-on-surface-variant truncate">
                    {profile.status}
                    {profile.statusNote ? ` · “${profile.statusNote}”` : ' · Özel not ekle'}
                  </p>
                </div>
              </div>
              {statusOpen ? (
                <ChevronUp className="w-5 h-5 text-on-surface-variant shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 text-on-surface-variant shrink-0" />
              )}
            </button>
            {statusOpen && (
              <div className="px-5 pb-5 pt-3 border-t border-outline-variant flex flex-col gap-3 skynet-dropdown-in">
                <div className="grid grid-cols-2 gap-2.5">
                  {STATUS_OPTIONS.map((opt) => {
                    const active = profile.status === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onUpdateProfile({ status: opt.value });
                          onShowToast(`Durum: ${opt.value}`);
                        }}
                        className={`flex items-center gap-2.5 px-4 py-3 rounded-[18px] border text-[13px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'bg-surface-container-high border-primary text-white'
                            : 'bg-background/60 border-outline-variant text-on-surface-variant hover:text-white'
                        }`}
                      >
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.dot}`} />
                        <span className="truncate">{opt.value}</span>
                      </button>
                    );
                  })}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onUpdateProfile({ statusNote: statusNoteDraft.trim().slice(0, 80) });
                    onShowToast(
                      statusNoteDraft.trim() ? 'Durum notu güncellendi' : 'Durum notu temizlendi'
                    );
                  }}
                  className="flex items-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    maxLength={80}
                    value={statusNoteDraft}
                    onChange={(e) => setStatusNoteDraft(e.target.value)}
                    placeholder="Özel durum notu yaz (ör. Kahve molasında)..."
                    className="flex-1 rounded-full bg-background border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[12px] font-semibold shrink-0 cursor-pointer"
                  >
                    Kaydet
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Story Highlights & Archive Dropdown */}
          <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
            <button
              type="button"
              onClick={() => setArchiveOpen((v) => !v)}
              className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Sparkles className="w-[18px] h-[18px] text-highlight-yellow shrink-0" />
                <div className="min-w-0">
                  <p className="text-[14px] font-medium text-white">
                    Öne Çıkanlar & Hikaye Arşivi
                  </p>
                  <p className="text-[12px] text-on-surface-variant tabular-nums">
                    {highlightedStories.length} öne çıkan · {archivedStories.length} hikaye
                  </p>
                </div>
              </div>
              {archiveOpen ? (
                <ChevronUp className="w-5 h-5 text-on-surface-variant shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 text-on-surface-variant shrink-0" />
              )}
            </button>
            {archiveOpen && (
              <div className="px-5 pb-5 pt-3 border-t border-outline-variant flex flex-col gap-4 skynet-dropdown-in">
                {highlightedStories.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <p className="text-[12px] font-medium text-highlight-yellow flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Profilde Öne Çıkanlar</span>
                    </p>
                    <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
                      {highlightedStories.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onOpenArchivedStory?.(item)}
                          className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] cursor-pointer"
                        >
                          <span className="p-0.5 rounded-full bg-gradient-to-tr from-highlight-yellow to-primary">
                            <span className="block p-0.5 rounded-full bg-background">
                              <SafeImage
                                src={item.media}
                                alt={item.highlightTitle || item.caption || 'Öne çıkan'}
                                fallbackLabel={profile.name}
                                className="w-12 h-12 rounded-full object-cover"
                              />
                            </span>
                          </span>
                          <span className="text-[11px] text-white/85 truncate max-w-full">
                            {item.highlightTitle || item.caption || 'Öne Çıkan'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  <p className="text-[12px] font-medium text-on-surface-variant flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    <span>Hikaye Arşivi ({archivedStories.length})</span>
                  </p>
                  {archivedStories.length === 0 ? (
                    <p className="text-[13px] text-on-surface-variant py-2">
                      Paylaştığın hikayeler süresi dolsa bile burada güvenle arşivlenir.
                    </p>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-64 overflow-y-auto no-scrollbar">
                      {archivedStories.map((item) => (
                        <div
                          key={item.id}
                          className="group relative aspect-[9/14] rounded-[14px] overflow-hidden border border-outline-variant bg-background"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenArchivedStory?.(item)}
                            className="w-full h-full block cursor-pointer"
                          >
                            <SafeImage
                              src={item.media}
                              alt={item.caption || 'Arşiv hikayesi'}
                              fallbackLabel={profile.name}
                              className="w-full h-full object-cover"
                            />
                            <div
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/85 to-transparent"
                            />
                            <span className="absolute bottom-1.5 left-1.5 right-1.5 text-[10px] text-white/85 truncate text-left">
                              {item.highlightTitle || item.time}
                            </span>
                          </button>
                          {onToggleStoryHighlight && (
                            <button
                              type="button"
                              onClick={() =>
                                onToggleStoryHighlight(item.id, !item.isHighlight, item.highlightTitle)
                              }
                              aria-label={item.isHighlight ? 'Öne çıkanlardan kaldır' : 'Öne çıkar'}
                              title={item.isHighlight ? 'Öne çıkanlardan kaldır' : 'Öne çıkar'}
                              className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                                item.isHighlight
                                  ? 'bg-highlight-yellow text-background'
                                  : 'bg-black/65 text-white hover:bg-primary'
                              }`}
                            >
                              {item.isHighlight ? (
                                <Sparkles className="w-3.5 h-3.5" />
                              ) : (
                                <Archive className="w-3.5 h-3.5" />
                              )}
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

          {/* Cloud Account / Google Sync */}
          <section className="rounded-[24px] bg-surface-container border border-outline-variant p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <span
                className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                  cloudUserEmail
                    ? 'bg-status-connected/15 text-status-connected'
                    : 'bg-primary/15 text-primary'
                }`}
              >
                <Cloud className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-white truncate">
                  {cloudUserEmail ? 'Bulut Senkronizasyonu Aktif' : 'Bulut Hesabını Bağla'}
                </p>
                <p className="text-[12px] text-on-surface-variant truncate">
                  {cloudUserEmail
                    ? cloudUserEmail
                    : 'Odalar, sohbetler ve ayarlar için Google ile giriş yap'}
                </p>
              </div>
            </div>
            {!cloudUserEmail && onGoogleLogin && (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void onGoogleLogin()}
                className="px-4 py-2 rounded-full bg-white text-[#121212] hover:bg-white/90 disabled:opacity-60 text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {authBusy ? 'Bağlanıyor...' : 'Google ile Bağlan'}
              </button>
            )}
          </section>

          {/* Preferences & Notifications Dropdown */}
          <section className="flex flex-col gap-3">
            <h3 className="text-[14px] font-semibold text-white px-1">Ayarlar</h3>

            <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Sliders className="w-[18px] h-[18px] text-primary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-white">
                      Bildirimler & Genel Tercihler
                    </p>
                    <p className="text-[12px] text-on-surface-variant truncate">
                      {profile.notificationsEnabled ? 'Bildirimler açık' : 'Bildirimler kapalı'}
                      {isTimedMuteActive(quietHours.mutedUntilMs)
                        ? ` · ${formatMuteUntilLabel(quietHours.mutedUntilMs)}`
                        : quietHours.enabled
                          ? ` · Sessiz (${quietHours.start}-${quietHours.end})`
                          : ''}
                    </p>
                  </div>
                </div>
                {settingsOpen ? (
                  <ChevronUp className="w-5 h-5 text-on-surface-variant shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-on-surface-variant shrink-0" />
                )}
              </button>

              {settingsOpen && (
                <div className="border-t border-outline-variant divide-y divide-outline-variant skynet-dropdown-in">
                  {(
                    [
                      {
                        key: 'notificationsEnabled',
                        label: 'Bildirimler',
                        desc: 'Mesaj ve oda duyuruları',
                        icon: Bell,
                      },
                      {
                        key: 'roomInvitesEnabled',
                        label: 'Oda Davetleri',
                        desc: 'Arkadaşlarından davet al',
                        icon: Users,
                      },
                      {
                        key: 'readReceiptsEnabled',
                        label: 'Okundu Bilgisi',
                        desc: 'Mesajları okuduğunda göster',
                        icon: Shield,
                      },
                      {
                        key: 'lastSeenVisible',
                        label: 'Son Görülme Bilgisi',
                        desc: 'Çevrimiçi ve son görülme saatini paylaş',
                        icon: Eye,
                      },
                      {
                        key: 'callSoundEnabled',
                        label: 'Gelen Arama Sesi',
                        desc: 'Arama geldiğinde zil sesi ve titreşim çal',
                        icon: profile.callSoundEnabled ? Volume2 : VolumeX,
                      },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    const enabled = profile[item.key];
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-4 px-5 py-4"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Icon className="w-[18px] h-[18px] text-on-surface-variant shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[14px] font-medium text-white truncate">
                              {item.label}
                            </p>
                            <p className="text-[12px] text-on-surface-variant truncate">
                              {item.desc}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          onClick={() => {
                            const nextVal = !enabled;
                            onUpdateProfile({ [item.key]: nextVal } as Partial<ProfileState>);
                            if (
                              item.key === 'notificationsEnabled' &&
                              nextVal &&
                              notificationPermission === 'default' &&
                              onRequestNotificationPermission
                            ) {
                              void onRequestNotificationPermission();
                            }
                          }}
                          className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                            enabled ? 'bg-primary' : 'bg-outline-variant'
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                              enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}

                  {profile.notificationsEnabled && (
                    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-surface-container-high/35">
                      <p className="text-[12px] text-on-surface-variant flex-1 min-w-[180px]">
                        {notificationPermission === 'granted'
                          ? 'Uygulama içi ve telefon bildirimleri açık'
                          : notificationPermission === 'denied'
                            ? 'Tarayıcı bildirim izni engellenmiş (cihaz/tarayıcı ayarlarından aç)'
                            : notificationPermission === 'unsupported'
                              ? isIosSafariNotStandalone()
                                ? 'iPhone’da telefon bildirimi için: Paylaş → Ana Ekrana Ekle'
                                : 'Bu tarayıcı sistem bildirimlerini desteklemiyor (uygulama içi bildirimler açık)'
                              : 'Telefonuna uyarı düşmesi için bildirim izni ver'}
                      </p>
                      <div className="flex items-center gap-2 shrink-0">
                        {notificationPermission === 'default' && onRequestNotificationPermission && (
                          <button
                            type="button"
                            onClick={() => void onRequestNotificationPermission()}
                            className="px-3.5 py-1.5 rounded-full bg-primary hover:bg-primary-hover text-white text-[12px] font-medium whitespace-nowrap cursor-pointer"
                          >
                            İzin Ver
                          </button>
                        )}
                        {onSendTestNotification && (
                          <button
                            type="button"
                            onClick={onSendTestNotification}
                            className="px-3.5 py-1.5 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-white text-[12px] font-medium whitespace-nowrap cursor-pointer"
                          >
                            Test Gönder
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {onChangeQuietHours && (
                    <div className="px-5 py-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <Moon className="w-[18px] h-[18px] text-highlight-yellow shrink-0" />
                          <div className="min-w-0">
                            <p className="text-[14px] font-medium text-white truncate">
                              Sessiz Saatler (Rahatsız Etmeyin)
                            </p>
                            <p className="text-[12px] text-on-surface-variant truncate">
                              Bu aralıkta bildirim sesi ve uyarılar susturulur
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={quietHours.enabled}
                          onClick={() =>
                            onChangeQuietHours({ ...quietHours, enabled: !quietHours.enabled })
                          }
                          className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
                            quietHours.enabled ? 'bg-primary' : 'bg-outline-variant'
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                              quietHours.enabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                      {quietHours.enabled && (
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <label className="flex flex-col gap-1 text-[11px] text-on-surface-variant">
                            <span>Başlangıç</span>
                            <input
                              type="time"
                              value={quietHours.start}
                              onChange={(e) =>
                                onChangeQuietHours({ ...quietHours, start: e.target.value })
                              }
                              className="rounded-[12px] bg-background border border-outline-variant px-3 py-2 text-[13px] text-white focus:outline-none focus:border-primary"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] text-on-surface-variant">
                            <span>Bitiş</span>
                            <input
                              type="time"
                              value={quietHours.end}
                              onChange={(e) =>
                                onChangeQuietHours({ ...quietHours, end: e.target.value })
                              }
                              className="rounded-[12px] bg-background border border-outline-variant px-3 py-2 text-[13px] text-white focus:outline-none focus:border-primary"
                            />
                          </label>
                        </div>
                      )}
                      <div className="pt-2 border-t border-outline-variant/60 flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-white/90">
                            Hızlı Süreli Susturma
                          </span>
                          {isTimedMuteActive(quietHours.mutedUntilMs) && (
                            <span className="text-[11px] font-medium text-highlight-yellow tabular-nums">
                              {formatMuteUntilLabel(quietHours.mutedUntilMs)}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {([
                            { id: '1h', label: '1 saat' },
                            { id: '8h', label: '8 saat' },
                            { id: 'morning', label: 'Sabaha kadar' },
                          ] as const).map((preset) => (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => {
                                const until = computeTimedMuteUntilMs(preset.id);
                                onChangeQuietHours({ ...quietHours, mutedUntilMs: until });
                                onShowToast(`Bildirimler ${preset.label} susturuldu`);
                              }}
                              className="px-3 py-1.5 rounded-full bg-background border border-outline-variant hover:border-primary text-[11px] font-semibold text-white transition-colors cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                          {isTimedMuteActive(quietHours.mutedUntilMs) && (
                            <button
                              type="button"
                              onClick={() => {
                                onChangeQuietHours({ ...quietHours, mutedUntilMs: undefined });
                                onShowToast('Süreli sessiz mod kapatıldı');
                              }}
                              className="px-3 py-1.5 rounded-full bg-primary/15 border border-primary/40 hover:bg-primary text-[11px] font-semibold text-primary hover:text-white transition-colors cursor-pointer"
                            >
                              Kaldır
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Ringtone Selector Dropdown */}
            <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => setRingtoneOpen((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Music2 className="w-[18px] h-[18px] text-on-surface-variant shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-white">Arama Zil Sesi</p>
                    <p className="text-[12px] text-on-surface-variant truncate">
                      {RINGTONE_OPTIONS.find((r) => r.id === profile.ringtoneId)?.label || 'Seçili'}
                    </p>
                  </div>
                </div>
                {ringtoneOpen ? (
                  <ChevronUp className="w-5 h-5 text-on-surface-variant shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-on-surface-variant shrink-0" />
                )}
              </button>
              {ringtoneOpen && (
                <div className="px-5 pb-4 pt-3 border-t border-outline-variant flex flex-col gap-2 skynet-dropdown-in">
                  {RINGTONE_OPTIONS.map((opt) => {
                    const active = profile.ringtoneId === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-[16px] border transition-colors ${
                          active
                            ? 'bg-primary/12 border-primary'
                            : 'bg-background/60 border-outline-variant'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateProfile({ ringtoneId: opt.id });
                            onShowToast(`Zil sesi: ${opt.label}`);
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-full border-2 shrink-0 ${
                              active ? 'border-primary bg-primary' : 'border-outline'
                            }`}
                          />
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-white truncate">
                              {opt.label}
                            </p>
                            <p className="text-[11px] text-on-surface-variant truncate">
                              {opt.description}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => previewRingtone(opt.id)}
                          aria-label={`${opt.label} zil sesini dinle`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-[11px] font-medium text-white shrink-0 cursor-pointer"
                        >
                          <Play className="w-3 h-3 text-primary" />
                          <span>Dinle</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Appearance & Chat Theme Dropdown */}
            {(onChangeAccentTheme || onChangeChatWallpaper) && (
              <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
                <button
                  type="button"
                  onClick={() => setAppearanceOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Palette className="w-[18px] h-[18px] text-primary shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium text-white">
                        Görünüm & Sohbet Teması
                      </p>
                      <p className="text-[12px] text-on-surface-variant truncate">
                        {ACCENT_THEMES.find((t) => t.id === accentTheme)?.label || 'Neon'} ·{' '}
                        {CHAT_WALLPAPERS.find((w) => w.id === chatWallpaper)?.label || 'Gece'}
                      </p>
                    </div>
                  </div>
                  {appearanceOpen ? (
                    <ChevronUp className="w-5 h-5 text-on-surface-variant shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-on-surface-variant shrink-0" />
                  )}
                </button>
                {appearanceOpen && (
                  <div className="px-5 pb-5 pt-3 border-t border-outline-variant flex flex-col gap-4 skynet-dropdown-in">
                    {onChangeAccentTheme && (
                      <div className="flex flex-col gap-2.5">
                        <p className="text-[13px] font-medium text-white">Neon Vurgu Rengi</p>
                        <div className="flex flex-wrap gap-2">
                          {ACCENT_THEMES.map((theme) => {
                            const active = accentTheme === theme.id;
                            return (
                              <button
                                key={theme.id}
                                type="button"
                                onClick={() => {
                                  onChangeAccentTheme(theme.id);
                                  onShowToast(`Tema: ${theme.label}`);
                                }}
                                className={`inline-flex items-center gap-2 px-3 py-2 rounded-full border text-[12px] font-medium transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-surface-container-high border-white text-white'
                                    : 'bg-background/60 border-outline-variant text-on-surface-variant hover:text-white'
                                }`}
                              >
                                <span
                                  className="w-3.5 h-3.5 rounded-full shrink-0"
                                  style={{ backgroundColor: theme.color }}
                                />
                                <span>{theme.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {onChangeChatWallpaper && (
                      <div className="flex flex-col gap-2.5 pt-2 border-t border-outline-variant/60">
                        <p className="text-[13px] font-medium text-white">Sohbet Arka Planı</p>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                          {CHAT_WALLPAPERS.map((wp) => {
                            const active = chatWallpaper === wp.id;
                            return (
                              <button
                                key={wp.id}
                                type="button"
                                onClick={() => {
                                  onChangeChatWallpaper(wp.id);
                                  onShowToast(`Arka plan: ${wp.label}`);
                                }}
                                className={`flex flex-col items-center gap-1.5 p-2 rounded-[16px] border transition-colors cursor-pointer ${
                                  active
                                    ? 'border-primary bg-primary/10'
                                    : 'border-outline-variant hover:border-outline'
                                }`}
                              >
                                <span
                                  className={`w-full h-10 rounded-[10px] border border-outline-variant/70 ${wp.className}`}
                                />
                                <span className="text-[11px] font-medium text-white truncate max-w-full">
                                  {wp.label}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Privacy & Security */}
          <section className="flex flex-col gap-3">
            <h3 className="text-[14px] font-semibold text-white px-1">
              Gizlilik & Güvenlik
            </h3>

            {/* Blocked Users */}
            <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => setBlockedOpen((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-[14px] font-medium text-white">
                    Engellenen Kullanıcılar
                  </p>
                  <p className="text-[12px] text-on-surface-variant tabular-nums">
                    {profile.blockedUsers.length} kişi
                  </p>
                </div>
                {blockedOpen ? (
                  <ChevronUp className="w-5 h-5 text-on-surface-variant" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-on-surface-variant" />
                )}
              </button>

              {blockedOpen && (
                <div className="px-5 pb-4 pt-1 border-t border-outline-variant flex flex-col gap-2">
                  {profile.blockedUsers.length === 0 ? (
                    <p className="text-[13px] text-on-surface-variant py-2">
                      Engellenen kullanıcı bulunmuyor.
                    </p>
                  ) : (
                    profile.blockedUsers.map((handle) => (
                      <div
                        key={handle}
                        className="flex items-center justify-between py-2"
                      >
                        <span className="text-[13px] text-white">{handle}</span>
                        <button
                          type="button"
                          onClick={() => onUnblockUser(handle)}
                          className="px-3 py-1 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-[12px] text-white cursor-pointer"
                        >
                          Engeli Kaldır
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Muted Chats & Rooms Management */}
            <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => setMutedOpen((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
              >
                <div>
                  <p className="text-[14px] font-medium text-white">
                    Sessize Alınan Sohbet ve Odalar
                  </p>
                  <p className="text-[12px] text-on-surface-variant tabular-nums">
                    {mutedChatLabels.length + mutedRoomLabels.length} kayıt
                  </p>
                </div>
                {mutedOpen ? (
                  <ChevronUp className="w-5 h-5 text-on-surface-variant" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-on-surface-variant" />
                )}
              </button>

              {mutedOpen && (
                <div className="px-5 pb-4 pt-1 border-t border-outline-variant flex flex-col gap-2">
                  {mutedChatLabels.length === 0 && mutedRoomLabels.length === 0 ? (
                    <p className="text-[13px] text-on-surface-variant py-2">
                      Sessize alınmış sohbet veya oda bulunmuyor.
                    </p>
                  ) : (
                    <>
                      {mutedChatLabels.map((item) => (
                        <div key={`dm-${item.id}`} className="flex items-center justify-between py-2 gap-3">
                          <div className="min-w-0">
                            <p className="text-[13px] text-white truncate">{item.label}</p>
                            <p className="text-[11px] text-on-surface-variant">Sohbet</p>
                          </div>
                          {onUnmuteChat && (
                            <button
                              type="button"
                              onClick={() => onUnmuteChat(item.id)}
                              className="px-3 py-1 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-[12px] text-white shrink-0 cursor-pointer"
                            >
                              Sesi Aç
                            </button>
                          )}
                        </div>
                      ))}
                      {mutedRoomLabels.map((item) => (
                        <div key={`rm-${item.id}`} className="flex items-center justify-between py-2 gap-3">
                          <div className="min-w-0">
                            <p className="text-[13px] text-white truncate">{item.label}</p>
                            <p className="text-[11px] text-on-surface-variant">Oda</p>
                          </div>
                          {onUnmuteRoom && (
                            <button
                              type="button"
                              onClick={() => onUnmuteRoom(item.id)}
                              className="px-3 py-1 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-[12px] text-white shrink-0 cursor-pointer"
                            >
                              Sesi Aç
                            </button>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Close Friends List for Stories */}
            {onToggleCloseFriend && (
              <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
                <button
                  type="button"
                  onClick={() => setCloseFriendsOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Star className="w-[18px] h-[18px] text-emerald-400 shrink-0" />
                    <div>
                      <p className="text-[14px] font-medium text-white">
                        Yakın Arkadaşlar (Story)
                      </p>
                      <p className="text-[12px] text-on-surface-variant tabular-nums">
                        {profile.closeFriends.length} kişi seçili
                      </p>
                    </div>
                  </div>
                  {closeFriendsOpen ? (
                    <ChevronUp className="w-5 h-5 text-on-surface-variant" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-on-surface-variant" />
                  )}
                </button>
                {closeFriendsOpen && (
                  <div className="px-5 pb-4 pt-2 border-t border-outline-variant flex flex-col gap-2 max-h-64 overflow-y-auto no-scrollbar">
                    {cloudUsers.length === 0 ? (
                      <p className="text-[13px] text-on-surface-variant py-2">
                        Listelenecek başka kullanıcı bulunamadı.
                      </p>
                    ) : (
                      cloudUsers.map((person) => {
                        const selected = profile.closeFriends.includes(person.uid);
                        return (
                          <button
                            key={person.uid}
                            type="button"
                            onClick={() => onToggleCloseFriend(person.uid)}
                            className="flex items-center justify-between gap-3 py-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <SafeImage
                                src={person.avatar}
                                alt={person.name}
                                fallbackLabel={person.name}
                                className="w-9 h-9 rounded-full object-cover shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-white truncate">
                                  {person.name}
                                </p>
                                <p className="text-[11px] text-on-surface-variant truncate">
                                  {person.handle}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                                selected
                                  ? 'bg-emerald-500 border-emerald-400 text-white'
                                  : 'border-outline-variant text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {/* App Biometric & PIN Lock */}
            {onSetPin && onDisablePin && (() => {
              const hasPin = hasConfiguredPin(pinLockState);
              const hasBio = hasConfiguredBiometric(pinLockState);
              const lockActive = pinEnabled || hasPin || hasBio;
              const autoLockLabel = formatAutoLockLabel(pinLockState?.autoLockMinutes);
              const requireRelogin = pinLockState?.requireOnRelogin !== false;
              const preferBio = pinLockState?.preferBiometricOnOpen !== false;
              const statusSummary = lockActive
                ? [
                    hasBio && hasPin ? 'Biyometrik + PIN' : hasBio ? 'Biyometrik aktif' : '4 haneli PIN',
                    `Oto: ${autoLockLabel}`,
                  ].join(' · ')
                : 'Kapalı · Sohbetleri PIN veya biyometrik ile koru';

              return (
                <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setPinOpen((v) => !v)}
                    className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {hasBio ? (
                        <Fingerprint className="w-[18px] h-[18px] text-primary shrink-0" />
                      ) : (
                        <Lock className="w-[18px] h-[18px] text-primary shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-[14px] font-medium text-white">
                          Biyometrik ve PIN Kilidi
                        </p>
                        <p className="text-[12px] text-on-surface-variant truncate">
                          {statusSummary}
                        </p>
                      </div>
                    </div>
                    {pinOpen ? (
                      <ChevronUp className="w-5 h-5 text-on-surface-variant shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-on-surface-variant shrink-0" />
                    )}
                  </button>
                  {pinOpen && (
                    <div className="px-5 pb-5 pt-3 border-t border-outline-variant flex flex-col gap-4 skynet-dropdown-in">
                      {/* Quick actions when lock active */}
                      {lockActive && (
                        <div className="grid grid-cols-2 gap-2">
                          {onLockNow && (
                            <button
                              type="button"
                              onClick={onLockNow}
                              className="py-2.5 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-white text-[13px] font-medium cursor-pointer"
                            >
                              Şimdi Kilitle
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setPinRemoveConfirm((v) => !v);
                              setPinChangeOpen(false);
                              setPinCurrent('');
                            }}
                            className="py-2.5 rounded-full bg-primary/15 border border-primary/40 hover:bg-primary hover:text-white text-primary text-[13px] font-semibold cursor-pointer"
                          >
                            Kilidi Kaldır
                          </button>
                        </div>
                      )}

                      {/* Confirm lock removal (requires current PIN if set) */}
                      {pinRemoveConfirm && lockActive && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            if (hasPin && !/^\d{4}$/.test(pinCurrent)) {
                              onShowToast('Onay için mevcut 4 haneli PIN kodunu gir.');
                              return;
                            }
                            setPinBusy(true);
                            void onDisablePin(hasPin ? pinCurrent : undefined)
                              .then((ok) => {
                                if (ok) {
                                  setPinCurrent('');
                                  setPinRemoveConfirm(false);
                                  setPinOpen(false);
                                }
                              })
                              .finally(() => setPinBusy(false));
                          }}
                          className="rounded-[18px] bg-background border border-primary/40 p-3.5 flex flex-col gap-2.5"
                        >
                          <p className="text-[12px] text-white font-medium">
                            {hasPin
                              ? 'Kilidi kaldırmak için mevcut PIN kodunu onayla.'
                              : 'Biyometrik kilidi kaldırmak istediğine emin misin?'}
                          </p>
                          {hasPin && (
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              value={pinCurrent}
                              onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              placeholder="Mevcut 4 haneli PIN"
                              className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-2 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                            />
                          )}
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setPinRemoveConfirm(false);
                                setPinCurrent('');
                              }}
                              className="py-2 rounded-full bg-surface-container border border-outline-variant text-[12px] text-white cursor-pointer"
                            >
                              Vazgeç
                            </button>
                            <button
                              type="submit"
                              disabled={pinBusy}
                              className="py-2 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-[12px] font-semibold text-white cursor-pointer"
                            >
                              {pinBusy ? 'Kaldırılıyor...' : 'Evet, Kaldır'}
                            </button>
                          </div>
                        </form>
                      )}

                      {/* Biometric section */}
                      {onEnableBiometric && onDisableBiometric && (
                        <div className="rounded-[18px] bg-background border border-outline-variant p-3.5 flex flex-col gap-3">
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Fingerprint className="w-[18px] h-[18px] text-primary shrink-0" />
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-white">
                                  Biyometrik Kilit
                                </p>
                                <p className="text-[11px] text-on-surface-variant">
                                  {bioSupported === false
                                    ? 'Bu tarayıcıda desteklenmiyor'
                                    : 'Parmak izi / Face ID / Windows Hello'}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={hasBio}
                              disabled={bioBusy || (bioSupported === false && !hasBio)}
                              onClick={() => {
                                if (hasBio) {
                                  onDisableBiometric();
                                } else {
                                  setBioBusy(true);
                                  void onEnableBiometric().finally(() => setBioBusy(false));
                                }
                              }}
                              className={`relative w-11 h-6 rounded-full transition-colors shrink-0 disabled:opacity-40 cursor-pointer ${
                                hasBio ? 'bg-primary' : 'bg-surface-container-high border border-outline-variant'
                              }`}
                            >
                              <span
                                className={`block w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform absolute top-[3px] ${
                                  hasBio ? 'translate-x-[22px]' : 'translate-x-[3px]'
                                }`}
                              />
                            </button>
                          </div>

                          {hasBio && onUpdateLockPrefs && (
                            <div className="flex items-center justify-between gap-3 pt-2 border-t border-outline-variant/60">
                              <span className="text-[12px] text-on-surface-variant">
                                Kilit açılışında biyometrik iste
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={preferBio}
                                onClick={() => onUpdateLockPrefs({ preferBiometricOnOpen: !preferBio })}
                                className={`relative w-10 h-5 rounded-full transition-colors shrink-0 cursor-pointer ${
                                  preferBio ? 'bg-primary' : 'bg-surface-container-high border border-outline-variant'
                                }`}
                              >
                                <span
                                  className={`block w-3.5 h-3.5 rounded-full bg-white shadow-sm transition-transform absolute top-[3px] ${
                                    preferBio ? 'translate-x-[22px]' : 'translate-x-[3px]'
                                  }`}
                                />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* PIN setup or change section */}
                      <div className="rounded-[18px] bg-background border border-outline-variant p-3.5 flex flex-col gap-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <KeyRound className="w-4 h-4 text-primary shrink-0" />
                            <p className="text-[13px] font-medium text-white">
                              {hasPin ? '4 Haneli PIN Tanımlı' : '4 Haneli PIN Oluştur'}
                            </p>
                          </div>
                          {hasPin && (
                            <button
                              type="button"
                              onClick={() => {
                                setPinChangeOpen((v) => !v);
                                setPinRemoveConfirm(false);
                                setPinCurrent('');
                                setPinInput('');
                                setPinConfirm('');
                              }}
                              className="text-[12px] font-medium text-primary hover:underline cursor-pointer"
                            >
                              {pinChangeOpen ? 'Kapat' : 'PIN Değiştir'}
                            </button>
                          )}
                        </div>

                        {(!hasPin || pinChangeOpen) && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (hasPin && !/^\d{4}$/.test(pinCurrent)) {
                                onShowToast('Mevcut 4 haneli PIN kodunu gir.');
                                return;
                              }
                              if (!/^\d{4}$/.test(pinInput)) {
                                onShowToast('Yeni PIN tam 4 rakam olmalı.');
                                return;
                              }
                              if (pinInput !== pinConfirm) {
                                onShowToast('PIN kodları eşleşmiyor.');
                                return;
                              }
                              setPinBusy(true);
                              void onSetPin(pinInput, hasPin ? pinCurrent : undefined)
                                .then((ok) => {
                                  if (ok) {
                                    setPinCurrent('');
                                    setPinInput('');
                                    setPinConfirm('');
                                    setPinChangeOpen(false);
                                  }
                                })
                                .finally(() => setPinBusy(false));
                            }}
                            className="flex flex-col gap-2 pt-1"
                          >
                            {hasPin && (
                              <input
                                type="password"
                                inputMode="numeric"
                                maxLength={4}
                                value={pinCurrent}
                                onChange={(e) => setPinCurrent(e.target.value.replace(/\D/g, '').slice(0, 4))}
                                placeholder="Mevcut 4 haneli PIN"
                                className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                              />
                            )}
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              value={pinInput}
                              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              placeholder="Yeni 4 haneli PIN"
                              className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                            />
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={4}
                              value={pinConfirm}
                              onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))}
                              placeholder="Yeni PIN tekrar"
                              className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                            />
                            <button
                              type="submit"
                              disabled={pinBusy}
                              className="w-full py-2.5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-[13px] font-semibold cursor-pointer"
                            >
                              {pinBusy
                                ? 'Kaydediliyor...'
                                : hasPin
                                  ? 'PIN Kodunu Güncelle'
                                  : 'PIN Kilidini Etkinleştir'}
                            </button>
                          </form>
                        )}
                      </div>

                      {/* Auto-lock & Re-login Preferences */}
                      {lockActive && onUpdateLockPrefs && (
                        <>
                          <div className="flex flex-col gap-2">
                            <p className="text-[12px] font-medium text-on-surface-variant">
                              Otomatik kilitleme süresi
                            </p>
                            <div className="grid grid-cols-3 gap-1.5">
                              {AUTO_LOCK_OPTIONS.map((opt) => {
                                const selected = (pinLockState?.autoLockMinutes ?? 1) === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() =>
                                      onUpdateLockPrefs({
                                        autoLockMinutes: opt.value as AutoLockDelayOption,
                                      })
                                    }
                                    className={`py-2 px-2 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                                      selected
                                        ? 'bg-primary text-white border-primary'
                                        : 'bg-background text-on-surface-variant border-outline-variant hover:border-primary/60 hover:text-white'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className="rounded-[18px] bg-background border border-outline-variant p-3.5 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-3">
                              <span className="text-[13px] font-medium text-white">
                                Çıkış sonrası tekrar girişte kilitle
                              </span>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={requireRelogin}
                                onClick={() =>
                                  onUpdateLockPrefs({ requireOnRelogin: !requireRelogin })
                                }
                                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
                                  requireRelogin
                                    ? 'bg-primary'
                                    : 'bg-surface-container-high border border-outline-variant'
                                }`}
                              >
                                <span
                                  className={`block w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform absolute top-[3px] ${
                                    requireRelogin ? 'translate-x-[22px]' : 'translate-x-[3px]'
                                  }`}
                                />
                              </button>
                            </div>
                            <p className="text-[11px] text-on-surface-variant leading-relaxed">
                              Çıkışta taslaklar, çevrimdışı kuyruk ve yerel önbellek silinir; bu ayar açıksa yalnızca şifrelenmiş cihaz kilidi özeti saklanır ve geri dönüşte PIN/biyometrik istenir.
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Data Export Dropdown */}
            {(onExportChat || onExportRoom || onExportAllData) && (
              <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExportOpen((v) => !v)}
                  className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Download className="w-[18px] h-[18px] text-primary shrink-0" />
                    <div>
                      <p className="text-[14px] font-medium text-white">
                        Veri Dışa Aktarma
                      </p>
                      <p className="text-[12px] text-on-surface-variant tabular-nums">
                        {exportChats.length} sohbet · {exportRooms.length} oda yedeği
                      </p>
                    </div>
                  </div>
                  {exportOpen ? (
                    <ChevronUp className="w-5 h-5 text-on-surface-variant" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-on-surface-variant" />
                  )}
                </button>
                {exportOpen && (
                  <div className="px-5 pb-5 pt-3 border-t border-outline-variant flex flex-col gap-3 skynet-dropdown-in">
                    <p className="text-[12px] text-on-surface-variant leading-relaxed">
                      Sohbet ve oda geçmişini TXT veya JSON formatında cihazına indir.
                    </p>

                    {onExportAllData && (exportChats.length > 0 || exportRooms.length > 0) && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={exportBusyKey !== null}
                          onClick={() => {
                            setExportBusyKey('all-txt');
                            void Promise.resolve(onExportAllData('txt')).finally(() =>
                              setExportBusyKey(null)
                            );
                          }}
                          className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-[12px] font-semibold cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" />
                          <span>{exportBusyKey === 'all-txt' ? 'Hazırlanıyor...' : 'Tümünü İndir (TXT)'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={exportBusyKey !== null}
                          onClick={() => {
                            setExportBusyKey('all-json');
                            void Promise.resolve(onExportAllData('json')).finally(() =>
                              setExportBusyKey(null)
                            );
                          }}
                          className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary disabled:opacity-60 text-white text-[12px] font-semibold cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                          <span>{exportBusyKey === 'all-json' ? 'Hazırlanıyor...' : 'Tümünü İndir (JSON)'}</span>
                        </button>
                      </div>
                    )}

                    {exportChats.length === 0 && exportRooms.length === 0 ? (
                      <p className="text-[13px] text-on-surface-variant py-1">
                        Dışa aktarılacak sohbet veya oda bulunamadı.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-2 max-h-64 overflow-y-auto no-scrollbar pt-1">
                        {exportChats.length > 0 && onExportChat && (
                          <>
                            <p className="text-[11px] font-medium text-on-surface-variant pt-1">
                              Sohbetler ({exportChats.length})
                            </p>
                            {exportChats.map((chat) => (
                              <div
                                key={`exp-dm-${chat.id}`}
                                className="flex items-center justify-between gap-2 py-1.5"
                              >
                                <span className="text-[13px] text-white truncate min-w-0 flex-1">
                                  {chat.label}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={exportBusyKey !== null}
                                    onClick={() => {
                                      setExportBusyKey(`dm-${chat.id}-txt`);
                                      void Promise.resolve(onExportChat(chat.id, 'txt')).finally(() =>
                                        setExportBusyKey(null)
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-background border border-outline-variant hover:border-primary disabled:opacity-60 text-[11px] font-medium text-white cursor-pointer"
                                  >
                                    {exportBusyKey === `dm-${chat.id}-txt` ? '...' : 'TXT'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={exportBusyKey !== null}
                                    onClick={() => {
                                      setExportBusyKey(`dm-${chat.id}-json`);
                                      void Promise.resolve(onExportChat(chat.id, 'json')).finally(() =>
                                        setExportBusyKey(null)
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-background border border-outline-variant hover:border-primary disabled:opacity-60 text-[11px] font-medium text-white cursor-pointer"
                                  >
                                    {exportBusyKey === `dm-${chat.id}-json` ? '...' : 'JSON'}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </>
                        )}

                        {exportRooms.length > 0 && onExportRoom && (
                          <>
                            <p className="text-[11px] font-medium text-on-surface-variant pt-2 border-t border-outline-variant/60">
                              Odalar ({exportRooms.length})
                            </p>
                            {exportRooms.map((room) => (
                              <div
                                key={`exp-rm-${room.id}`}
                                className="flex items-center justify-between gap-2 py-1.5"
                              >
                                <span className="text-[13px] text-white truncate min-w-0 flex-1">
                                  {room.label}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={exportBusyKey !== null}
                                    onClick={() => {
                                      setExportBusyKey(`rm-${room.id}-txt`);
                                      void Promise.resolve(onExportRoom(room.id, 'txt')).finally(() =>
                                        setExportBusyKey(null)
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-background border border-outline-variant hover:border-primary disabled:opacity-60 text-[11px] font-medium text-white cursor-pointer"
                                  >
                                    {exportBusyKey === `rm-${room.id}-txt` ? '...' : 'TXT'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={exportBusyKey !== null}
                                    onClick={() => {
                                      setExportBusyKey(`rm-${room.id}-json`);
                                      void Promise.resolve(onExportRoom(room.id, 'json')).finally(() =>
                                        setExportBusyKey(null)
                                      );
                                    }}
                                    className="px-2.5 py-1 rounded-full bg-background border border-outline-variant hover:border-primary disabled:opacity-60 text-[11px] font-medium text-white cursor-pointer"
                                  >
                                    {exportBusyKey === `rm-${room.id}-json` ? '...' : 'JSON'}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Password & Account Security */}
            <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => setPasswordOpen((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <KeyRound className="w-[18px] h-[18px] text-on-surface-variant shrink-0" />
                  <div>
                    <p className="text-[14px] font-medium text-white">
                      Şifre Değiştir
                    </p>
                    <p className="text-[12px] text-on-surface-variant">
                      {isPasswordProvider
                        ? 'Uygulama şifreni güncelle'
                        : 'Google hesabı güvenlik ayarları'}
                    </p>
                  </div>
                </div>
                {passwordOpen ? (
                  <ChevronUp className="w-5 h-5 text-on-surface-variant" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-on-surface-variant" />
                )}
              </button>

              {passwordOpen && (
                <div className="px-5 pb-5 pt-3 border-t border-outline-variant flex flex-col gap-3">
                  {isPasswordProvider && onChangePassword ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (newPassword.length < 6) {
                          onShowToast('Yeni şifre en az 6 karakter olmalı.');
                          return;
                        }
                        if (newPassword !== confirmPassword) {
                          onShowToast('Yeni şifreler eşleşmiyor.');
                          return;
                        }
                        setPasswordBusy(true);
                        void onChangePassword(currentPassword, newPassword)
                          .then(() => {
                            setCurrentPassword('');
                            setNewPassword('');
                            setConfirmPassword('');
                            setPasswordOpen(false);
                          })
                          .finally(() => setPasswordBusy(false));
                      }}
                      className="flex flex-col gap-3"
                    >
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        placeholder="Mevcut şifre"
                        className="w-full rounded-full bg-background border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Yeni şifre (en az 6 karakter)"
                        className="w-full rounded-full bg-background border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                      />
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Yeni şifre (tekrar)"
                        className="w-full rounded-full bg-background border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                      />
                      <button
                        type="submit"
                        disabled={passwordBusy}
                        className="w-full py-2.5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-60 text-white text-[13px] font-semibold cursor-pointer"
                      >
                        {passwordBusy ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
                      </button>
                    </form>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <p className="text-[13px] text-on-surface-variant leading-relaxed">
                        Hesabın Google ile giriş yaptığı için şifreni doğrudan Google Hesap Güvenliği sayfasından değiştirebilirsin.
                      </p>
                      <a
                        href="https://myaccount.google.com/security"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-white text-[13px] font-medium transition-colors"
                      >
                        <span>Google Şifre Yönetimi</span>
                        <ExternalLink className="w-4 h-4 text-primary" />
                      </a>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Active Sessions Dropdown */}
            <div className="rounded-[24px] bg-surface-container border border-outline-variant overflow-hidden">
              <button
                type="button"
                onClick={() => setSessionsOpen((v) => !v)}
                className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-surface-container-high/50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Smartphone className="w-[18px] h-[18px] text-status-connected shrink-0" />
                  <div>
                    <p className="text-[14px] font-medium text-white">Aktif Oturumlar</p>
                    <p className="text-[12px] text-on-surface-variant tabular-nums">
                      {profile.sessions.length} cihaz
                    </p>
                  </div>
                </div>
                {sessionsOpen ? (
                  <ChevronUp className="w-5 h-5 text-on-surface-variant shrink-0" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-on-surface-variant shrink-0" />
                )}
              </button>
              {sessionsOpen && (
                <div className="px-5 pb-5 pt-3 border-t border-outline-variant flex flex-col gap-3 skynet-dropdown-in">
                  {profile.sessions.length === 0 ? (
                    <p className="text-[13px] text-on-surface-variant">
                      Kayıtlı oturum bulunamadı.
                    </p>
                  ) : (
                    profile.sessions.map((sess) => {
                      const mobile =
                        sess.isMobile ??
                        /iphone|ipad|android/i.test(sess.device);
                      return (
                        <div
                          key={sess.id}
                          className="flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                sess.isCurrent
                                  ? 'bg-status-connected/15 text-status-connected'
                                  : 'bg-surface-container-high text-on-surface-variant'
                              }`}
                            >
                              {mobile ? (
                                <Smartphone className="w-4 h-4" />
                              ) : (
                                <Laptop className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-[13px] font-medium text-white truncate">
                                {sess.device}
                              </p>
                              <p className="text-[12px] text-on-surface-variant truncate">
                                {sess.location} · {sess.status}
                              </p>
                            </div>
                          </div>
                          {sess.isCurrent ? (
                            <span className="px-2.5 py-1 rounded-full bg-status-connected/15 text-status-connected text-[11px] font-medium shrink-0">
                              Aktif
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onEndSession(sess.id)}
                              className="px-3 py-1.5 rounded-full bg-surface-container-high border border-outline-variant hover:border-primary text-[12px] text-primary whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Sonlandır
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Install App */}
          <PWAInstallButton />

          {/* Sign Out */}
          <button
            type="button"
            onClick={() => setSignOutOpen(true)}
            className="w-full flex items-center justify-center gap-2 py-3.5 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-primary text-[14px] font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Oturumu Kapat</span>
          </button>
        </div>
      </main>
    </div>

      {/* Edit Profile Modal (outside .skynet-page-in so fixed positioning stays viewport-anchored) */}
      {editOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Profili Düzenle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditOpen(false);
          }}
          className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
        >
          <div className="skynet-sheet-up w-full max-w-[400px] max-h-[90dvh] overflow-y-auto overscroll-contain no-scrollbar rounded-t-[28px] sm:rounded-[28px] bg-surface-elevated border border-outline-variant p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-white">
                Profili Düzenle
              </h2>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                aria-label="Kapat"
                className="w-9 h-9 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
              >
                <X className="w-[18px] h-[18px]" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3">
              <SafeImage
                src={draftAvatar}
                alt={draftName || profile.name}
                fallbackLabel={draftName.trim() || profile.name}
                className="w-20 h-20 rounded-full object-cover border-2 border-primary"
              />
              <div className="flex flex-wrap items-center justify-center gap-2">
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-[12px] font-medium text-white cursor-pointer transition-colors">
                  <ImagePlus className="w-4 h-4 text-primary" />
                  <span>{draftAvatar ? 'Fotoğrafı Değiştir' : 'Fotoğraf Yükle'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
                {draftAvatar && (
                  <button
                    type="button"
                    onClick={() => setDraftAvatar('')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-[12px] font-medium text-on-surface-variant hover:text-primary cursor-pointer transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Kaldır</span>
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={saveEdit} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-name"
                  className="text-[12px] text-on-surface-variant px-1"
                >
                  İsim
                </label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  maxLength={32}
                  value={draftName}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    if (nameError && e.target.value.trim()) setNameError(null);
                  }}
                  placeholder="Görünen adın"
                  className={`w-full rounded-full bg-surface-container border px-4 py-3 text-[13px] text-white focus:outline-none ${
                    nameError
                      ? 'border-primary'
                      : 'border-outline-variant focus:border-primary'
                  }`}
                />
                {nameError && (
                  <span className="text-[11px] text-primary px-2">{nameError}</span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-handle"
                  className="text-[12px] text-on-surface-variant px-1 flex items-center gap-1.5"
                >
                  <Lock className="w-3 h-3" />
                  <span>Kullanıcı Adı</span>
                </label>
                <input
                  id="edit-handle"
                  type="text"
                  value={profile.handle}
                  readOnly
                  disabled
                  aria-describedby="handle-lock-hint"
                  className="w-full rounded-full bg-surface-container/60 border border-outline-variant/60 px-4 py-3 text-[13px] text-on-surface-variant cursor-not-allowed"
                />
                <span id="handle-lock-hint" className="text-[11px] text-on-surface-variant px-2">
                  Kullanıcı adı ilk seçimde sabitlenir ve değiştirilemez.
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-bio"
                  className="text-[12px] text-on-surface-variant px-1"
                >
                  Hakkında
                </label>
                <input
                  id="edit-bio"
                  type="text"
                  maxLength={80}
                  value={draftBio}
                  onChange={(e) => setDraftBio(e.target.value)}
                  className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-3 text-[13px] text-white focus:outline-none focus:border-primary"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-link"
                  className="text-[12px] text-on-surface-variant px-1"
                >
                  Kişisel Bağlantı (isteğe bağlı)
                </label>
                <input
                  id="edit-link"
                  type="text"
                  maxLength={200}
                  value={draftProfileLink}
                  onChange={(e) => {
                    setDraftProfileLink(e.target.value);
                    if (linkError) setLinkError(null);
                  }}
                  placeholder="ör. github.com/kullanici"
                  className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
                {linkError && (
                  <span className="text-[11px] text-primary px-2">{linkError}</span>
                )}
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-interests"
                  className="text-[12px] text-on-surface-variant px-1"
                >
                  İlgi Alanları (virgülle ayır, en fazla 8)
                </label>
                <input
                  id="edit-interests"
                  type="text"
                  maxLength={200}
                  value={draftInterestsText}
                  onChange={(e) => setDraftInterestsText(e.target.value)}
                  placeholder="ör. Müzik, Oyun, Kod, Fotoğraf"
                  className="w-full rounded-full bg-surface-container border border-outline-variant px-4 py-3 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="submit"
                className="mt-1 w-full rounded-full bg-primary hover:bg-primary-hover text-white font-semibold text-[14px] py-3 active:scale-[0.98] transition-all cursor-pointer"
              >
                Kaydet
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Sign Out Confirmation Modal */}
      {signOutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Oturumu Kapat"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSignOutOpen(false);
          }}
          className="skynet-backdrop-in fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="skynet-modal-in w-full max-w-[360px] rounded-[28px] bg-surface-elevated border border-outline-variant p-6 flex flex-col gap-4 text-center">
            <h2 className="text-[18px] font-semibold text-white">
              Oturumu kapatmak istiyor musun?
            </h2>
            <p className="text-[13px] text-on-surface-variant">
              İstediğin zaman {profile.handle} hesabınla tekrar giriş yapabilirsin.
            </p>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setSignOutOpen(false)}
                className="py-3 rounded-full bg-surface-container border border-outline-variant text-white text-[13px] font-medium cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={() => {
                  setSignOutOpen(false);
                  onSignOut();
                }}
                className="py-3 rounded-full bg-primary hover:bg-primary-hover text-white text-[13px] font-semibold cursor-pointer"
              >
                Çıkış Yap
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
