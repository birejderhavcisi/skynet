import { useState } from 'react';
import { ArrowLeft, CheckCircle2, Lock } from 'lucide-react';
import heroMagentaImg from '../assets/images/join_hero_magenta_1798146570038.jpg';
import type { ProfileState, Room } from '../types';
import { SafeImage } from '../components/SkyNetLogo';
import { validateRoomJoinCode } from '../utils/chatLogic';

interface JoinRoomViewProps {
  room: Room;
  profile: ProfileState;
  onBack: () => void;
  onJoin: (roomId: string, username: string, roomCode: string) => void;
}

export function JoinRoomView({
  room,
  profile,
  onBack,
  onJoin,
}: JoinRoomViewProps) {
  const isPrivate = room.privacy === 'private';
  const requiresApproval = isPrivate && Boolean(room.requireApproval);
  const permanentHandle = profile.handle || '@kullanici';
  const [roomCode, setRoomCode] = useState(isPrivate ? '' : room.tag);
  const [codeError, setCodeError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = roomCode.trim();
    if (!validateRoomJoinCode(room.privacy, room.inviteCode, room.tag, cleanedCode)) {
      setCodeError(
        isPrivate
          ? 'Davet kodu hatalı. Oda sahibinden geçerli kodu iste.'
          : 'Oda kodu eşleşmiyor.'
      );
      return;
    }
    setCodeError(null);
    onJoin(room.id, permanentHandle, cleanedCode);
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-background skynet-page-in">
      {/* Hero Visual Area */}
      <div className="relative h-72 sm:h-80 lg:h-screen lg:w-1/2 shrink-0 overflow-hidden">
        <SafeImage
          src={heroMagentaImg}
          alt="İstanbul gece neon panoraması"
          fallbackLabel={room.tag}
          className="w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-background/50 via-transparent to-background lg:bg-gradient-to-r lg:from-transparent lg:to-background"
        />

        <header className="absolute top-0 inset-x-0 flex items-center gap-3 px-5 sm:px-6 pt-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Odalara dön"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-background/60 backdrop-blur-sm border border-outline-variant text-white hover:border-primary transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-[18px] h-[18px]" />
          </button>
          <h1 className="text-[16px] font-semibold text-white">Odaya Katıl</h1>
        </header>
      </div>

      {/* Form Sheet */}
      <main className="flex-1 flex flex-col justify-center px-5 sm:px-8 lg:px-12 py-8 bg-background">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-[440px] mx-auto flex flex-col gap-6"
        >
          <p className="text-[12px] text-on-surface-variant text-center lg:text-left">
            SkyNet Oda Erişimi
          </p>

          <div className="rounded-[28px] bg-surface-container border border-outline-variant p-6 flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-highlight-yellow">
                  {isPrivate && <Lock className="w-3.5 h-3.5" />}
                  {isPrivate ? 'Özel Oda' : room.pinned ? 'Aktif · Sabit' : 'Aktif Oda'}
                </span>
                <h2 className="text-[24px] leading-[30px] font-semibold text-white">
                  {room.tag}
                </h2>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[15px] font-semibold text-white tabular-nums">
                  {room.activeCount} çevrimiçi
                </span>
                <p className="text-[12px] text-on-surface-variant">
                  Anlık senkronizasyon
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] text-on-surface-variant inline-flex items-center gap-1.5">
                  <Lock className="w-3 h-3" />
                  <span>Kullanıcı Adı (sabit)</span>
                </span>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={permanentHandle}
                  className="w-full rounded-[16px] bg-surface-elevated/60 border border-outline-variant/60 px-4 py-3 text-[14px] text-on-surface-variant cursor-not-allowed"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] text-on-surface-variant">
                  {isPrivate ? 'Davet Kodu' : 'Oda Kodu'}
                </span>
                <input
                  type="text"
                  required
                  value={roomCode}
                  placeholder={isPrivate ? 'Örn: A7K9P2' : room.tag}
                  onChange={(e) => {
                    setRoomCode(e.target.value);
                    if (codeError) setCodeError(null);
                  }}
                  className={`w-full rounded-[16px] bg-surface-elevated border px-4 py-3 text-[14px] text-white focus:outline-none ${
                    codeError
                      ? 'border-primary'
                      : 'border-outline-variant focus:border-primary'
                  }`}
                />
                {codeError && (
                  <span className="text-[12px] text-primary px-1">{codeError}</span>
                )}
              </label>
            </div>

            <ul className="flex flex-col gap-2.5 pt-1">
              <li className="flex items-center gap-2.5 text-on-surface-variant">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[13px]">Anlık mesaj iletimi</span>
              </li>
              <li className="flex items-center gap-2.5 text-on-surface-variant">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[13px]">
                  Sabitlenen oda geçmişi ve çevrimiçi durumu
                </span>
              </li>
              <li className="flex items-center gap-2.5 text-on-surface-variant">
                <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[13px]">
                  Sade ve hızlı bireysel sohbetler
                </span>
              </li>
              {requiresApproval && (
                <li className="flex items-center gap-2.5 text-highlight-yellow">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span className="text-[13px]">
                    Bu oda katılım onayı gerektirir. İsteğin yöneticiye iletilir.
                  </span>
                </li>
              )}
            </ul>
          </div>

          <button
            type="submit"
            className="w-full py-3.5 rounded-full bg-primary hover:bg-primary-hover text-white font-semibold text-[14px] active:scale-[0.98] transition-all cursor-pointer"
          >
            {requiresApproval ? 'Katılım İsteği Gönder' : 'Odaya Katıl'}
          </button>
        </form>
      </main>
    </div>
  );
}
