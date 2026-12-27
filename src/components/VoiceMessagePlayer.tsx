import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

interface VoiceMessagePlayerProps {
  audioData?: string;
  duration?: string;
  isMe: boolean;
  onError?: (msg: string) => void;
}

const DEFAULT_WAVE_BARS = [10, 18, 24, 14, 22, 26, 16, 20, 24, 12, 19, 24, 14, 18, 12, 20, 15, 22, 14, 10];
const BAR_COUNT = DEFAULT_WAVE_BARS.length;
const waveformCache = new Map<string, number[]>();

let sharedDecodeCtx: AudioContext | null = null;
let decodeQueue: Promise<void> = Promise.resolve();

function getSharedDecodeCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedDecodeCtx && sharedDecodeCtx.state !== 'closed') return sharedDecodeCtx;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    sharedDecodeCtx = new AudioCtx();
    return sharedDecodeCtx;
  } catch {
    return null;
  }
}

function decodeWaveformBars(audioData: string): Promise<number[] | null> {
  if (waveformCache.has(audioData)) {
    return Promise.resolve(waveformCache.get(audioData) ?? null);
  }
  return new Promise((resolve) => {
    decodeQueue = decodeQueue
      .then(async () => {
        if (waveformCache.has(audioData)) {
          resolve(waveformCache.get(audioData) ?? null);
          return;
        }
        const ctx = getSharedDecodeCtx();
        if (!ctx) {
          resolve(null);
          return;
        }
        try {
          const res = await fetch(audioData);
          const buffer = await res.arrayBuffer();
          const audioBuffer = await ctx.decodeAudioData(buffer.slice(0));
          const channelData = audioBuffer.getChannelData(0);
          if (!channelData || channelData.length === 0) {
            resolve(null);
            return;
          }

          const blockSize = Math.max(1, Math.floor(channelData.length / BAR_COUNT));
          const rawPeaks: number[] = [];
          let maxPeak = 0.001;
          for (let i = 0; i < BAR_COUNT; i += 1) {
            const start = i * blockSize;
            const end = Math.min(channelData.length, start + blockSize);
            let sum = 0;
            let count = 0;
            for (let j = start; j < end; j += 1) {
              const val = Math.abs(channelData[j]);
              sum += val * val;
              count += 1;
            }
            const rms = count > 0 ? Math.sqrt(sum / count) : 0;
            rawPeaks.push(rms);
            if (rms > maxPeak) maxPeak = rms;
          }

          const bars = rawPeaks.map((p) => {
            const normalized = Math.min(1, p / maxPeak);
            return Math.round(6 + normalized * 20);
          });
          waveformCache.set(audioData, bars);
          if (waveformCache.size > 60) {
            const oldestKey = waveformCache.keys().next().value;
            if (oldestKey) waveformCache.delete(oldestKey);
          }
          resolve(bars);
        } catch {
          resolve(null);
        }
      })
      .catch(() => resolve(null));
  });
}

// Ensure only one voice message plays at a time across the app
let activePauseHandler: (() => void) | null = null;

function parseDurationLabel(label?: string): number {
  if (!label) return 0;
  const parts = label.split(':').map((p) => Number(p));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return Math.max(0.5, parts[0] * 60 + parts[1]);
  }
  return 0;
}

