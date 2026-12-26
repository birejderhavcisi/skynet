import { useEffect, useState } from 'react';
import {
  Bell,
  ChevronDown,
  ChevronUp,
  Cloud,
  ExternalLink,
  Eye,
  ImagePlus,
  KeyRound,
  Laptop,
  Lock,
  LogOut,
  Music2,
  Palette,
  Pencil,
  Play,
  Shield,
  Smartphone,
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
  UserStatusOption,
} from '../types';
import { Header } from '../components/Header';
import { PWAInstallButton } from '../components/PWAUI';
import { SafeImage } from '../components/SkyNetLogo';
import { compressImageToDataUrl } from '../utils/image';
import { isIosSafariNotStandalone } from '../utils/notifications';
import { RINGTONE_OPTIONS, previewRingtone } from '../utils/ringtone';
import { ACCENT_THEMES, CHAT_WALLPAPERS } from '../utils/preferences';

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
}: ProfileViewProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [blockedOpen, setBlockedOpen] = useState(false);
  const [mutedOpen, setMutedOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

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
  const [nameError, setNameError] = useState<string | null>(null);

  const openEdit = () => {
    setDraftName(profile.name);
    setDraftBio(profile.bio);
    setDraftAvatar(profile.avatar);
    setNameError(null);
    setEditOpen(true);
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = draftName.trim();
    if (!cleanName) {
      setNameError('İsim boş bırakılamaz.');
      return;
    }
    setNameError(null);
    onUpdateProfile({
      name: cleanName,
      bio: draftBio.trim(),
      avatar: draftAvatar,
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

          {/* Status Selector */}
          <section className="flex flex-col gap-3">
            <h3 className="text-[14px] font-semibold text-white px-1">Durum</h3>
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
                        : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${opt.dot}`} />
                    <span className="truncate">{opt.value}</span>
                  </button>
                );
              })}
            </div>
          </section>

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

          {/* Preferences Toggles */}
          <section className="flex flex-col gap-3">
            <h3 className="text-[14px] font-semibold text-white px-1">Ayarlar</h3>
            <div className="rounded-[24px] bg-surface-container border border-outline-variant divide-y divide-outline-variant overflow-hidden">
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

              {/* Ringtone Selector */}
              <div className="px-5 py-4 flex flex-col gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Music2 className="w-[18px] h-[18px] text-on-surface-variant shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-white truncate">Arama Zil Sesi</p>
                    <p className="text-[12px] text-on-surface-variant truncate">
                      Gelen aramalarda çalacak sesi seç
                    </p>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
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
              </div>
            </div>
          </section>

          {/* Appearance & Chat Theme */}
          {(onChangeAccentTheme || onChangeChatWallpaper) && (
            <section className="flex flex-col gap-3">
              <h3 className="text-[14px] font-semibold text-white px-1 flex items-center gap-2">
                <Palette className="w-4 h-4 text-primary" />
                <span>Görünüm & Sohbet Teması</span>
              </h3>
              <div className="rounded-[24px] bg-surface-container border border-outline-variant p-5 flex flex-col gap-4">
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
            </section>
          )}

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

            {/* Active Sessions */}
            <div className="rounded-[24px] bg-surface-container border border-outline-variant p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-medium text-white">
                  Aktif Oturumlar
                </p>
                <span className="text-[12px] text-on-surface-variant tabular-nums">
                  {profile.sessions.length} cihaz
                </span>
              </div>
              {profile.sessions.length === 0 ? (
                <p className="text-[13px] text-on-surface-variant">
                  Kayıtlı oturum bulunamadı.
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {profile.sessions.map((sess) => {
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
                  })}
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
