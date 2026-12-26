type AudioContextConstructor = typeof AudioContext;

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

/**
 * Plays a warm, modern ascending glass-chime ringtone in a smooth loop
 * for incoming calls. Works fully offline via Web Audio API.
 */
export function startIncomingRingtone(): RingHandle {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) {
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
        filter.frequency.value = 2600;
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

    // Fundamental warm sine
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startAt);

    // Soft harmonic shimmer (triangle one octave higher)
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

    // Melodic Cmaj7/Am9 bell motif (clean, recognizable, warm)
    const notes: [number, number, number, number][] = [
      // [freq Hz, offset s, duration s, gain]
      [523.25, 0.0, 0.34, 0.62],  // C5
      [659.25, 0.14, 0.36, 0.68], // E5
      [783.99, 0.28, 0.38, 0.72], // G5
      [987.77, 0.42, 0.48, 0.66], // B5
      [783.99, 0.74, 0.30, 0.48], // G5 (soft echo)
      [659.25, 0.88, 0.46, 0.56], // E5 (resolve)
    ];

    for (const [freq, offset, dur, gain] of notes) {
      playNote(audioCtx, master, freq, offset, dur, gain);
    }

    try {
      navigator.vibrate?.([220, 120, 220]);
    } catch {
      // Ignore unsupported vibrate
    }
  };

  // Unlock automatically on first user gesture if browser blocked autoplay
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

      // Soft modern European-style dual tone (425 Hz + quiet fifth shimmer)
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
