import { useEffect, useRef, useState } from 'react';
import {
  Check,
  MessageCircle,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Video,
  VideoOff,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { ChatMessage, ContactProfile, ProfileState } from '../types';
import { SafeImage } from '../components/SkyNetLogo';
import { classifyCallQuality, type CallQualityLevel } from '../utils/chatLogic';
import {
  ICE_SERVERS,
  addCallCandidateDoc,
  createCallSessionDoc,
  getCallSessionDoc,
  subscribeCallCandidates,
  subscribeCallSession,
  updateCallSessionDoc,
  type CallSdpPayload,
} from '../lib/callSignaling';
import { startOutgoingRingback } from '../utils/ringtone';

export interface CallEndMeta {
  callId: string | null;
  mode: 'audio' | 'video';
  outcome: 'ended' | 'missed' | 'declined' | 'failed';
  durationSeconds: number;
  shouldLog: boolean;
}

interface CallViewProps {
  mode: 'audio' | 'video';
  contact: ContactProfile;
  selfProfile: ProfileState;
  selfUid?: string | null;
  callId?: string | null;
  isCaller?: boolean;
  initialOffer?: CallSdpPayload | null;
  onEndCall: (reason?: string, meta?: CallEndMeta) => void;
  onShowToast: (msg: string) => void;
  messages?: ChatMessage[];
  onSendMessage?: (text: string) => void;
}

type CallStatus = 'connecting' | 'ringing' | 'active' | 'ended';

export function CallView({
  mode,
  contact,
  selfProfile,
  selfUid,
  callId: propCallId,
  isCaller = true,
  initialOffer,
  onEndCall,
  onShowToast,
  messages = [],
  onSendMessage,
}: CallViewProps) {
  const [seconds, setSeconds] = useState(0);
  const [callStatus, setCallStatus] = useState<CallStatus>(
    isCaller ? 'ringing' : 'connecting'
  );
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(true);
  const [outputRouteMode, setOutputRouteMode] = useState<'speaker' | 'earpiece' | 'muted'>('speaker');
  const [videoEnabled, setVideoEnabled] = useState(mode === 'video');
  const [remoteVideoEnabled, setRemoteVideoEnabled] = useState(mode === 'video');
  const [pipSwapped, setPipSwapped] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [hasRemoteVideo, setHasRemoteVideo] = useState(false);
  const [hasLocalVideo, setHasLocalVideo] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [screenSharing, setScreenSharing] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [qualityLevel, setQualityLevel] = useState<CallQualityLevel>('good');
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>('');
  const [selectedSpeakerId, setSelectedSpeakerId] = useState<string>('');
  const selectedSpeakerIdRef = useRef<string>('');
  selectedSpeakerIdRef.current = selectedSpeakerId;
  const sinkSupported =
    typeof HTMLMediaElement !== 'undefined' &&
    typeof (HTMLMediaElement.prototype as HTMLMediaElement & { setSinkId?: unknown }).setSinkId ===
      'function';
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const iceRestartAttemptsRef = useRef(0);
  const manualReconnectRef = useRef<(() => Promise<boolean>) | null>(null);
  const prevPacketsRef = useRef<{ received: number; lost: number }>({ received: 0, lost: 0 });

  useEffect(() => {
    if (chatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatOpen, messages.length]);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const savedCameraTrackRef = useRef<MediaStreamTrack | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioBoostCtxRef = useRef<AudioContext | null>(null);
  const audioBoostGainRef = useRef<GainNode | null>(null);
  const audioBoostSourceIdRef = useRef<string | null>(null);
  const isMobileRef = useRef<boolean>(
    typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
  );
  const earpieceFallbackNotifiedRef = useRef(false);
  const activeCallIdRef = useRef<string | null>(propCallId ?? null);
  const callDocCreatedRef = useRef(!isCaller && Boolean(propCallId));
  const localIceQueueRef = useRef<RTCIceCandidateInit[]>([]);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const remoteDescSetRef = useRef(false);
  const lastHandledOfferRef = useRef<string | null>(null);
  const lastHandledAnswerRef = useRef<string | null>(null);
  const endingRef = useRef(false);
  const iceRestartedRef = useRef(false);
  const disconnectTimerRef = useRef<number | null>(null);

  // Snapshot non-identity props in refs so presence/avatar updates NEVER tear down an active call
  const secondsRef = useRef(0);
  secondsRef.current = seconds;
  const callStatusRef = useRef<CallStatus>(callStatus);
  callStatusRef.current = callStatus;
  const contactRef = useRef(contact);
  contactRef.current = contact;
  const selfProfileRef = useRef(selfProfile);
  selfProfileRef.current = selfProfile;
  const initialOfferRef = useRef(initialOffer ?? null);
  const speakerRef = useRef(speaker);
  speakerRef.current = speaker;
  const videoEnabledRef = useRef(videoEnabled);
  videoEnabledRef.current = videoEnabled;
  const onEndCallRef = useRef(onEndCall);
  onEndCallRef.current = onEndCall;
  const onShowToastRef = useRef(onShowToast);
  onShowToastRef.current = onShowToast;

  const sendMetaState = (payload: { videoEnabled?: boolean }) => {
    const ch = dataChannelRef.current;
    if (ch && ch.readyState === 'open') {
      try {
        ch.send(JSON.stringify(payload));
      } catch {
        // ignore closed channel
      }
    }
  };

  const endCallLocally = (
    reason: string,
    shouldSignalEnded = false,
    outcomeOverride?: CallEndMeta['outcome']
  ) => {
    if (endingRef.current) return;
    endingRef.current = true;
    if (disconnectTimerRef.current) {
      window.clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
    const cid = activeCallIdRef.current;
    const duration = secondsRef.current;
    const outcome: CallEndMeta['outcome'] =
      outcomeOverride ??
      (shouldSignalEnded && isCaller && callStatusRef.current !== 'active' && duration === 0
        ? 'missed'
        : 'ended');
    if (shouldSignalEnded && cid && callDocCreatedRef.current) {
      const remoteStatus = outcome === 'missed' ? 'missed' : 'ended';
      void updateCallSessionDoc(cid, { status: remoteStatus }).catch((err) => {
        console.warn('End call update warning:', err);
      });
    }
    setCallStatus('ended');
    onEndCallRef.current(reason, {
      callId: cid,
      mode,
      outcome,
      durationSeconds: duration,
      shouldLog: Boolean(cid && callDocCreatedRef.current && shouldSignalEnded),
    });
  };

  const findAudioOutputDevices = async (): Promise<{
    speakerId?: string;
    earpieceId?: string;
  }> => {
    if (!navigator.mediaDevices?.enumerateDevices) return {};
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId);
      const speakerDev =
        outputs.find((d) => /speaker|hoparl|loud|built-in speaker|main/i.test(d.label)) ||
        outputs.find((d) => d.deviceId === 'default');
      const earpieceDev = outputs.find((d) =>
        /earpiece|handset|receiver|ahize|phone/i.test(d.label)
      );
      return {
        speakerId: speakerDev?.deviceId,
        earpieceId: earpieceDev?.deviceId,
      };
    } catch {
      return {};
    }
  };

  const applyAudioRouting = (wantSpeaker: boolean, fromUserGesture = false) => {
    const stream = remoteStreamRef.current;
    const audioEl = remoteAudioRef.current as
      | (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> })
      | null;
    if (!audioEl) return;
    if (stream && audioEl.srcObject !== stream) {
      audioEl.srcObject = stream;
    }

    const canSetSink = typeof audioEl.setSinkId === 'function';

    // Switching to earpiece / off
    if (!wantSpeaker) {
      if (audioBoostGainRef.current) {
        audioBoostGainRef.current.gain.value = 0;
      }
      if (!canSetSink) {
        audioEl.muted = true;
        setOutputRouteMode('muted');
        if (fromUserGesture && !earpieceFallbackNotifiedRef.current) {
          earpieceFallbackNotifiedRef.current = true;
          onShowToastRef.current('Tarayıcı ahize geçişini kısıtlıyor; ses kapatıldı.');
        }
        return;
      }
      void findAudioOutputDevices().then(async ({ earpieceId }) => {
        if (speakerRef.current) return;
        if (earpieceId) {
          try {
            await audioEl.setSinkId!(earpieceId);
            audioEl.volume = 1;
            audioEl.muted = false;
            await audioEl.play().catch(() => {});
            setOutputRouteMode('earpiece');
            setAudioBlocked(false);
            if (fromUserGesture) onShowToastRef.current('Ahize moduna geçildi');
            return;
          } catch {
            // Fall through to mute if browser refuses sink switching
          }
        }
        audioEl.muted = true;
        setOutputRouteMode('muted');
        if (fromUserGesture && !earpieceFallbackNotifiedRef.current) {
          earpieceFallbackNotifiedRef.current = true;
          onShowToastRef.current('Tarayıcı ahize geçişini kısıtlıyor; ses kapatıldı.');
        }
      });
      return;
    }

    // Switching to loudspeaker / on — invoke play/resume synchronously inside user gesture first!
    const audioTrack = stream?.getAudioTracks()[0];
    // On mobile browsers, Web Audio API createMediaStreamSource often hijacks the OS audio session
    // and traps video-call peer voice in the earpiece (and bypasses <audio>.setSinkId).
    // Play directly via <audio> on mobile so the OS loudspeaker & setSinkId behave properly.
    const useDesktopBoost = !isMobileRef.current && Boolean(stream && audioTrack);

    if (useDesktopBoost && stream && audioTrack) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          if (!audioBoostCtxRef.current || audioBoostCtxRef.current.state === 'closed') {
            audioBoostCtxRef.current = new AudioCtx();
            audioBoostSourceIdRef.current = null;
          }
          const ctx = audioBoostCtxRef.current as AudioContext & {
            setSinkId?: (id: string) => Promise<void>;
          };
          if (audioBoostSourceIdRef.current !== audioTrack.id) {
            const source = ctx.createMediaStreamSource(stream);
            const gain = ctx.createGain();
            gain.gain.value = 2.0;
            const compressor = ctx.createDynamicsCompressor();
            compressor.threshold.value = -24;
            compressor.knee.value = 18;
            compressor.ratio.value = 4;
            compressor.attack.value = 0.005;
            compressor.release.value = 0.15;
            source.connect(gain);
            gain.connect(compressor);
            compressor.connect(ctx.destination);
            audioBoostGainRef.current = gain;
            audioBoostSourceIdRef.current = audioTrack.id;
          } else if (audioBoostGainRef.current) {
            audioBoostGainRef.current.gain.value = 2.0;
          }
          if (canSetSink || typeof ctx.setSinkId === 'function') {
            void findAudioOutputDevices().then(({ speakerId }) => {
              const targetId = selectedSpeakerIdRef.current || speakerId;
              if (!targetId) return;
              if (typeof ctx.setSinkId === 'function') {
                void ctx.setSinkId(targetId).catch(() => {});
              }
              if (canSetSink) {
                void audioEl.setSinkId!(targetId).catch(() => {});
              }
            });
          }
          if (ctx.state === 'suspended') {
            void ctx.resume().then(() => {
              if (ctx.state === 'running' && speakerRef.current) {
                audioEl.muted = true;
                setAudioBlocked(false);
                setOutputRouteMode('speaker');
              }
            }).catch(() => {});
          }
          if (ctx.state === 'running') {
            audioEl.muted = true;
            setOutputRouteMode('speaker');
            setAudioBlocked(false);
            return;
          }
        }
      } catch {
        // Fallback to plain HTML audio element below
      }
    } else if (audioBoostGainRef.current) {
      audioBoostGainRef.current.gain.value = 0;
    }

    // Play immediately inside the click gesture before awaiting enumerateDevices()
    audioEl.volume = 1;
    audioEl.muted = false;
    setOutputRouteMode('speaker');
    void audioEl
      .play()
      .then(() => {
        setAudioBlocked(false);
      })
      .catch(() => {
        setAudioBlocked(true);
      });

    if (canSetSink) {
      void findAudioOutputDevices().then(({ speakerId }) => {
        const targetId = selectedSpeakerIdRef.current || speakerId;
        if (targetId && speakerRef.current) {
          void audioEl.setSinkId!(targetId).catch(() => {});
        }
      });
    }
  };

  const tryPlayRemoteAudio = (fromUserGesture = false) => {
    applyAudioRouting(speakerRef.current, fromUserGesture);
  };

  const toggleSpeaker = () => {
    const nextSpeaker = !speakerRef.current;
    speakerRef.current = nextSpeaker;
    setSpeaker(nextSpeaker);
    applyAudioRouting(nextSpeaker, true);
  };

  const refreshAudioDevices = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === 'audioinput' && d.deviceId);
      const outputs = devices.filter((d) => d.kind === 'audiooutput' && d.deviceId);
      setAudioInputs(inputs);
      setAudioOutputs(outputs);
      const currentMicId = localStreamRef.current?.getAudioTracks()[0]?.getSettings?.().deviceId;
      if (currentMicId) {
        setSelectedMicId(currentMicId);
      } else if (!selectedMicId && inputs[0]?.deviceId) {
        setSelectedMicId(inputs[0].deviceId);
      }
      if (!selectedSpeakerId && outputs[0]?.deviceId) {
        setSelectedSpeakerId(outputs[0].deviceId);
      }
    } catch {
      // ignore enumeration errors
    }
  };

  useEffect(() => {
    if (!devicesOpen) return;
    void refreshAudioDevices();
    const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    if (!md?.addEventListener) return;
    const onDeviceChange = () => {
      void refreshAudioDevices();
    };
    md.addEventListener('devicechange', onDeviceChange);
    return () => {
      md.removeEventListener('devicechange', onDeviceChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devicesOpen]);

  const switchMicrophone = async (deviceId: string) => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onShowToast('Tarayıcı mikrofon seçimini desteklemiyor.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { deviceId: { exact: deviceId } },
      });
      const newTrack = stream.getAudioTracks()[0];
      if (!newTrack) {
        stream.getTracks().forEach((t) => t.stop());
        onShowToast('Seçilen mikrofon kullanılamıyor.');
        return;
      }
      newTrack.enabled = !muted;
      const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === 'audio');
      if (sender) {
        await sender.replaceTrack(newTrack);
      }
      const localStream = localStreamRef.current;
      if (localStream) {
        localStream.getAudioTracks().forEach((t) => {
          localStream.removeTrack(t);
          t.stop();
        });
        localStream.addTrack(newTrack);
      }
      setSelectedMicId(deviceId);
      onShowToast('Mikrofon değiştirildi');
    } catch {
      onShowToast('Mikrofon değiştirilemedi.');
    }
  };

  const switchSpeaker = async (deviceId: string) => {
    const audioEl = remoteAudioRef.current as
      | (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> })
      | null;
    const ctx = audioBoostCtxRef.current as
      | (AudioContext & { setSinkId?: (id: string) => Promise<void> })
      | null;
    const canAudioSink = Boolean(audioEl && typeof audioEl.setSinkId === 'function');
    const canCtxSink = Boolean(ctx && typeof ctx.setSinkId === 'function');
    if (!canAudioSink && !canCtxSink) {
      onShowToast('Bu tarayıcı ses çıkışı seçimini desteklemiyor.');
      return;
    }
    try {
      if (canAudioSink && audioEl) {
        await audioEl.setSinkId!(deviceId);
      }
      if (canCtxSink && ctx) {
        await ctx.setSinkId!(deviceId).catch(() => {});
      }
      setSelectedSpeakerId(deviceId);
      selectedSpeakerIdRef.current = deviceId;
      if (!speakerRef.current) {
        speakerRef.current = true;
        setSpeaker(true);
        if (audioEl) audioEl.muted = false;
        setOutputRouteMode('speaker');
      }
      onShowToast('Ses çıkışı değiştirildi');
    } catch {
      onShowToast('Ses çıkışı değiştirilemedi.');
    }
  };

  useEffect(() => {
    if (callStatus !== 'active') return;
    const timer = window.setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [callStatus]);

  // Mark unanswered outgoing calls as missed after 45 seconds
  useEffect(() => {
    if (!isCaller || callStatus !== 'ringing') return;
    const timeout = window.setTimeout(() => {
      if (endingRef.current) return;
      endingRef.current = true;
      const cid = activeCallIdRef.current;
      if (cid && callDocCreatedRef.current) {
        void updateCallSessionDoc(cid, { status: 'missed' }).catch(() => {});
      }
      setCallStatus('ended');
      onEndCallRef.current('Cevapsız arama', {
        callId: cid,
        mode,
        outcome: 'missed',
        durationSeconds: 0,
        shouldLog: Boolean(cid && callDocCreatedRef.current),
      });
    }, 45000);
    return () => window.clearTimeout(timeout);
  }, [isCaller, callStatus, mode]);

  // Play soft outgoing ringback tone while waiting for the peer to answer
  useEffect(() => {
    if (!isCaller || callStatus !== 'ringing') return;
    const handle = startOutgoingRingback();
    return () => {
      handle.stop();
    };
  }, [isCaller, callStatus]);

  // Ensure video element stays muted so only remoteAudioRef / output sink carries voice
  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = true;
    }
  }, [speaker]);

  // Keep video element srcObject synchronized when toggling videoEnabled, remoteVideoEnabled, or PiP swap
  useEffect(() => {
    if (remoteVideoRef.current && remoteStreamRef.current) {
      if (remoteVideoRef.current.srcObject !== remoteStreamRef.current) {
        remoteVideoRef.current.srcObject = remoteStreamRef.current;
      }
      remoteVideoRef.current.muted = true;
      void remoteVideoRef.current.play().catch(() => {});
    }
    if (localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      void localVideoRef.current.play().catch(() => {});
    }
  }, [videoEnabled, remoteVideoEnabled, hasRemoteVideo, hasLocalVideo, pipSwapped]);

  useEffect(() => {
    let cancelled = false;
    let statsTimer: number | null = null;
    let unsubSession: (() => void) | null = null;
    let unsubCandidates: (() => void) | null = null;

    const cleanupMedia = () => {
      if (disconnectTimerRef.current) {
        window.clearTimeout(disconnectTimerRef.current);
        disconnectTimerRef.current = null;
      }
      if (unsubSession) {
        unsubSession();
        unsubSession = null;
      }
      if (unsubCandidates) {
        unsubCandidates();
        unsubCandidates = null;
      }
      if (dataChannelRef.current) {
        dataChannelRef.current.onmessage = null;
        dataChannelRef.current.onopen = null;
        try {
          dataChannelRef.current.close();
        } catch {
          // ignore
        }
        dataChannelRef.current = null;
      }
      if (audioBoostCtxRef.current) {
        void audioBoostCtxRef.current.close().catch(() => {});
        audioBoostCtxRef.current = null;
        audioBoostGainRef.current = null;
        audioBoostSourceIdRef.current = null;
      }
      if (pcRef.current) {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.ondatachannel = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.close();
        pcRef.current = null;
      }
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
        screenTrackRef.current = null;
      }
      if (savedCameraTrackRef.current) {
        savedCameraTrackRef.current.stop();
        savedCameraTrackRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      remoteStreamRef.current = null;
      remoteDescSetRef.current = false;
      lastHandledOfferRef.current = null;
      lastHandledAnswerRef.current = null;
      pendingIceRef.current = [];
      localIceQueueRef.current = [];
    };

    const handlePageHide = () => {
      const cid = activeCallIdRef.current;
      if (cid && callDocCreatedRef.current && !endingRef.current) {
        endingRef.current = true;
        void updateCallSessionDoc(cid, { status: 'ended' }).catch(() => {});
      }
    };
    window.addEventListener('pagehide', handlePageHide);

    const flushPendingRemoteCandidates = async (pc: RTCPeerConnection) => {
      while (pendingIceRef.current.length > 0) {
        const candidate = pendingIceRef.current.shift();
        if (!candidate) continue;
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // ignore stale candidate
        }
      }
    };

    const flushQueuedLocalCandidates = async (cid: string, uid: string) => {
      while (localIceQueueRef.current.length > 0) {
        const cand = localIceQueueRef.current.shift();
        if (!cand) continue;
        void addCallCandidateDoc(cid, uid, cand).catch(() => {});
      }
    };

    const setupCall = async () => {
      if (!selfUid) {
        setMediaNotice('Gerçek zamanlı arama için giriş yapmalısın.');
        return;
      }

      if (typeof RTCPeerConnection === 'undefined') {
        setMediaNotice('Bu tarayıcı WebRTC aramalarını desteklemiyor.');
        return;
      }

      let stream: MediaStream | null = null;
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video:
              mode === 'video'
                ? {
                    facingMode: 'user',
                    width: { ideal: 640 },
                    height: { ideal: 480 },
                  }
                : false,
          });
        } catch {
          if (mode === 'video') {
            try {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
                video: false,
              });
              setMediaNotice('Kamera açılamadı, sesli olarak devam ediliyor.');
              setVideoEnabled(false);
            } catch {
              setMediaNotice('Mikrofon/kamera izni alınamadı. Sesin karşıya gitmeyebilir.');
            }
          } else {
            setMediaNotice('Mikrofon izni alınamadı. Sesin karşıya gitmeyebilir.');
          }
        }
      } else {
        setMediaNotice('Tarayıcı medya cihazlarını desteklemiyor.');
      }

      if (cancelled || endingRef.current) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      if (stream) {
        stream.getAudioTracks().forEach((t) => {
          t.enabled = true;
        });
        localStreamRef.current = stream;
        if (stream.getVideoTracks().length > 0) {
          setHasLocalVideo(true);
        }
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      pcRef.current = pc;

      const wireDataChannel = (ch: RTCDataChannel) => {
        dataChannelRef.current = ch;
        ch.onopen = () => {
          sendMetaState({ videoEnabled: videoEnabledRef.current });
        };
        ch.onmessage = (evt) => {
          if (typeof evt.data !== 'string') return;
          try {
            const parsed = JSON.parse(evt.data) as { videoEnabled?: boolean };
            if (typeof parsed.videoEnabled === 'boolean') {
              setRemoteVideoEnabled(parsed.videoEnabled);
            }
          } catch {
            // ignore malformed meta payload
          }
        };
      };

      if (isCaller) {
        try {
          wireDataChannel(pc.createDataChannel('call-meta'));
        } catch {
          // ignore unsupported datachannel
        }
      } else {
        pc.ondatachannel = (event) => {
          if (event.channel?.label === 'call-meta') {
            wireDataChannel(event.channel);
          }
        };
      }

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        remoteVideoRef.current.muted = true;
      }
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = remoteStream;
        remoteAudioRef.current.volume = 1;
        remoteAudioRef.current.muted = !speakerRef.current;
      }

      // Attach captured local tracks; add recvonly transceivers if mic/cam missing so remote media still arrives
      const localAudioTracks = stream?.getAudioTracks() ?? [];
      const localVideoTracks = stream?.getVideoTracks() ?? [];
      if (stream) {
        stream.getTracks().forEach((track) => {
          pc.addTrack(track, stream!);
        });
      }
      if (localAudioTracks.length === 0) {
        try {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        } catch {
          // ignore unsupported transceiver
        }
      }
      if (mode === 'video' && localVideoTracks.length === 0) {
        try {
          pc.addTransceiver('video', { direction: 'recvonly' });
        } catch {
          // ignore unsupported transceiver
        }
      }

      pc.ontrack = (event) => {
        if (cancelled) return;
        const incoming = event.streams[0];
        const tracksToInspect: MediaStreamTrack[] = [];
        if (incoming) {
          incoming.getTracks().forEach((t) => {
            if (!remoteStream.getTracks().some((existing) => existing.id === t.id)) {
              remoteStream.addTrack(t);
              tracksToInspect.push(t);
            }
          });
        } else if (event.track) {
          if (!remoteStream.getTracks().some((existing) => existing.id === event.track.id)) {
            remoteStream.addTrack(event.track);
            tracksToInspect.push(event.track);
          }
        }
        tracksToInspect.forEach((track) => {
          if (track.kind === 'video') {
            track.onmute = () => {
              if (!cancelled) setHasRemoteVideo(false);
            };
            track.onunmute = () => {
              if (!cancelled) {
                setHasRemoteVideo(true);
                setRemoteVideoEnabled(true);
              }
            };
            track.onended = () => {
              if (!cancelled) setHasRemoteVideo(false);
            };
          }
        });
        if (remoteStream.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted)) {
          setHasRemoteVideo(true);
        }
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = remoteStream;
          remoteVideoRef.current.muted = true;
          void remoteVideoRef.current.play().catch(() => {});
        }
        tryPlayRemoteAudio();
        setCallStatus('active');
      };

      const MAX_ICE_RESTARTS = 3;
      const triggerIceRestart = async (force = false) => {
        const cid = activeCallIdRef.current;
        if (!cid || !callDocCreatedRef.current || cancelled || endingRef.current) {
          return false;
        }
        if (!isCaller) {
          setIsReconnecting(true);
          return false;
        }
        if (!force && iceRestartAttemptsRef.current >= MAX_ICE_RESTARTS) {
          return false;
        }
        iceRestartAttemptsRef.current = force ? 1 : iceRestartAttemptsRef.current + 1;
        iceRestartedRef.current = true;
        setIsReconnecting(true);
        setReconnectAttempt(iceRestartAttemptsRef.current);
        try {
          const restartedOffer = await pc.createOffer({
            iceRestart: true,
            offerToReceiveAudio: true,
            offerToReceiveVideo: mode === 'video',
          });
          await pc.setLocalDescription(restartedOffer);
          if (restartedOffer.sdp && !cancelled && !endingRef.current) {
            await updateCallSessionDoc(cid, {
              offer: { type: 'offer', sdp: restartedOffer.sdp },
            });
          }
          return true;
        } catch {
          return false;
        }
      };

      manualReconnectRef.current = () => triggerIceRestart(true);

      const scheduleDisconnectFallback = () => {
        if (disconnectTimerRef.current) return;
        setIsReconnecting(true);
        const delayMs =
          iceRestartAttemptsRef.current === 0
            ? 2500
            : iceRestartAttemptsRef.current === 1
              ? 4500
              : 6500;
        disconnectTimerRef.current = window.setTimeout(() => {
          disconnectTimerRef.current = null;
          if (cancelled || endingRef.current) return;
          const iceSt = pc.iceConnectionState;
          const connSt = pc.connectionState;
          if (
            iceSt === 'failed' ||
            iceSt === 'disconnected' ||
            connSt === 'failed' ||
            connSt === 'disconnected'
          ) {
            if (isCaller && iceRestartAttemptsRef.current < MAX_ICE_RESTARTS) {
              void triggerIceRestart(false).finally(() => {
                if (!cancelled && !endingRef.current) {
                  scheduleDisconnectFallback();
                }
              });
              return;
            }
            if (iceSt === 'failed' || connSt === 'failed') {
              endCallLocally('Arama bağlantısı kesildi', true, 'failed');
            } else {
              // One last graceful wait on disconnected before ending
              disconnectTimerRef.current = window.setTimeout(() => {
                disconnectTimerRef.current = null;
                if (cancelled || endingRef.current) return;
                if (
                  pc.iceConnectionState === 'disconnected' ||
                  pc.iceConnectionState === 'failed' ||
                  pc.connectionState === 'disconnected' ||
                  pc.connectionState === 'failed'
                ) {
                  endCallLocally('Arama bağlantısı kesildi', true, 'failed');
                }
              }, 5000);
            }
          }
        }, delayMs);
      };

      const clearDisconnectFallback = () => {
        if (disconnectTimerRef.current) {
          window.clearTimeout(disconnectTimerRef.current);
          disconnectTimerRef.current = null;
        }
        iceRestartAttemptsRef.current = 0;
        iceRestartedRef.current = false;
        setIsReconnecting(false);
        setReconnectAttempt(0);
      };

      pc.oniceconnectionstatechange = () => {
        if (cancelled || endingRef.current) return;
        const st = pc.iceConnectionState;
        if (st === 'connected' || st === 'completed') {
          clearDisconnectFallback();
          setCallStatus('active');
          tryPlayRemoteAudio();
        } else if (st === 'disconnected') {
          setIsReconnecting(true);
          scheduleDisconnectFallback();
        } else if (st === 'failed') {
          setIsReconnecting(true);
          if (isCaller && iceRestartAttemptsRef.current < MAX_ICE_RESTARTS) {
            void triggerIceRestart(false);
          }
          scheduleDisconnectFallback();
        }
      };

      pc.onconnectionstatechange = () => {
        if (cancelled || endingRef.current) return;
        const st = pc.connectionState;
        if (st === 'connected') {
          clearDisconnectFallback();
          setCallStatus('active');
          tryPlayRemoteAudio();
        } else if (st === 'disconnected' || st === 'failed') {
          setIsReconnecting(true);
          scheduleDisconnectFallback();
        }
      };

      // Live WebRTC stats polling for RTT & packet loss quality badge
      statsTimer = window.setInterval(() => {
        if (cancelled || endingRef.current || pc.connectionState === 'closed') return;
        void pc
          .getStats()
          .then((report) => {
            if (cancelled || endingRef.current) return;
            let nextRttMs: number | null = null;
            let totalReceived = 0;
            let totalLost = 0;
            report.forEach((stat) => {
              if (stat.type === 'candidate-pair' && stat.state === 'succeeded') {
                if (typeof stat.currentRoundTripTime === 'number' && Number.isFinite(stat.currentRoundTripTime)) {
                  nextRttMs = Math.round(stat.currentRoundTripTime * 1000);
                }
              }
              if (stat.type === 'inbound-rtp' && (stat.kind === 'audio' || stat.kind === 'video')) {
                if (typeof stat.packetsReceived === 'number') totalReceived += stat.packetsReceived;
                if (typeof stat.packetsLost === 'number') totalLost += Math.max(0, stat.packetsLost);
              }
            });
            const prev = prevPacketsRef.current;
            const dRec = Math.max(0, totalReceived - prev.received);
            const dLost = Math.max(0, totalLost - prev.lost);
            prevPacketsRef.current = { received: totalReceived, lost: totalLost };
            const totalDelta = dRec + dLost;
            const lossPct = totalDelta >= 10 ? (dLost / totalDelta) * 100 : null;
            if (nextRttMs !== null) setRttMs(nextRttMs);
            if (nextRttMs !== null || lossPct !== null) {
              setQualityLevel(classifyCallQuality(nextRttMs, lossPct));
            }
          })
          .catch(() => {});
      }, 2000);

      // Queue ICE candidates until call document exists in Firestore so early candidates are NEVER dropped
      pc.onicecandidate = (event) => {
        if (!event.candidate || cancelled) return;
        const json = event.candidate.toJSON();
        const cid = activeCallIdRef.current;
        if (cid && callDocCreatedRef.current) {
          void addCallCandidateDoc(cid, selfUid, json).catch(() => {});
        } else {
          localIceQueueRef.current.push(json);
        }
      };

      const attachCandidateListener = (cid: string) => {
        unsubCandidates = subscribeCallCandidates(cid, selfUid, (init) => {
          if (cancelled || endingRef.current) return;
          if (remoteDescSetRef.current) {
            void pc.addIceCandidate(new RTCIceCandidate(init)).catch(() => {});
          } else {
            pendingIceRef.current.push(init);
          }
        });
      };

      const handleRemoteSessionState = (
        session: Awaited<ReturnType<typeof getCallSessionDoc>>
      ) => {
        if (cancelled || endingRef.current) return;
        if (!session) {
          endCallLocally('Arama sonlandı', false);
          return;
        }
        if (
          session.status === 'declined' ||
          session.status === 'ended' ||
          session.status === 'missed'
        ) {
          endCallLocally(
            session.status === 'declined'
              ? `${contactRef.current.name} aramayı reddetti`
              : session.status === 'missed'
                ? 'Cevapsız arama'
                : 'Arama sonlandı',
            false,
            session.status === 'declined'
              ? 'declined'
              : session.status === 'missed'
                ? 'missed'
                : 'ended'
          );
          return;
        }
        if (session.status === 'active') {
          setCallStatus('active');
        }
      };

      try {
        if (isCaller) {
          const newCallId = propCallId || `call-${Date.now()}-${selfUid.slice(0, 6)}`;
          activeCallIdRef.current = newCallId;

          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: mode === 'video',
          });
          await pc.setLocalDescription(offer);

          if (cancelled || endingRef.current) return;

          const createdId = await createCallSessionDoc({
            callId: newCallId,
            callerId: selfUid,
            callerName: selfProfileRef.current.name,
            callerAvatar: selfProfileRef.current.avatar,
            calleeId: contactRef.current.slug,
            calleeName: contactRef.current.name,
            calleeAvatar: contactRef.current.avatar,
            mode,
            offer: offer.sdp ? { type: 'offer', sdp: offer.sdp } : undefined,
          });
          callDocCreatedRef.current = true;
          activeCallIdRef.current = createdId;

          // If caller hung up while createCallSessionDoc was in flight, immediately mark ended!
          if (cancelled || endingRef.current) {
            void updateCallSessionDoc(createdId, { status: 'ended' }).catch(() => {});
            return;
          }

          await flushQueuedLocalCandidates(createdId, selfUid);
          setCallStatus('ringing');

          unsubSession = subscribeCallSession(createdId, (session) => {
            if (cancelled || endingRef.current) return;
            handleRemoteSessionState(session);
            if (
              session?.answer?.sdp &&
              session.answer.sdp !== lastHandledAnswerRef.current &&
              !endingRef.current
            ) {
              lastHandledAnswerRef.current = session.answer.sdp;
              remoteDescSetRef.current = true;
              void pc
                .setRemoteDescription(new RTCSessionDescription(session.answer))
                .then(() => flushPendingRemoteCandidates(pc))
                .catch((err) => {
                  console.warn('setRemoteDescription (answer) error:', err);
                });
            }
          });

          attachCandidateListener(createdId);
        } else {
          const cid = propCallId;
          if (!cid) {
            endCallLocally('Arama bulunamadı', false);
            return;
          }
          activeCallIdRef.current = cid;
          callDocCreatedRef.current = true;

          // Check live call status BEFORE answering so we never revive a call the caller just ended
          const liveDoc = await getCallSessionDoc(cid).catch(() => null);
          if (cancelled || endingRef.current) return;
          if (
            liveDoc &&
            (liveDoc.status === 'ended' ||
              liveDoc.status === 'declined' ||
              liveDoc.status === 'missed')
          ) {
            endCallLocally('Arama sonlandı', false);
            return;
          }

          const answerWithOffer = async (offerPayload: CallSdpPayload) => {
            if (
              offerPayload.sdp === lastHandledOfferRef.current ||
              cancelled ||
              endingRef.current
            ) {
              return;
            }
            lastHandledOfferRef.current = offerPayload.sdp;
            remoteDescSetRef.current = true;
            await pc.setRemoteDescription(new RTCSessionDescription(offerPayload));
            await flushPendingRemoteCandidates(pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (cancelled || endingRef.current) return;
            // Re-check before flipping status to active
            const fresh = await getCallSessionDoc(cid).catch(() => null);
            if (
              cancelled ||
              endingRef.current ||
              (fresh &&
                (fresh.status === 'ended' ||
                  fresh.status === 'declined' ||
                  fresh.status === 'missed'))
            ) {
              endCallLocally('Arama sonlandı', false);
              return;
            }
            if (answer.sdp) {
              await updateCallSessionDoc(cid, {
                status: 'active',
                answer: { type: 'answer', sdp: answer.sdp },
              });
            } else {
              await updateCallSessionDoc(cid, { status: 'active' });
            }
            await flushQueuedLocalCandidates(cid, selfUid);
            setCallStatus('active');
          };

          // Subscribe FIRST so remote hangup is received instantly even while answering
          unsubSession = subscribeCallSession(cid, (session) => {
            if (cancelled || endingRef.current) return;
            handleRemoteSessionState(session);
            if (
              session?.offer?.sdp &&
              session.offer.sdp !== lastHandledOfferRef.current &&
              !endingRef.current
            ) {
              void answerWithOffer(session.offer).catch((err) => {
                console.warn('answerWithOffer error:', err);
              });
            }
          });

          attachCandidateListener(cid);

          const initialOffer = initialOfferRef.current ?? liveDoc?.offer ?? null;
          if (initialOffer && !remoteDescSetRef.current) {
            await answerWithOffer(initialOffer);
          }
        }
      } catch (err) {
        console.warn('Call setup error:', err);
        if (!cancelled && !endingRef.current) {
          setMediaNotice('Arama başlatılamadı. Bağlantını kontrol et.');
        }
      }
    };

    void setupCall();

    return () => {
      cancelled = true;
      manualReconnectRef.current = null;
      if (statsTimer !== null) window.clearInterval(statsTimer);
      window.removeEventListener('pagehide', handlePageHide);
      cleanupMedia();
    };
  }, [isCaller, mode, propCallId, selfUid]);

  const toggleMic = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    localStreamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
  };

  const toggleCamera = () => {
    const nextEnabled = !videoEnabled;
    const videoTracks = localStreamRef.current?.getVideoTracks() ?? [];
    if (videoTracks.length === 0 && nextEnabled) {
      onShowToast('Bu aramada kamera akışı bulunmuyor');
      return;
    }
    setVideoEnabled(nextEnabled);
    videoEnabledRef.current = nextEnabled;
    videoTracks.forEach((track) => {
      track.enabled = nextEnabled;
    });
    sendMetaState({ videoEnabled: nextEnabled });
  };

  const stopScreenShare = async () => {
    const screenTrack = screenTrackRef.current;
    screenTrackRef.current = null;
    if (screenTrack) {
      screenTrack.onended = null;
      screenTrack.stop();
    }
    const camTrack = savedCameraTrackRef.current;
    savedCameraTrackRef.current = null;
    const pc = pcRef.current;
    const sender =
      pc?.getSenders().find((s) => s.track && s.track.kind === 'video') ??
      pc?.getTransceivers().find((t) => t.receiver.track.kind === 'video')?.sender;
    if (sender) {
      await sender.replaceTrack(camTrack && camTrack.readyState === 'live' ? camTrack : null).catch(() => {});
    }
    if (localStreamRef.current) {
      if (screenTrack) localStreamRef.current.removeTrack(screenTrack);
      if (camTrack && camTrack.readyState === 'live' && !localStreamRef.current.getTracks().includes(camTrack)) {
        localStreamRef.current.addTrack(camTrack);
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        void localVideoRef.current.play().catch(() => {});
      }
    }
    setScreenSharing(false);
    const hasCam = Boolean(camTrack && camTrack.readyState === 'live');
    setHasLocalVideo(hasCam);
    if (!hasCam) {
      setVideoEnabled(false);
      videoEnabledRef.current = false;
      sendMetaState({ videoEnabled: false });
    } else {
      sendMetaState({ videoEnabled: videoEnabledRef.current });
    }
  };

  const toggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      onShowToast('Ekran paylaşımı durduruldu');
      return;
    }
    const mediaDevices = navigator.mediaDevices as MediaDevices & {
      getDisplayMedia?: (constraints?: DisplayMediaStreamOptions) => Promise<MediaStream>;
    };
    if (!mediaDevices?.getDisplayMedia || !pcRef.current) {
      onShowToast('Bu cihazda ekran paylaşımı desteklenmiyor');
      return;
    }
    try {
      const displayStream = await mediaDevices.getDisplayMedia({ video: true, audio: false });
      const displayTrack = displayStream.getVideoTracks()[0];
      if (!displayTrack) return;

      const pc = pcRef.current;
      const existingCamTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;
      savedCameraTrackRef.current = existingCamTrack;
      screenTrackRef.current = displayTrack;

      const sender =
        pc.getSenders().find((s) => s.track && s.track.kind === 'video') ??
        pc.getTransceivers().find((t) => t.receiver.track.kind === 'video')?.sender;
      if (sender) {
        await sender.replaceTrack(displayTrack);
      } else {
        pc.addTrack(displayTrack, displayStream);
      }

      if (!localStreamRef.current) localStreamRef.current = new MediaStream();
      if (existingCamTrack) localStreamRef.current.removeTrack(existingCamTrack);
      localStreamRef.current.addTrack(displayTrack);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        void localVideoRef.current.play().catch(() => {});
      }

      displayTrack.onended = () => {
        void stopScreenShare();
      };

      setScreenSharing(true);
      setHasLocalVideo(true);
      setVideoEnabled(true);
      videoEnabledRef.current = true;
      sendMetaState({ videoEnabled: true });
      onShowToast('Ekran paylaşımı başladı');
    } catch {
      onShowToast('Ekran paylaşımı iptal edildi veya izin verilmedi');
    }
  };

  const flipCamera = async () => {
    const nextFacing: 'user' | 'environment' = facingMode === 'user' ? 'environment' : 'user';
    if (!navigator.mediaDevices?.getUserMedia || !pcRef.current) {
      onShowToast('Bu cihazda kamera değiştirme desteklenmiyor');
      return;
    }

    const oldVideoTracks = localStreamRef.current?.getVideoTracks() ?? [];
    const previousTrack = oldVideoTracks[0];
    const previousSettings = previousTrack?.getSettings?.() ?? {};
    const previousDeviceId = previousSettings.deviceId;
    const sender =
      pcRef.current.getSenders().find((s) => s.track && s.track.kind === 'video') ??
      pcRef.current
        .getTransceivers()
        .find((tr) => tr.sender.track?.kind === 'video' || tr.receiver.track?.kind === 'video')
        ?.sender;

    // Enumerate available video devices BEFORE stopping the active track (labels/ids stay visible)
    let otherCameraId: string | undefined;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cams = devices.filter((d) => d.kind === 'videoinput');
      const byLabel = cams.find((cam) => {
        const lbl = cam.label.toLowerCase();
        if (nextFacing === 'environment') {
          return /back|rear|environment|arka|main|wide/.test(lbl) && cam.deviceId !== previousDeviceId;
        }
        return /front|user|selfie|facetime|ön/.test(lbl) && cam.deviceId !== previousDeviceId;
      });
      const fallbackOther = cams.find((cam) => cam.deviceId && cam.deviceId !== previousDeviceId);
      otherCameraId = byLabel?.deviceId ?? fallbackOther?.deviceId;
    } catch {
      // ignore enumeration failures
    }

    // Release hardware camera lock first so Android/iOS allow opening the opposite lens
    oldVideoTracks.forEach((t) => {
      t.stop();
      localStreamRef.current?.removeTrack(t);
    });

    const attempts: MediaTrackConstraints[] = [
      { facingMode: { exact: nextFacing }, width: { ideal: 640 }, height: { ideal: 480 } },
    ];
    if (otherCameraId) {
      attempts.push({
        deviceId: { exact: otherCameraId },
        width: { ideal: 640 },
        height: { ideal: 480 },
      });
    }
    attempts.push({ facingMode: nextFacing, width: { ideal: 640 }, height: { ideal: 480 } });

    let nextStream: MediaStream | null = null;
    for (const videoConstraint of attempts) {
      try {
        nextStream = await navigator.mediaDevices.getUserMedia({ video: videoConstraint, audio: false });
        if (nextStream.getVideoTracks().length > 0) break;
        nextStream.getTracks().forEach((t) => t.stop());
        nextStream = null;
      } catch {
        // try next constraint
      }
    }

    if (!nextStream) {
      // Recover previous camera so the call never stays stuck with a black video preview
      try {
        const recoverConstraint: MediaTrackConstraints = previousDeviceId
          ? { deviceId: { exact: previousDeviceId } }
          : { facingMode };
        const recovered = await navigator.mediaDevices.getUserMedia({
          video: recoverConstraint,
          audio: false,
        });
        const recTrack = recovered.getVideoTracks()[0];
        if (recTrack) {
          recTrack.enabled = videoEnabled;
          if (!localStreamRef.current) localStreamRef.current = new MediaStream();
          localStreamRef.current.addTrack(recTrack);
          if (sender) await sender.replaceTrack(recTrack);
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
          }
          setHasLocalVideo(true);
        }
      } catch {
        // ignore recovery failure
      }
      onShowToast('Arka/diğer kamera açılamadı');
      return;
    }

    try {
      const newTrack = nextStream.getVideoTracks()[0];
      newTrack.enabled = videoEnabled;
      if (sender) {
        await sender.replaceTrack(newTrack);
      }
      if (!localStreamRef.current) {
        localStreamRef.current = new MediaStream();
      }
      localStreamRef.current.addTrack(newTrack);
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        void localVideoRef.current.play().catch(() => {});
      }
      setHasLocalVideo(true);
      const actualFacing = newTrack.getSettings?.().facingMode;
      setFacingMode(
        actualFacing === 'environment' || actualFacing === 'user' ? actualFacing : nextFacing
      );
      onShowToast(nextFacing === 'environment' ? 'Arka kameraya geçildi' : 'Ön kameraya geçildi');
    } catch {
      onShowToast('Kamera değiştirilemedi');
    }
  };

  const handleHangup = () => {
    endCallLocally('Arama sonlandı', true);
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  const statusText =
    callStatus === 'active'
      ? `${mm}:${ss}`
      : callStatus === 'ringing'
        ? 'Çalıyor...'
        : callStatus === 'connecting'
          ? 'Bağlanıyor...'
          : 'Sonlandırıldı';

  const isVideoLayout = mode === 'video' || videoEnabled || (remoteVideoEnabled && hasRemoteVideo);
  const showRemoteLive = remoteVideoEnabled && hasRemoteVideo;
  const showLocalLive = videoEnabled && hasLocalVideo;

  const renderRemotePlaceholder = (compact: boolean) => (
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_50%_40%,rgba(255,0,102,0.22)_0%,rgba(12,14,20,0.96)_65%,#020305_100%)] flex flex-col items-center justify-center gap-2 p-2">
      <div className={compact ? 'p-0.5 rounded-full bg-gradient-to-tr from-primary to-highlight-yellow' : 'p-1.5 rounded-full bg-gradient-to-tr from-primary to-highlight-yellow shadow-2xl'}>
        <SafeImage
          src={contact.avatar}
          alt={contact.name}
          fallbackLabel={contact.name}
          className={compact ? 'w-12 h-12 rounded-full object-cover border-2 border-background' : 'w-32 h-32 sm:w-40 sm:h-40 rounded-full object-cover border-4 border-background'}
        />
      </div>
      {!compact && (
        <span className="text-[13px] font-medium text-white/80 bg-black/45 px-3 py-1 rounded-full">
          {callStatus === 'active' && !remoteVideoEnabled ? 'Kamera kapalı' : statusText}
        </span>
      )}
    </div>
  );

  const renderLocalPlaceholder = (compact: boolean) => (
    <div className="absolute inset-0 bg-surface-container flex flex-col items-center justify-center gap-2 p-2">
      <SafeImage
        src={selfProfile.avatar}
        alt={selfProfile.name}
        fallbackLabel={selfProfile.name}
        className={compact ? 'w-12 h-12 rounded-full object-cover border-2 border-white/25' : 'w-28 h-28 sm:w-36 sm:h-36 rounded-full object-cover border-4 border-white/20'}
      />
      {!compact && (
        <span className="text-[13px] font-medium text-white/80 bg-black/50 px-3 py-1 rounded-full">
          Kamera kapalı
        </span>
      )}
    </div>
  );

  const renderQualityBadge = () => {
    if (callStatus !== 'active' && !isReconnecting) return null;
    const isPoor = qualityLevel === 'poor' || isReconnecting;
    const label = isReconnecting
      ? reconnectAttempt > 0
        ? `Yeniden bağlanıyor (${reconnectAttempt}/3)`
        : 'Yeniden bağlanıyor...'
      : qualityLevel === 'good'
        ? `İyi${rttMs !== null ? ` · ${rttMs} ms` : ''}`
        : qualityLevel === 'fair'
          ? `Orta${rttMs !== null ? ` · ${rttMs} ms` : ''}`
          : `Zayıf${rttMs !== null ? ` · ${rttMs} ms` : ''}`;
    const toneClass = isReconnecting
      ? 'bg-highlight-yellow/20 border-highlight-yellow/50 text-highlight-yellow'
      : qualityLevel === 'good'
        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
        : qualityLevel === 'fair'
          ? 'bg-highlight-yellow/15 border-highlight-yellow/40 text-highlight-yellow'
          : 'bg-primary/20 border-primary/50 text-primary';

    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium backdrop-blur-md tabular-nums ${toneClass}`}
        >
          {isPoor ? (
            <WifiOff className={`w-3.5 h-3.5 shrink-0 ${isReconnecting ? 'animate-pulse' : ''}`} />
          ) : (
            <Wifi className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{label}</span>
        </span>
        {isPoor && isCaller && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void manualReconnectRef.current?.();
              onShowToast('Bağlantı yenileniyor...');
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-[11px] font-semibold text-white cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Tekrar Bağlan</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      onClick={() => {
        if (audioBlocked) tryPlayRemoteAudio(true);
      }}
      className="skynet-page-in relative min-h-dvh w-full bg-background text-white flex flex-col justify-between overflow-hidden"
    >
      {/* Keep audio element mounted & non-display:none so mobile/desktop browsers always play remote voice */}
      <audio
        ref={remoteAudioRef}
        autoPlay
        playsInline
        className="sr-only pointer-events-none"
      />

      {isVideoLayout ? (
        <>
          {/* Fullscreen Main Video Layer (remote by default, local when pipSwapped) */}
          <div className="absolute inset-0">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className={
                pipSwapped
                  ? `z-20 fixed top-8 right-5 w-24 h-32 sm:w-28 sm:h-40 rounded-[20px] object-cover border border-white/25 shadow-2xl transition-opacity duration-200 pointer-events-none ${
                      showRemoteLive ? 'opacity-100' : 'opacity-0'
                    }`
                  : `absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                      showRemoteLive ? 'opacity-100' : 'opacity-0'
                    }`
              }
            />
            {!pipSwapped && !showRemoteLive && renderRemotePlaceholder(false)}

            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={
                pipSwapped
                  ? `absolute inset-0 w-full h-full object-cover transition-opacity duration-300 ${
                      facingMode === 'user' ? '-scale-x-100' : ''
                    } ${showLocalLive ? 'opacity-100' : 'opacity-0'}`
                  : `z-20 fixed top-8 right-5 w-24 h-32 sm:w-28 sm:h-40 rounded-[20px] object-cover border border-white/25 shadow-2xl transition-opacity duration-200 pointer-events-none ${
                      facingMode === 'user' ? '-scale-x-100' : ''
                    } ${showLocalLive ? 'opacity-100' : 'opacity-0'}`
              }
            />
            {pipSwapped && !showLocalLive && renderLocalPlaceholder(false)}

            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/20 to-black/85 pointer-events-none"
            />
          </div>

          <div className="relative z-30 px-6 pt-8 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-white/75">
                {pipSwapped ? 'Senin Kameran' : 'Görüntülü Arama'}
              </p>
              <h1 className="text-[24px] font-semibold text-white mt-0.5 truncate">
                {pipSwapped ? 'Sen' : contact.name}
              </h1>
              <p className="text-[14px] text-white/80 tabular-nums mt-0.5">
                {statusText}
              </p>
              {renderQualityBadge()}
              {mediaNotice && (
                <p className="mt-2 text-[12px] text-highlight-yellow bg-black/55 border border-highlight-yellow/30 rounded-full px-3 py-1 inline-block">
                  {mediaNotice}
                </p>
              )}
              {audioBlocked && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    tryPlayRemoteAudio(true);
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-white bg-primary hover:bg-primary-hover rounded-full px-3.5 py-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Sesi Açmak İçin Dokun</span>
                </button>
              )}
            </div>

            {/* Interactive PiP Hitbox (tap to swap local & remote video like WhatsApp) */}
            <div
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation();
                setPipSwapped((v) => !v);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setPipSwapped((v) => !v);
                }
              }}
              aria-label="Görüntüleri yer değiştir"
              className="relative w-24 h-32 sm:w-28 sm:h-40 rounded-[20px] overflow-hidden border border-white/25 shadow-2xl bg-transparent cursor-pointer shrink-0"
            >
              {!pipSwapped && !showLocalLive && renderLocalPlaceholder(true)}
              {pipSwapped && !showRemoteLive && renderRemotePlaceholder(true)}
              {!pipSwapped && hasLocalVideo && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void flipCamera();
                  }}
                  aria-label="Kamerayı çevir"
                  className="absolute bottom-2 right-2 z-30 w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 flex items-center justify-center text-white cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </>
      ) : (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_50%_40%,rgba(255,0,102,0.22)_0%,rgba(2,3,5,0.95)_65%,#020305_100%)]"
          />

          <div className="relative z-10 px-6 pt-8 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-white/75">
                Sesli Arama
              </p>
              <h1 className="text-[24px] font-semibold text-white mt-0.5 truncate">
                {contact.name}
              </h1>
              <p className="text-[14px] text-white/80 tabular-nums mt-0.5">
                {statusText}
              </p>
              {renderQualityBadge()}
              {mediaNotice && (
                <p className="mt-2 text-[12px] text-highlight-yellow bg-black/55 border border-highlight-yellow/30 rounded-full px-3 py-1 inline-block">
                  {mediaNotice}
                </p>
              )}
              {audioBlocked && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    tryPlayRemoteAudio();
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 text-[12px] font-semibold text-white bg-primary hover:bg-primary-hover rounded-full px-3.5 py-1.5 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Sesi Açmak İçin Dokun</span>
                </button>
              )}
            </div>
          </div>

          <div className="relative z-10 flex-1 flex items-center justify-center">
            <div className="relative flex items-center justify-center">
              <span
                aria-hidden="true"
                className="call-pulse-ring absolute w-48 h-48 rounded-full border border-primary/40"
              />
              <span
                aria-hidden="true"
                className="call-pulse-ring [animation-delay:0.8s] absolute w-48 h-48 rounded-full border border-primary/30"
              />
              <div className="relative p-1.5 rounded-full bg-gradient-to-tr from-primary to-highlight-yellow shadow-2xl">
                <SafeImage
                  src={contact.avatar}
                  alt={contact.name}
                  fallbackLabel={contact.name}
                  className="w-36 h-36 sm:w-44 sm:h-44 rounded-full object-cover border-4 border-background"
                />
              </div>
            </div>
          </div>
        </>
      )}

      {chatOpen && onSendMessage && (
        <div
          role="dialog"
          aria-label="Arama içi sohbet"
          className="skynet-sheet-up fixed bottom-28 right-4 left-4 sm:left-auto sm:w-80 z-40 rounded-[24px] bg-surface-elevated/95 backdrop-blur-xl border border-white/15 shadow-2xl flex flex-col overflow-hidden max-h-[46vh]"
        >
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MessageCircle className="w-4 h-4 text-primary shrink-0" />
              <span className="text-[13px] font-semibold text-white truncate">
                {contact.name} ile sohbet
              </span>
            </div>
            <button
              type="button"
              onClick={() => setChatOpen(false)}
              aria-label="Sohbeti kapat"
              className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-[120px] max-h-[260px] overflow-y-auto no-scrollbar p-3 flex flex-col gap-2">
            {messages.length === 0 ? (
              <p className="text-[12px] text-white/60 text-center py-6">
                Arama sırasında buradan mesaj yazabilirsin.
              </p>
            ) : (
              messages.slice(-20).map((msg) => {
                const isMe = msg.sender === 'me';
                const label =
                  msg.text ||
                  (msg.type === 'image'
                    ? 'Fotoğraf'
                    : msg.type === 'voice'
                      ? 'Sesli mesaj'
                      : msg.docName || 'Mesaj');
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-[14px] px-3 py-1.5 text-[12px] leading-[17px] ${
                        isMe
                          ? 'bg-primary text-white rounded-br-[4px]'
                          : 'bg-white/10 text-white rounded-bl-[4px]'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{label}</p>
                      <span className="block text-[9px] opacity-65 mt-0.5 text-right tabular-nums">
                        {msg.time}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatEndRef} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cleaned = chatInput.trim();
              if (!cleaned) return;
              onSendMessage(cleaned);
              setChatInput('');
            }}
            className="p-2.5 border-t border-white/10 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Mesaj yaz..."
              className="flex-1 rounded-full bg-white/10 border border-white/15 px-3.5 py-2 text-[12px] text-white placeholder:text-white/50 focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={!chatInput.trim()}
              aria-label="Gönder"
              className="w-9 h-9 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-45 text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      <div className="relative z-10 px-6 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-6 flex flex-col items-center gap-3.5">
        {(muted || !speaker || (mode === 'video' && !videoEnabled)) && (
          <div
            role="status"
            aria-live="polite"
            className="text-[12px] font-medium text-white/90 bg-black/55 backdrop-blur-md border border-white/15 px-3.5 py-1.5 rounded-full"
          >
            {[
              muted ? 'Mikrofon kapalı' : null,
              !speaker
                ? outputRouteMode === 'earpiece'
                  ? 'Ahize modu'
                  : 'Ses kapalı'
                : null,
              mode === 'video' && !videoEnabled ? 'Kamera kapalı' : null,
              screenSharing ? 'Ekran paylaşılıyor' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
        {devicesOpen && (
          <div
            role="dialog"
            aria-label="Ses cihazları"
            className="w-full max-w-xs rounded-2xl bg-[#111]/95 backdrop-blur-xl border border-white/15 p-3.5 shadow-2xl space-y-3 text-left"
          >
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-semibold text-white">Ses Cihazları</span>
              <button
                type="button"
                onClick={() => setDevicesOpen(false)}
                aria-label="Cihaz menüsünü kapat"
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                Mikrofon
              </p>
              {audioInputs.length === 0 ? (
                <p className="text-[12px] text-white/55 px-2 py-1">Mikrofon bulunamadı</p>
              ) : (
                <div className="max-h-28 overflow-y-auto space-y-1">
                  {audioInputs.map((dev, idx) => {
                    const active = selectedMicId === dev.deviceId;
                    return (
                      <button
                        key={dev.deviceId}
                        type="button"
                        onClick={() => void switchMicrophone(dev.deviceId)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[12px] text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary/25 text-white border border-primary/40'
                            : 'bg-white/5 hover:bg-white/10 text-white/85 border border-transparent'
                        }`}
                      >
                        <span className="truncate">{dev.label || `Mikrofon ${idx + 1}`}</span>
                        {active && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">
                Ses Çıkışı (Hoparlör)
              </p>
              {!sinkSupported ? (
                <p className="text-[12px] text-white/55 px-2 py-1">
                  Bu tarayıcı manuel hoparlör seçimini desteklemiyor.
                </p>
              ) : audioOutputs.length === 0 ? (
                <p className="text-[12px] text-white/55 px-2 py-1">Ses çıkışı bulunamadı</p>
              ) : (
                <div className="max-h-28 overflow-y-auto space-y-1">
                  {audioOutputs.map((dev, idx) => {
                    const active = selectedSpeakerId === dev.deviceId;
                    return (
                      <button
                        key={dev.deviceId}
                        type="button"
                        onClick={() => void switchSpeaker(dev.deviceId)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[12px] text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-primary/25 text-white border border-primary/40'
                            : 'bg-white/5 hover:bg-white/10 text-white/85 border border-transparent'
                        }`}
                      >
                        <span className="truncate">{dev.label || `Hoparlör ${idx + 1}`}</span>
                        {active && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
        <div className="flex items-center gap-3 sm:gap-4 px-5 py-3.5 rounded-full bg-black/55 backdrop-blur-xl border border-white/15">
          <button
            type="button"
            onClick={toggleMic}
            aria-label={muted ? 'Mikrofonu aç' : 'Mikrofonu kapat'}
            className={`w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
              muted
                ? 'bg-white text-background'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={toggleCamera}
            aria-label={videoEnabled ? 'Kamerayı kapat' : 'Kamerayı aç'}
            className={`w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
              !videoEnabled
                ? 'bg-white text-background'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            {videoEnabled ? (
              <Video className="w-5 h-5" />
            ) : (
              <VideoOff className="w-5 h-5" />
            )}
          </button>

          {videoEnabled && hasLocalVideo && !screenSharing && (
            <button
              type="button"
              onClick={() => void flipCamera()}
              aria-label="Kamerayı çevir"
              className="w-12 h-12 rounded-full bg-white/15 text-white hover:bg-white/25 flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            >
              <RefreshCw className="w-5 h-5" />
            </button>
          )}

          {typeof navigator !== 'undefined' &&
            Boolean(
              (navigator.mediaDevices as MediaDevices & { getDisplayMedia?: unknown })
                ?.getDisplayMedia
            ) && (
              <button
                type="button"
                onClick={() => void toggleScreenShare()}
                aria-label={screenSharing ? 'Ekran paylaşımını durdur' : 'Ekranı paylaş'}
                title={screenSharing ? 'Ekran paylaşımını durdur' : 'Ekranı paylaş'}
                className={`w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                  screenSharing
                    ? 'bg-primary text-white'
                    : 'bg-white/15 text-white hover:bg-white/25'
                }`}
              >
                {screenSharing ? (
                  <MonitorOff className="w-5 h-5" />
                ) : (
                  <MonitorUp className="w-5 h-5" />
                )}
              </button>
            )}

          <button
            type="button"
            onClick={toggleSpeaker}
            aria-label={speaker ? 'Ahizeye geç / Sesi kapat' : 'Hoparlörü aç'}
            title={speaker ? 'Ahizeye geç / Sesi kapat' : 'Hoparlörü aç'}
            className={`w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
              !speaker
                ? 'bg-white text-background'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            {speaker ? (
              <Volume2 className="w-5 h-5" />
            ) : outputRouteMode === 'earpiece' ? (
              <Volume1 className="w-5 h-5" />
            ) : (
              <VolumeX className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setDevicesOpen((v) => !v)}
            aria-label="Ses cihazlarını seç"
            title="Mikrofon ve hoparlör seçimi"
            className={`w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
              devicesOpen
                ? 'bg-primary text-white'
                : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            <SlidersHorizontal className="w-5 h-5" />
          </button>

          {onSendMessage && (
            <button
              type="button"
              onClick={() => setChatOpen((v) => !v)}
              aria-label={chatOpen ? 'Sohbeti kapat' : 'Mesaj yaz'}
              title={chatOpen ? 'Sohbeti kapat' : 'Arama içi mesajlar'}
              className={`w-12 h-12 rounded-full flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
                chatOpen
                  ? 'bg-primary text-white'
                  : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              <MessageCircle className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleHangup}
            aria-label="Aramayı sonlandır"
            className="w-14 h-12 rounded-full bg-primary hover:bg-primary-hover text-white flex items-center justify-center active:scale-95 transition-all cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
