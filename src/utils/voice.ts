import { useCallback, useEffect, useRef, useState } from 'react';

export const MAX_VOICE_SECONDS = 30;
export const MAX_AUDIO_DATA_CHARS = 480000;

export interface RecordedVoiceResult {
  audioData: string;
  duration: string;
}

function pickSupportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/ogg;codecs=opus',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/webm',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Ses verisi dönüştürülemedi'));
      }
    };
    reader.onerror = () => reject(reader.error || new Error('Okuma hatası'));
    reader.readAsDataURL(blob);
  });
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(1, Math.round(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export function useVoiceRecorder(onError: (message: string) => void) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);

  const releaseResources = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      releaseResources();
    };
  }, [releaseResources]);

  const startRecording = useCallback(async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      onError('Bu tarayıcı ses kaydını desteklemiyor.');
      return;
    }
    try {
      let stream: MediaStream;
      try {
        // Disable aggressive echoCancellation/AGC which makes close-mic voice notes sound muffled or underwater
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: 1,
            sampleRate: 48000,
          },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });
      }
      const mimeType = pickSupportedMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, {
          ...(mimeType ? { mimeType } : {}),
          audioBitsPerSecond: 80000,
        });
      } catch {
        recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      }

      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];
      startedAtRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.start(250);
      setRecordingSeconds(0);
      setIsRecording(true);

      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
        setRecordingSeconds(Math.min(elapsed, MAX_VOICE_SECONDS));
        if (elapsed >= MAX_VOICE_SECONDS) {
          if (timerRef.current) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          if (recorderRef.current && recorderRef.current.state === 'recording') {
            try {
              recorderRef.current.stop();
            } catch {
              // ignore
            }
          }
        }
      }, 200);
    } catch {
      releaseResources();
      onError('Mikrofon izni verilmedi veya mikrofon bulunamadı.');
    }
  }, [onError, releaseResources]);

  const cancelRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    chunksRef.current = [];
    releaseResources();
    setIsRecording(false);
    setRecordingSeconds(0);
  }, [releaseResources]);

  const stopAndCapture = useCallback(async (): Promise<RecordedVoiceResult | null> => {
    const recorder = recorderRef.current;
    if (!recorder) {
      releaseResources();
      setIsRecording(false);
      return null;
    }

    const elapsedSecs = Math.max(
      1,
      Math.min(MAX_VOICE_SECONDS, Math.round((Date.now() - startedAtRef.current) / 1000))
    );

    const blob = await new Promise<Blob>((resolve) => {
      if (recorder.state === 'inactive') {
        resolve(new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' }));
        return;
      }
      recorder.onstop = () => {
        resolve(new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' }));
      };
      try {
        recorder.stop();
      } catch {
        resolve(new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' }));
      }
    });

    chunksRef.current = [];
    releaseResources();
    setIsRecording(false);
    setRecordingSeconds(0);

    if (blob.size < 200) {
      onError('Ses kaydı çok kısa oldu, tekrar dene.');
      return null;
    }

    try {
      const audioData = await blobToDataUrl(blob);
      if (audioData.length > MAX_AUDIO_DATA_CHARS) {
        onError('Ses kaydı boyutu sınırı aştı (daha kısa kaydetmeyi dene).');
        return null;
      }
      return {
        audioData,
        duration: formatDuration(elapsedSecs),
      };
    } catch {
      onError('Ses kaydı işlenemedi.');
      return null;
    }
  }, [onError, releaseResources]);

  return {
    isRecording,
    recordingSeconds,
    startRecording,
    cancelRecording,
    stopAndCapture,
  };
}