function formatSeconds(secs: number): string {
  const safe = Math.max(0, Math.floor(secs));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export function VoiceMessagePlayer({
  audioData,
  duration,
  isMe,
  onError,
}: VoiceMessagePlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [currentLabel, setCurrentLabel] = useState<string | null>(null);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);
  const [waveBars, setWaveBars] = useState<number[]>(() =>
    audioData && waveformCache.has(audioData)
      ? waveformCache.get(audioData)!
      : DEFAULT_WAVE_BARS
  );
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const resolvedDurationRef = useRef<number>(parseDurationLabel(duration));

  useEffect(() => {
    resolvedDurationRef.current = parseDurationLabel(duration);
  }, [duration]);

  useEffect(() => {
    if (!audioData) {
      setWaveBars(DEFAULT_WAVE_BARS);
      return;
    }
    if (waveformCache.has(audioData)) {
      setWaveBars(waveformCache.get(audioData)!);
      return;
    }
    let cancelled = false;
    void decodeWaveformBars(audioData).then((bars) => {
      if (!cancelled && bars) {
        setWaveBars(bars);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [audioData]);

  const stopRaf = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const pauseSelf = useCallback(() => {
    stopRaf();
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, [stopRaf]);

  useEffect(() => {
    return () => {
      stopRaf();
      if (activePauseHandler === pauseSelf) {
        activePauseHandler = null;
      }
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = '';
        audioRef.current = null;
      }
    };
  }, [audioData, pauseSelf, stopRaf]);

  const getEffectiveDuration = (audio: HTMLAudioElement): number => {
    if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
      resolvedDurationRef.current = audio.duration;
      return audio.duration;
    }
    return resolvedDurationRef.current || parseDurationLabel(duration) || 1;
  };

  const tick = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audio.paused) {
      stopRaf();
      return;
    }
    const dur = getEffectiveDuration(audio);
    const pct = Math.min(100, Math.max(0, (audio.currentTime / dur) * 100));
    setProgress(pct);
    setCurrentLabel(formatSeconds(audio.currentTime));
    rafRef.current = window.requestAnimationFrame(tick);
  }, [stopRaf]);

  const ensureAudio = (): HTMLAudioElement | null => {
    if (!audioData) return null;
    if (!audioRef.current) {
      const audio = new Audio(audioData);
      audio.preload = 'auto';

      audio.onloadedmetadata = () => {
        if (audio.duration === Infinity) {
          // Standard WebM MediaRecorder duration probe trick
          audio.currentTime = 1e6;
          const onFix = () => {
            audio.ontimeupdate = null;
            if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
              resolvedDurationRef.current = audio.duration;
            }
            audio.currentTime = 0;
          };
          audio.ontimeupdate = onFix;
        } else if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
          resolvedDurationRef.current = audio.duration;
        }
      };

      audio.onended = () => {
        stopRaf();
        if (activePauseHandler === pauseSelf) activePauseHandler = null;
        setIsPlaying(false);
        setProgress(0);
        setCurrentLabel(null);
      };

      audio.onerror = () => {
        stopRaf();
        if (activePauseHandler === pauseSelf) activePauseHandler = null;
        setIsPlaying(false);
        setProgress(0);
        setCurrentLabel(null);
        onError?.('Ses kaydı oynatılamadı.');
      };

      audioRef.current = audio;
    }
    audioRef.current.playbackRate = speed;
    return audioRef.current;
  };

  const cycleSpeed = () => {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const togglePlayback = async () => {
    const audio = ensureAudio();
    if (!audio) {
      onError?.('Bu mesajın ses verisi bulunamadı.');
      return;
    }

    if (isPlaying) {
      pauseSelf();
      if (activePauseHandler === pauseSelf) activePauseHandler = null;
      return;
    }

    if (activePauseHandler && activePauseHandler !== pauseSelf) {
      activePauseHandler();
    }
    activePauseHandler = pauseSelf;

    try {
      await audio.play();
      setIsPlaying(true);
      stopRaf();
      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      stopRaf();
      setIsPlaying(false);
      onError?.('Ses kaydı oynatılamadı. Cihaz ses ayarlarını kontrol et.');
    }
  };

  const handleSeek = (ratio: number) => {
    const audio = ensureAudio();
    if (!audio) return;
    const dur = getEffectiveDuration(audio);
    if (!Number.isFinite(dur) || dur <= 0) return;
    const clamped = Math.min(1, Math.max(0, ratio));
    audio.currentTime = clamped * dur;
    setProgress(clamped * 100);
    setCurrentLabel(formatSeconds(audio.currentTime));
  };

  return (
    <div className="flex items-center gap-3 py-0.5 min-w-[220px]">
      <button
        type="button"
        onClick={() => void togglePlayback()}
        aria-label={isPlaying ? 'Durdur' : 'Oynat'}
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-all cursor-pointer ${
          isMe
            ? 'bg-white/20 text-white hover:bg-white/30'
            : 'bg-primary text-white hover:bg-primary-hover'
        }`}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      <div
        role="slider"
        aria-label="Ses kaydı konumu"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
        tabIndex={0}
        onPointerDown={(e) => {
          const el = e.currentTarget;
          el.setPointerCapture?.(e.pointerId);
          const rect = el.getBoundingClientRect();
          if (rect.width > 0) {
            handleSeek((e.clientX - rect.left) / rect.width);
          }
        }}
        onPointerMove={(e) => {
          if (e.buttons !== 1 && e.pointerType === 'mouse') return;
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) return;
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width > 0) {
            handleSeek((e.clientX - rect.left) / rect.width);
          }
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            handleSeek(Math.min(1, progress / 100 + 0.05));
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            handleSeek(Math.max(0, progress / 100 - 0.05));
          }
        }}
        className="relative flex items-center gap-[3px] flex-1 h-8 cursor-pointer select-none touch-none"
      >
        {waveBars.map((h, i) => {
          const barStart = (i / waveBars.length) * 100;
          const barEnd = ((i + 1) / waveBars.length) * 100;
          const barFill =
            progress >= barEnd
              ? 100
              : progress <= barStart
                ? 0
                : ((progress - barStart) / (barEnd - barStart)) * 100;
          return (
            <span
              key={i}
              style={{ height: `${h}px` }}
              className={`relative flex-1 rounded-full overflow-hidden ${
                isMe ? 'bg-white/35' : 'bg-outline/50'
              }`}
            >
              <span
                style={{ width: `${barFill}%` }}
                className={`absolute inset-y-0 left-0 rounded-full ${
                  isMe ? 'bg-white' : 'bg-primary'
                }`}
              />
            </span>
          );
        })}
        {audioData && (isPlaying || progress > 0) && (
          <span
            aria-hidden="true"
            style={{ left: `calc(${Math.min(98, Math.max(2, progress))}% - 5px)` }}
            className={`absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full shadow-md pointer-events-none ${
              isMe ? 'bg-white' : 'bg-highlight-yellow'
            }`}
          />
        )}
      </div>

      <div className="flex flex-col items-end gap-0.5 shrink-0">
        <span className="text-[10px] font-medium tabular-nums opacity-90 min-w-[30px] text-right">
          {currentLabel || duration || (audioData ? '0:01' : 'Yok')}
        </span>
        {audioData && (
          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={`Oynatma hızı: ${speed}x`}
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums leading-none transition-colors cursor-pointer ${
              isMe
                ? 'bg-white/20 hover:bg-white/30 text-white'
                : 'bg-surface-container-high hover:bg-primary/20 text-white border border-outline-variant'
            }`}
          >
            {speed}x
          </button>
        )}
      </div>
    </div>
  );
}
