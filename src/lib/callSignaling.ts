import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from './firebase';
import { clampString, sanitizeId, sanitizeSafeUrl } from './firestoreSync';

export type CallMode = 'audio' | 'video';
export type CallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed';

export interface CallSdpPayload {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface CallSessionRecord {
  id: string;
  callerId: string;
  callerName: string;
  callerAvatar: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar: string;
  mode: CallMode;
  status: CallStatus;
  offer?: CallSdpPayload | null;
  answer?: CallSdpPayload | null;
  createdAtMs?: number;
}

const baseIceServers: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

const turnUrl = (import.meta.env.VITE_TURN_URL as string | undefined)?.trim();
const turnUser = (import.meta.env.VITE_TURN_USERNAME as string | undefined)?.trim();
const turnPass = (import.meta.env.VITE_TURN_CREDENTIAL as string | undefined)?.trim();
if (turnUrl) {
  baseIceServers.push({
    urls: turnUrl,
    ...(turnUser ? { username: turnUser } : {}),
    ...(turnPass ? { credential: turnPass } : {}),
  });
}

export const ICE_SERVERS: RTCConfiguration = {
  iceServers: baseIceServers,
  iceCandidatePoolSize: 4,
};

const INCOMING_CALL_MAX_AGE_MS = 2 * 60 * 1000;

function readTimestampMs(raw: unknown): number | undefined {
  if (raw && typeof raw === 'object' && 'toMillis' in raw && typeof (raw as { toMillis: () => number }).toMillis === 'function') {
    return (raw as { toMillis: () => number }).toMillis();
  }
  return undefined;
}

function mapCallDoc(id: string, data: Record<string, unknown>): CallSessionRecord {
  const offerRaw = data.offer as { type?: unknown; sdp?: unknown } | undefined;
  const answerRaw = data.answer as { type?: unknown; sdp?: unknown } | undefined;
  return {
    id,
    callerId: String(data.callerId || ''),
    callerName: String(data.callerName || 'Üye'),
    callerAvatar: typeof data.callerAvatar === 'string' ? data.callerAvatar : '',
    calleeId: String(data.calleeId || ''),
    calleeName: String(data.calleeName || 'Üye'),
    calleeAvatar: typeof data.calleeAvatar === 'string' ? data.calleeAvatar : '',
    mode: data.mode === 'video' ? 'video' : 'audio',
    status: (['ringing', 'active', 'ended', 'declined', 'missed'].includes(
      String(data.status)
    )
      ? data.status
      : 'ended') as CallStatus,
    offer:
      offerRaw && offerRaw.type === 'offer' && typeof offerRaw.sdp === 'string'
        ? { type: 'offer', sdp: offerRaw.sdp }
        : null,
    answer:
      answerRaw && answerRaw.type === 'answer' && typeof answerRaw.sdp === 'string'
        ? { type: 'answer', sdp: answerRaw.sdp }
        : null,
    createdAtMs: readTimestampMs(data.createdAt),
  };
}

export async function createCallSessionDoc(params: {
  callId: string;
  callerId: string;
  callerName: string;
  callerAvatar: string;
  calleeId: string;
  calleeName: string;
  calleeAvatar: string;
  mode: CallMode;
  offer?: CallSdpPayload;
}): Promise<string> {
  const safeId = sanitizeId(params.callId);
  const payload: Record<string, unknown> = {
    id: safeId,
    callerId: sanitizeId(params.callerId),
    callerName: clampString(params.callerName, 40) || 'Kullanıcı',
    callerAvatar: sanitizeSafeUrl(params.callerAvatar),
    calleeId: sanitizeId(params.calleeId),
    calleeName: clampString(params.calleeName, 40) || 'Kullanıcı',
    calleeAvatar: sanitizeSafeUrl(params.calleeAvatar),
    mode: params.mode,
    status: 'ringing',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (params.offer && params.offer.sdp.length <= 20000) {
    payload.offer = params.offer;
  } else if (params.offer) {
    console.warn('Call offer SDP exceeded 20KB limit:', params.offer.sdp.length);
  }
  await setDoc(doc(db, 'calls', safeId), payload);
  return safeId;
}

export async function getCallSessionDoc(callId: string): Promise<CallSessionRecord | null> {
  const safeId = sanitizeId(callId);
  const snap = await getDoc(doc(db, 'calls', safeId));
  if (!snap.exists()) return null;
  return mapCallDoc(snap.id, snap.data() as Record<string, unknown>);
}

export async function updateCallSessionDoc(
  callId: string,
  patch: Partial<{ status: CallStatus; offer: CallSdpPayload; answer: CallSdpPayload }>
): Promise<void> {
  const safeId = sanitizeId(callId);
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.status) payload.status = patch.status;
  if (patch.offer) {
    if (patch.offer.sdp.length <= 20000) {
      payload.offer = patch.offer;
    } else {
      console.warn('Call offer SDP exceeded 20KB limit:', patch.offer.sdp.length);
    }
  }
  if (patch.answer) {
    if (patch.answer.sdp.length <= 20000) {
      payload.answer = patch.answer;
    } else {
      console.warn('Call answer SDP exceeded 20KB limit:', patch.answer.sdp.length);
    }
  }
  await updateDoc(doc(db, 'calls', safeId), payload);
}

export function subscribeCallSession(
  callId: string,
  onData: (session: CallSessionRecord | null) => void
): () => void {
  const safeId = sanitizeId(callId);
  return onSnapshot(
    doc(db, 'calls', safeId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapCallDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      console.warn('Call session listener warning:', error);
    }
  );
}

export function subscribeIncomingCalls(
  myUid: string,
  onIncoming: (calls: CallSessionRecord[]) => void
): () => void {
  const q = query(
    collection(db, 'calls'),
    where('calleeId', '==', myUid),
    where('status', '==', 'ringing'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const now = Date.now();
      const ringing = snap.docs
        .map((d) => mapCallDoc(d.id, d.data() as Record<string, unknown>))
        .filter((c) => {
          if (c.status !== 'ringing') return false;
          if (c.createdAtMs && now - c.createdAtMs > INCOMING_CALL_MAX_AGE_MS) {
            return false;
          }
          return true;
        })
        .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onIncoming(ringing);
    },
    (error) => {
      console.warn('Incoming calls listener warning:', error);
    }
  );
}

export async function addCallCandidateDoc(
  callId: string,
  senderId: string,
  candidate: RTCIceCandidateInit
): Promise<void> {
  const safeId = sanitizeId(callId);
  const serialized = JSON.stringify(candidate);
  if (serialized.length > 2000) return;
  await addDoc(collection(db, 'calls', safeId, 'candidates'), {
    senderId: sanitizeId(senderId),
    candidate: serialized,
    createdAt: serverTimestamp(),
  });
}

export function subscribeCallCandidates(
  callId: string,
  myUid: string,
  onCandidate: (candidate: RTCIceCandidateInit) => void
): () => void {
  const safeId = sanitizeId(callId);
  const seenIds = new Set<string>();
  const q = query(collection(db, 'calls', safeId, 'candidates'), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      snap.docChanges().forEach((change) => {
        if (change.type !== 'added') return;
        const d = change.doc;
        if (seenIds.has(d.id)) return;
        seenIds.add(d.id);
        const data = d.data() as Record<string, unknown>;
        if (String(data.senderId || '') === myUid) return;
        if (typeof data.candidate !== 'string') return;
        try {
          const parsed = JSON.parse(data.candidate) as RTCIceCandidateInit;
          onCandidate(parsed);
        } catch {
          // Ignore malformed candidate
        }
      });
    },
    (error) => {
      console.warn('Call candidates listener warning:', error);
    }
  );
}

