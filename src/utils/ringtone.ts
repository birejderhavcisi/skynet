import type { RingtoneId } from '../types';

type AudioContextConstructor = typeof AudioContext;

export interface RingtoneOption {
  id: RingtoneId;
  label: string;
  description: string;
}

export const RINGTONE_OPTIONS: RingtoneOption[] = [
  { id: 'melody', label: 'SkyNet Melodi', description: 'Sıcak yükselen çan melodisi' },
  { id: 'crystal', label: 'Kristal Çan', description: 'Hafif parlak akor serisi' },
  { id: 'classic', label: 'Klasik Yumuşak', description: 'Dingin çift tonlu zil' },
];

const RINGTONE_STORAGE_KEY = 'skynet_ringtone_id';
const CALL_SOUND_STORAGE_KEY = 'skynet_call_sound_enabled';

export function getSavedRingtoneId(): RingtoneId {
  if (typeof window === 'undefined') return 'melody';
  try {
    const raw = window.localStorage.getItem(RINGTONE_STORAGE_KEY);
    if (raw === 'melody' || raw === 'crystal' || raw === 'classic') return raw;
  } catch {
    // ignore storage errors
  }
  return 'melody';
}

export function saveRingtoneId(id: RingtoneId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RINGTONE_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

export function isCallSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(CALL_SOUND_STORAGE_KEY);
    if (raw === 'false') return false;
  } catch {
    // ignore storage errors
  }
  return true;
}

export function setCallSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CALL_SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore storage errors
  }
}

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') return null;
  return (
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext ||
    null
  );
}

interface RingHandle {
  stop: () => void;
}

function getNotesForRingtone(id: RingtoneId): [number, number, number, number][] {
  switch (id) {
    case 'crystal':
      return [
        [783.99, 0.0, 0.28, 0.52],  // G5
        [1046.5, 0.12, 0.30, 0.56], // C6
        [1318.5, 0.24, 0.38, 0.52], // E6
        [1174.66, 0.50, 0.32, 0.44], // D6
        [1046.5, 0.66, 0.46, 0.5],  // C6
      ];
    case 'classic':
      return [
        [440.0, 0.0, 0.42, 0.56],  // A4
        [554.37, 0.0, 0.42, 0.34], // C#5
        [440.0, 0.54, 0.46, 0.56], // A4
        [554.37, 0.54, 0.46, 0.34], // C#5
      ];
    case 'melody':
    default:
      return [
        [523.25, 0.0, 0.34, 0.62],  // C5
        [659.25, 0.14, 0.36, 0.68], // E5
        [783.99, 0.28, 0.38, 0.72], // G5
        [987.77, 0.42, 0.48, 0.66], // B5
        [783.99, 0.74, 0.30, 0.48], // G5
        [659.25, 0.88, 0.46, 0.56], // E5
      ];
  }
}

/**
 * Plays a single preview phrase of the chosen ringtone.
 */
export function previewRingtone(id: RingtoneId): void {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = id === 'crystal' ? 3600 : 2600;
    filter.Q.value = 0.8;

    const master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(filter);
    filter.connect(ctx.destination);

    const notes = getNotesForRingtone(id);
    for (const [freq, offset, dur, peakGain] of notes) {
      const startAt = ctx.currentTime + offset;
      const stopAt = startAt + dur + 0.08;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);

      const shimmer = ctx.createOscillator();
      shimmer.type = 'triangle';
      shimmer.frequency.setValueAtTime(freq * 2, startAt);

      const noteGain = ctx.createGain();
      noteGain.gain.setValueAtTime(0.0001, startAt);
      noteGain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.018);
      noteGain.gain.exponentialRampToValueAtTime(peakGain * 0.42, startAt + dur * 0.45);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

      const shimmerGain = ctx.createGain();
      shimmerGain.gain.setValueAtTime(0.0001, startAt);
      shimmerGain.gain.exponentialRampToValueAtTime(peakGain * 0.16, startAt + 0.015);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur * 0.65);

      osc.connect(noteGain);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(noteGain);
      noteGain.connect(master);

      osc.start(startAt);
      shimmer.start(startAt);
      osc.stop(stopAt + 0.02);
      shimmer.stop(stopAt + 0.02);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1800);
  } catch {
    // ignore autoplay restriction
  }
}

/**
 * Plays a warm, modern looping ringtone for incoming calls.
 * Respects ringtone selection and call-sound mute preference.
 */
export function startIncomingRingtone(
  ringtoneId?: RingtoneId,
  enabled?: boolean
): RingHandle {
  const soundEnabled = enabled ?? isCallSoundEnabled();
  const chosenId = ringtoneId ?? getSavedRingtoneId();
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx || !soundEnabled) {
    return { stop: () => {} };
  }

  let stopped = false;
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let intervalId: number | null = null;
  let activeNodes: AudioNode[] = [];

  const ensureContext = (): AudioContext | null => {
    if (stopped) return null;
    try {
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = chosenId === 'crystal' ? 3600 : 2600;
        filter.Q.value = 0.8;

        master = ctx.createGain();
        master.gain.value = 0.34;
        master.connect(filter);
        filter.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      return ctx;
    } catch {
      return null;
    }
  };

  const playNote = (
    audioCtx: AudioContext,
    dest: AudioNode,
    freq: number,
    startOffset: number,
    duration: number,
    peakGain: number
  ) => {
    const startAt = audioCtx.currentTime + startOffset;
    const stopAt = startAt + duration + 0.08;

    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startAt);

    const shimmer = audioCtx.createOscillator();
    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(freq * 2, startAt);

    const noteGain = audioCtx.createGain();
    noteGain.gain.setValueAtTime(0.0001, startAt);
    noteGain.gain.exponentialRampToValueAtTime(peakGain, startAt + 0.018);
    noteGain.gain.exponentialRampToValueAtTime(peakGain * 0.42, startAt + duration * 0.45);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

    const shimmerGain = audioCtx.createGain();
    shimmerGain.gain.setValueAtTime(0.0001, startAt);
    shimmerGain.gain.exponentialRampToValueAtTime(peakGain * 0.16, startAt + 0.015);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration * 0.65);

    osc.connect(noteGain);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(noteGain);
    noteGain.connect(dest);

    osc.start(startAt);
    shimmer.start(startAt);
    osc.stop(stopAt + 0.02);
    shimmer.stop(stopAt + 0.02);

    activeNodes.push(osc, shimmer, noteGain, shimmerGain);
    osc.onended = () => {
      activeNodes = activeNodes.filter((n) => n !== osc && n !== shimmer && n !== noteGain && n !== shimmerGain);
    };
  };

  const playPhrase = () => {
    if (stopped) return;
    const audioCtx = ensureContext();
    if (!audioCtx || !master) return;

    const notes = getNotesForRingtone(chosenId);
    for (const [freq, offset, dur, gain] of notes) {
      playNote(audioCtx, master, freq, offset, dur, gain);
    }

    try {
      navigator.vibrate?.([220, 120, 220]);
    } catch {
      // Ignore unsupported vibrate
    }
  };

  const unlock = () => {
    if (stopped) return;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        if (!stopped) playPhrase();
      }).catch(() => {});
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });

  playPhrase();
  intervalId = window.setInterval(playPhrase, 2800);

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      if (master && ctx && ctx.state !== 'closed') {
        try {
          master.gain.cancelScheduledValues(ctx.currentTime);
          master.gain.setValueAtTime(0.0001, ctx.currentTime);
        } catch {
          // ignore
        }
      }
      activeNodes.forEach((node) => {
        try {
          if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
            (node as OscillatorNode).stop();
          }
          node.disconnect();
        } catch {
          // ignore already stopped nodes
        }
      });
      activeNodes = [];
      if (ctx) {
        const closing = ctx;
        ctx = null;
        master = null;
        void closing.close().catch(() => {});
      }
    },
  };
}

/**
 * Plays a gentle dual-tone ringback sound while an outgoing call is ringing.
 */
export function startOutgoingRingback(): RingHandle {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
    return { stop: () => {} };
  }

  let stopped = false;
  let ctx: AudioContext | null = null;
  let intervalId: number | null = null;

  const playTone = () => {
    if (stopped) return;
    try {
      if (!ctx || ctx.state === 'closed') {
        ctx = new AudioCtx();
      }
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.06);
      gain.gain.setValueAtTime(0.08, now + 0.92);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

      const oscA = ctx.createOscillator();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(425, now);

      const oscB = ctx.createOscillator();
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(637.5, now);

      const subGain = ctx.createGain();
      subGain.gain.value = 0.25;

      oscA.connect(gain);
      oscB.connect(subGain);
      subGain.connect(gain);
      gain.connect(ctx.destination);

      oscA.start(now);
      oscB.start(now);
      oscA.stop(now + 1.08);
      oscB.stop(now + 1.08);
    } catch {
      // Ignore autoplay restrictions
    }
  };

  playTone();
  intervalId = window.setInterval(playTone, 3600);

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
      if (ctx) {
        const closing = ctx;
        ctx = null;
        void closing.close().catch(() => {});
      }
    },
  };
}