export function subscribeCallHistory(
  myUid: string,
  onHistory: (calls: CallSessionRecord[]) => void
): () => void {
  let outgoing: CallSessionRecord[] = [];
  let incoming: CallSessionRecord[] = [];

  const emitMerged = () => {
    const map = new Map<string, CallSessionRecord>();
    outgoing.forEach((c) => map.set(c.id, c));
    incoming.forEach((c) => map.set(c.id, c));
    const merged = Array.from(map.values()).sort(
      (a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0)
    );
    onHistory(merged.slice(0, 60));
  };

  const qOut = query(
    collection(db, 'calls'),
    where('callerId', '==', myUid),
    limit(40)
  );
  const qIn = query(
    collection(db, 'calls'),
    where('calleeId', '==', myUid),
    limit(40)
  );

  const unsubOut = onSnapshot(
    qOut,
    (snap) => {
      outgoing = snap.docs.map((d) => mapCallDoc(d.id, d.data() as Record<string, unknown>));
      emitMerged();
    },
    (err) => console.warn('Call history (out) warning:', err)
  );
  const unsubIn = onSnapshot(
    qIn,
    (snap) => {
      incoming = snap.docs.map((d) => mapCallDoc(d.id, d.data() as Record<string, unknown>));
      emitMerged();
    },
    (err) => console.warn('Call history (in) warning:', err)
  );

  return () => {
    unsubOut();
    unsubIn();
  };
}
