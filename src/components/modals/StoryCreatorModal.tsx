import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  Globe,
  ImagePlus,
  Loader2,
  LocateFixed,
  MapPin,
  Maximize2,
  Minimize2,
  RotateCw,
  Send,
  Star,
  Sun,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { StoryItem } from '../../types';
import { MAX_CHAT_IMAGE_CHARS } from '../../utils/image';

interface StoryCreatorModalProps {
  onClose: () => void;
  onPublish: (item: StoryItem) => void;
  closeFriendsCount?: number;
}

type FitMode = 'cover' | 'contain';
type CreatorMode = 'photo' | 'text';
type StoryDurationHours = 6 | 12 | 24;
type TextFontStyle = 'modern' | 'bold' | 'accent';

interface TransformState {
  scale: number;
  offsetX: number; // normalized fraction of stage width (-1..1)
  offsetY: number; // normalized fraction of stage height (-1..1)
  rotation: number; // 0, 90, 180, 270
  fit: FitMode;
}

const DEFAULT_TRANSFORM: TransformState = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  fit: 'cover',
};

const STORY_FILTERS = [
  { id: 'normal', label: 'Normal', css: '' },
  { id: 'vivid', label: 'Canlı', css: 'saturate(1.45) contrast(1.08)' },
  { id: 'bw', label: 'Siyah-Beyaz', css: 'grayscale(1) contrast(1.12)' },
  { id: 'warm', label: 'Sıcak', css: 'sepia(0.28) saturate(1.25) contrast(1.04)' },
  { id: 'cool', label: 'Soğuk', css: 'hue-rotate(190deg) saturate(0.85) contrast(1.06)' },
  { id: 'neon', label: 'Neon', css: 'saturate(1.65) contrast(1.16) hue-rotate(-14deg)' },
] as const;

type StoryFilterId = (typeof STORY_FILTERS)[number]['id'];

const TEXT_GRADIENTS = [
  { id: 'neon-noir', label: 'Neon Noir', from: '#ff005e', via: '#5b134d', to: '#0b0b14' },
  { id: 'sunset', label: 'Gün Batımı', from: '#ff5e36', via: '#d91f63', to: '#2a0c2e' },
  { id: 'emerald', label: 'Zümrüt', from: '#059669', via: '#0f766e', to: '#041d22' },
  { id: 'ocean', label: 'Okyanus', from: '#0284c7', via: '#1d4ed8', to: '#0b1120' },
  { id: 'amber', label: 'Kehribar', from: '#f59e0b', via: '#b45309', to: '#1f1004' },
  { id: 'cosmic', label: 'Kozmik', from: '#7c3aed', via: '#4c1d95', to: '#09090b' },
] as const;

type TextGradientId = (typeof TEXT_GRADIENTS)[number]['id'];

const FONT_STYLES: { id: TextFontStyle; label: string; className: string; canvasFont: (px: number) => string }[] = [
  {
    id: 'modern',
    label: 'Modern',
    className: 'font-sans font-medium tracking-normal',
    canvasFont: (px) => `500 ${px}px "Inter", system-ui, -apple-system, sans-serif`,
  },
  {
    id: 'bold',
    label: 'Kalın',
    className: 'font-sans font-extrabold tracking-tight uppercase',
    canvasFont: (px) => `800 ${px}px "Inter", system-ui, -apple-system, sans-serif`,
  },
  {
    id: 'accent',
    label: 'Vurgulu',
    className: 'font-serif italic font-semibold tracking-wide',
    canvasFont: (px) => `italic 600 ${px}px Georgia, "Times New Roman", serif`,
  },
];

const DURATION_OPTIONS: StoryDurationHours[] = [6, 12, 24];

function buildFilterString(filterId: StoryFilterId, brightness: number): string {
  const base = STORY_FILTERS.find((f) => f.id === filterId)?.css ?? '';
  const brightPart = Math.abs(brightness - 1) > 0.01 ? `brightness(${brightness.toFixed(2)})` : '';
  return [base, brightPart].filter(Boolean).join(' ').trim() || 'none';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Görsel okunamadı.'));
    };
    reader.onerror = () => reject(new Error('Görsel okunamadı.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Görsel yüklenemedi.'));
    img.src = src;
  });
}

/**
 * Renders the exact framed 9:16 story canvas into a compressed JPEG data URL
 * with selected filter and brightness baked in, guaranteed to fit Firestore limits.
 */
async function exportStoryCanvas(
  sourceDataUrl: string,
  transform: TransformState,
  filterCss: string
): Promise<string> {
  const img = await loadImage(sourceDataUrl);
  const attempts: [number, number, number][] = [
    [720, 1280, 0.84],
    [630, 1120, 0.76],
    [540, 960, 0.68],
    [450, 800, 0.60],
  ];

  const isQuarterTurn = transform.rotation % 180 !== 0;
  const effW = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
  const effH = isQuarterTurn ? img.naturalWidth : img.naturalHeight;

  for (const [cw, ch, quality] of attempts) {
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Görsel işlenemedi.');

    ctx.fillStyle = '#08090d';
    ctx.fillRect(0, 0, cw, ch);

    if (transform.fit === 'contain') {
      ctx.save();
      const bgScale = Math.max(cw / effW, ch / effH) * 1.12;
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate((transform.rotation * Math.PI) / 180);
      ctx.scale(bgScale, bgScale);
      ctx.filter =
        filterCss && filterCss !== 'none'
          ? `blur(26px) brightness(0.45) ${filterCss}`
          : 'blur(26px) brightness(0.45)';
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      ctx.restore();
    }

    const baseScale =
      transform.fit === 'cover'
        ? Math.max(cw / effW, ch / effH)
        : Math.min(cw / effW, ch / effH);
    const totalScale = baseScale * transform.scale;

    ctx.save();
    ctx.translate(
      cw / 2 + transform.offsetX * cw,
      ch / 2 + transform.offsetY * ch
    );
    ctx.rotate((transform.rotation * Math.PI) / 180);
    ctx.scale(totalScale, totalScale);
    if (filterCss && filterCss !== 'none') {
      ctx.filter = filterCss;
    }
    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_CHAT_IMAGE_CHARS) {
      return dataUrl;
    }
  }

  throw new Error('Görsel boyutu çok büyük, farklı bir fotoğraf seç.');
}

/**
 * Renders a text-only story with gradient background and centered wrapped typography
 * into a 9:16 JPEG data URL compatible with Firestore, Archive, Highlights, and Viewer.
 */
function exportTextStoryCanvas(
  text: string,
  gradientId: TextGradientId,
  fontStyle: TextFontStyle
): string {
  const grad = TEXT_GRADIENTS.find((g) => g.id === gradientId) ?? TEXT_GRADIENTS[0];
  const fontCfg = FONT_STYLES.find((f) => f.id === fontStyle) ?? FONT_STYLES[0];
  const rawText = fontStyle === 'bold' ? text.trim().toUpperCase() : text.trim();

  const cw = 720;
  const ch = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Hikaye görseli oluşturulamadı.');

  const bg = ctx.createLinearGradient(0, 0, cw, ch);
  bg.addColorStop(0, grad.from);
  bg.addColorStop(0.5, grad.via);
  bg.addColorStop(1, grad.to);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, cw, ch);

  // Subtle ambient glow circle
  const glow = ctx.createRadialGradient(cw * 0.5, ch * 0.42, 40, cw * 0.5, ch * 0.42, 440);
  glow.addColorStop(0, 'rgba(255,255,255,0.16)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, cw, ch);

  // Dynamic font size based on length
  const fontSize = rawText.length > 140 ? 42 : rawText.length > 75 ? 52 : 62;
  const lineHeight = Math.round(fontSize * 1.32);
  const maxWidth = cw - 112;

  ctx.font = fontCfg.canvasFont(fontSize);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(0,0,0,0.42)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;

  const paragraphs = rawText.split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }

  const maxLines = 14;
  const visibleLines = lines.slice(0, maxLines);
  const totalHeight = visibleLines.length * lineHeight;
  let y = ch / 2 - totalHeight / 2 + lineHeight / 2;
  for (const line of visibleLines) {
    ctx.fillText(line, cw / 2, y);
    y += lineHeight;
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  if (dataUrl.length <= MAX_CHAT_IMAGE_CHARS) {
    return dataUrl;
  }
  return canvas.toDataURL('image/jpeg', 0.65);
}

async function reverseGeocodeLabel(lat: number, lng: number): Promise<string> {
  const fallback = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        String(lat)
      )}&lon=${encodeURIComponent(String(lng))}&accept-language=tr`,
      { signal: controller.signal }
    );
    window.clearTimeout(timeout);
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      address?: {
        suburb?: string;
        neighbourhood?: string;
        town?: string;
        city_district?: string;
        city?: string;
        state?: string;
        province?: string;
        country?: string;
      };
    };
    const addr = data.address;
    if (!addr) return fallback;
    const primary =
      addr.city_district || addr.suburb || addr.neighbourhood || addr.town;
    const secondary = addr.city || addr.province || addr.state || addr.country;
    if (primary && secondary && primary !== secondary) {
      return `${primary}, ${secondary}`.slice(0, 60);
    }
    if (secondary) return secondary.slice(0, 60);
    if (primary) return primary.slice(0, 60);
    return fallback;
  } catch {
    return fallback;
  }
}

export function StoryCreatorModal({
  onClose,
  onPublish,
  closeFriendsCount = 0,
}: StoryCreatorModalProps) {
  const [mode, setMode] = useState<CreatorMode>('photo');
  const [sourceMedia, setSourceMedia] = useState<string | null>(null);
  const [imgSize, setImgSize] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [transform, setTransform] = useState<TransformState>(DEFAULT_TRANSFORM);
  const [filterId, setFilterId] = useState<StoryFilterId>('normal');
  const [brightness, setBrightness] = useState<number>(1);
  const [textContent, setTextContent] = useState('');
  const [gradientId, setGradientId] = useState<TextGradientId>('neon-noir');
  const [fontStyle, setFontStyle] = useState<TextFontStyle>('modern');
  const [durationHours, setDurationHours] = useState<StoryDurationHours>(24);
  const [location, setLocation] = useState('');
  const [locationOpen, setLocationOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [caption, setCaption] = useState('');
  const [audience, setAudience] = useState<'all' | 'close_friends'>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 360, h: 640 });
  const stageSizeRef = useRef<{ w: number; h: number }>({ w: 360, h: 640 });

  // Multi-pointer pan & pinch-to-zoom tracking
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; startScale: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const next = {
        w: Math.max(1, el.clientWidth),
        h: Math.max(1, el.clientHeight),
      };
      stageSizeRef.current = next;
      setStageSize((prev) =>
        prev.w === next.w && prev.h === next.h ? prev : next
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sourceMedia, mode]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Lütfen geçerli bir görsel dosyası seç.');
      return;
    }
    setErrorMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const img = await loadImage(dataUrl);
      setSourceMedia(dataUrl);
      setImgSize({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
      setTransform(DEFAULT_TRANSFORM);
      setFilterId('normal');
      setBrightness(1);
    } catch {
      setErrorMsg('Görsel okunamadı. Farklı bir fotoğraf dene.');
    }
  };

  const handleDetectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setErrorMsg('Tarayıcın konum özelliğini desteklemiyor.');
      return;
    }
    setErrorMsg(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void reverseGeocodeLabel(pos.coords.latitude, pos.coords.longitude)
          .then((label) => {
            setLocation(label);
            setLocationOpen(true);
          })
          .finally(() => setLocating(false));
      },
      () => {
        setLocating(false);
        setErrorMsg('Konum izni alınamadı. Konumu elle yazabilirsin.');
        setLocationOpen(true);
      },
      { timeout: 8000, enableHighAccuracy: false }
    );
  }, []);

  const clampScale = (s: number) => Math.min(3.5, Math.max(0.5, Number(s.toFixed(2))));

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'photo' || !sourceMedia) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchRef.current = { dist: Math.max(1, dist), startScale: transform.scale };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'photo' || !sourceMedia) return;
    const prev = pointersRef.current.get(e.pointerId);
    if (!prev) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const ratio = dist / pinchRef.current.dist;
      const nextScale = clampScale(pinchRef.current.startScale * ratio);
      setTransform((t) => ({ ...t, scale: nextScale }));
      return;
    }

    if (pointersRef.current.size === 1) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      const { w, h } = stageSizeRef.current;
      setTransform((t) => ({
        ...t,
        offsetX: Math.max(-0.9, Math.min(0.9, t.offsetX + dx / w)),
        offsetY: Math.max(-0.9, Math.min(0.9, t.offsetY + dy / h)),
      }));
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (mode !== 'photo' || !sourceMedia) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    setTransform((t) => ({ ...t, scale: clampScale(t.scale + delta) }));
  };

  const activeFilterCss = buildFilterString(filterId, brightness);
  const activeGradient = TEXT_GRADIENTS.find((g) => g.id === gradientId) ?? TEXT_GRADIENTS[0];
  const activeFontCfg = FONT_STYLES.find((f) => f.id === fontStyle) ?? FONT_STYLES[0];

  const isQuarterTurn = transform.rotation % 180 !== 0;
  const effW = isQuarterTurn ? imgSize.h : imgSize.w;
  const effH = isQuarterTurn ? imgSize.w : imgSize.h;
  const stageW = stageSize.w;
  const stageH = stageSize.h;
  const basePreviewScale =
    transform.fit === 'cover'
      ? Math.max(stageW / effW, stageH / effH)
      : Math.min(stageW / effW, stageH / effH);
  const previewDrawW = imgSize.w * basePreviewScale * transform.scale;
  const previewDrawH = imgSize.h * basePreviewScale * transform.scale;

  const canPublish = mode === 'photo' ? Boolean(sourceMedia) : textContent.trim().length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPublish) {
      setErrorMsg(
        mode === 'photo'
          ? 'Paylaşmak için önce bir fotoğraf seç.'
          : 'Paylaşmak için hikayene bir yazı yaz.'
      );
      return;
    }
    setPublishing(true);
    setErrorMsg(null);
    try {
      const renderedMedia =
        mode === 'photo' && sourceMedia
          ? await exportStoryCanvas(sourceMedia, transform, activeFilterCss)
          : exportTextStoryCanvas(textContent, gradientId, fontStyle);
      const nowMs = Date.now();
      onPublish({
        id: `st-self-${nowMs}`,
        media: renderedMedia,
        time: 'Az önce',
        music: '',
        location: location.trim(),
        caption: caption.trim(),
        audience,
        createdAtMs: nowMs,
        durationHours,
        expiresAtMs: nowMs + durationHours * 60 * 60 * 1000,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Hikaye görseli hazırlanamadı.'
      );
      setPublishing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hikaye Oluştur"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="skynet-backdrop-in fixed inset-0 z-50 bg-black/95 flex items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="skynet-modal-in relative w-full h-dvh sm:h-[92dvh] sm:max-h-[860px] sm:w-auto sm:aspect-[9/16] sm:rounded-[28px] bg-[#08090d] sm:border sm:border-outline-variant overflow-hidden flex flex-col shadow-2xl"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFile}
          className="hidden"
        />

        {/* Full-height 9:16 Interactive Canvas Stage */}
        <div
          ref={stageRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          onWheel={handleWheel}
          className={`relative flex-1 min-h-0 overflow-hidden select-none ${
            mode === 'photo' && sourceMedia
              ? 'touch-none cursor-grab active:cursor-grabbing'
              : 'flex items-center justify-center'
          }`}
          style={
            mode === 'text'
              ? {
                  background: `linear-gradient(135deg, ${activeGradient.from} 0%, ${activeGradient.via} 50%, ${activeGradient.to} 100%)`,
                }
              : undefined
          }
        >
          {mode === 'text' ? (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(255,255,255,0.16),transparent_60%)]"
              />
              <textarea
                value={textContent}
                onChange={(e) => setTextContent(e.target.value)}
                maxLength={240}
                rows={5}
                placeholder="Ne düşünüyorsun?"
                aria-label="Hikaye metni"
                className={`relative z-10 w-full max-w-[84%] bg-transparent text-center text-white placeholder:text-white/55 resize-none focus:outline-none leading-snug drop-shadow-md ${
                  textContent.length > 140
                    ? 'text-[19px]'
                    : textContent.length > 75
                      ? 'text-[23px]'
                      : 'text-[28px]'
                } ${activeFontCfg.className}`}
              />
              {location.trim() && (
                <div className="pointer-events-none absolute top-20 left-4 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/15 text-[12px] text-white shadow">
                  <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="max-w-[220px] truncate">{location.trim()}</span>
                </div>
              )}
              <span className="pointer-events-none absolute bottom-3 right-4 text-[11px] text-white/60 tabular-nums">
                {textContent.length}/240
              </span>
            </>
          ) : sourceMedia ? (
            <>
              {/* Blurred backdrop when fitted */}
              {transform.fit === 'contain' && (
                <img
                  src={sourceMedia}
                  alt=""
                  aria-hidden="true"
                  draggable={false}
                  style={{ filter: `blur(24px) brightness(0.45) ${activeFilterCss !== 'none' ? activeFilterCss : ''}` }}
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-55 scale-110"
                />
              )}

              {/* User's draggable/zoomable/rotatable/filtered image */}
              <img
                src={sourceMedia}
                alt="Hikaye önizleme"
                draggable={false}
                style={{
                  width: `${previewDrawW}px`,
                  height: `${previewDrawH}px`,
                  left: `calc(50% + ${transform.offsetX * 100}%)`,
                  top: `calc(50% + ${transform.offsetY * 100}%)`,
                  transform: `translate(-50%, -50%) rotate(${transform.rotation}deg)`,
                  filter: activeFilterCss,
                  maxWidth: 'none',
                  maxHeight: 'none',
                }}
                className="pointer-events-none absolute select-none"
              />

              {/* Subtle readability scrims */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 via-black/30 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
              />

              {location.trim() && (
                <div className="pointer-events-none absolute top-20 left-4 z-10 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-[12px] text-white shadow">
                  <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                  <span className="max-w-[220px] truncate">{location.trim()}</span>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-col items-center text-center gap-4 px-8">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-20 h-20 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-primary flex items-center justify-center active:scale-95 transition-all cursor-pointer"
              >
                <ImagePlus className="w-8 h-8" />
              </button>
              <div className="flex flex-col gap-1">
                <h2 className="text-[18px] font-semibold text-white">
                  Kendi fotoğrafını seç
                </h2>
                <p className="text-[13px] text-on-surface-variant max-w-[240px]">
                  Filtre, parlaklık ve kadraj ayarlarıyla hikayeni hazırla ya da Yazı moduna geç.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-1 px-6 py-3 rounded-full bg-primary hover:bg-primary-hover text-white text-[14px] font-semibold active:scale-95 transition-all cursor-pointer"
              >
                Galeriden Seç
              </button>
            </div>
          )}

          {/* Top Bar */}
          <div className="absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-2 px-4 pt-4">
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="w-10 h-10 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/80 active:scale-95 transition-all cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Mode Toggle: Fotoğraf | Yazı */}
            <div className="inline-flex items-center p-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15">
              <button
                type="button"
                onClick={() => {
                  setMode('photo');
                  setErrorMsg(null);
                }}
                className={`h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'photo'
                    ? 'bg-primary text-white'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Fotoğraf</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('text');
                  setErrorMsg(null);
                }}
                className={`h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  mode === 'text'
                    ? 'bg-primary text-white'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Type className="w-3.5 h-3.5" />
                <span>Yazı</span>
              </button>
            </div>

            {/* Spacer / Font style quick switcher */}
            {mode === 'text' ? (
              <button
                type="button"
                onClick={() => {
                  const idx = FONT_STYLES.findIndex((f) => f.id === fontStyle);
                  setFontStyle(FONT_STYLES[(idx + 1) % FONT_STYLES.length].id);
                }}
                aria-label="Yazı tipini değiştir"
                title={`Yazı tipi: ${activeFontCfg.label}`}
                className="h-10 px-3 rounded-full bg-black/55 backdrop-blur-md border border-white/15 flex items-center justify-center text-[12px] font-semibold text-white hover:bg-black/80 cursor-pointer shrink-0"
              >
                {activeFontCfg.label}
              </button>
            ) : (
              <div className="w-10 h-10 shrink-0" />
            )}
          </div>

          {/* Photo Transform Quick Toolbar */}
          {mode === 'photo' && sourceMedia && (
            <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Fotoğrafı değiştir"
                title="Değiştir"
                className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/85 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setTransform((t) => ({
                    ...t,
                    fit: t.fit === 'cover' ? 'contain' : 'cover',
                    offsetX: 0,
                    offsetY: 0,
                    scale: 1,
                  }))
                }
                aria-label={transform.fit === 'cover' ? 'Sığdır' : 'Doldur'}
                title={transform.fit === 'cover' ? 'Tam sığdır' : 'Ekranı doldur'}
                className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/85 cursor-pointer"
              >
                {transform.fit === 'cover' ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() =>
                  setTransform((t) => ({
                    ...t,
                    rotation: (t.rotation + 90) % 360,
                  }))
                }
                aria-label="90 derece döndür"
                className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/85 cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setTransform(DEFAULT_TRANSFORM);
                  setFilterId('normal');
                  setBrightness(1);
                }}
                aria-label="Sıfırla"
                className="w-9 h-9 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white hover:bg-black/85 cursor-pointer"
              >
                <Undo2 className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom Controls Overlay */}
        <div className="shrink-0 z-20 bg-[#08090d] border-t border-outline-variant px-4 pt-3 pb-4 flex flex-col gap-2.5 max-h-[46dvh] overflow-y-auto">
          {errorMsg && (
            <p className="text-[12px] text-primary bg-primary/10 border border-primary/30 rounded-[12px] px-3 py-2 text-center">
              {errorMsg}
            </p>
          )}

          {/* Text Mode: Gradient Picker */}
          {mode === 'text' && (
            <div className="flex items-center justify-between gap-2">
              {TEXT_GRADIENTS.map((g) => {
                const selected = gradientId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    aria-label={g.label}
                    title={g.label}
                    onClick={() => setGradientId(g.id)}
                    style={{
                      background: `linear-gradient(135deg, ${g.from}, ${g.via}, ${g.to})`,
                    }}
                    className={`flex-1 h-9 rounded-full transition-all cursor-pointer ${
                      selected
                        ? 'ring-2 ring-white ring-offset-2 ring-offset-[#08090d] scale-[1.03]'
                        : 'opacity-75 hover:opacity-100 border border-white/15'
                    }`}
                  />
                );
              })}
            </div>
          )}

          {/* Photo Mode: Filter Pills + Brightness & Zoom Sliders */}
          {mode === 'photo' && sourceMedia && (
            <>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {STORY_FILTERS.map((f) => {
                  const active = filterId === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterId(f.id)}
                      className={`h-7 px-3 rounded-full border text-[11px] font-medium shrink-0 transition-colors cursor-pointer ${
                        active
                          ? 'bg-primary/20 border-primary text-white'
                          : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center gap-2">
                  <Sun className="w-3.5 h-3.5 text-highlight-yellow shrink-0" />
                  <input
                    type="range"
                    min={0.6}
                    max={1.4}
                    step={0.02}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                    aria-label="Parlaklık"
                    className="flex-1 accent-[#ff005e] cursor-pointer"
                  />
                  <span className="text-[11px] text-on-surface-variant tabular-nums w-9 text-right shrink-0">
                    {Math.round(brightness * 100)}%
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setTransform((t) => ({ ...t, scale: clampScale(t.scale - 0.15) }))
                    }
                    aria-label="Uzaklaştır"
                    className="w-6 h-6 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-white shrink-0 cursor-pointer"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={0.5}
                    max={3.5}
                    step={0.05}
                    value={transform.scale}
                    onChange={(e) =>
                      setTransform((t) => ({
                        ...t,
                        scale: clampScale(Number(e.target.value)),
                      }))
                    }
                    aria-label="Yakınlaştırma"
                    className="flex-1 accent-[#ff005e] cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setTransform((t) => ({ ...t, scale: clampScale(t.scale + 0.15) }))
                    }
                    aria-label="Yakınlaştır"
                    className="w-6 h-6 rounded-full bg-surface-container flex items-center justify-center text-on-surface-variant hover:text-white shrink-0 cursor-pointer"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-[11px] text-on-surface-variant tabular-nums w-8 text-right shrink-0">
                    {transform.scale.toFixed(1)}x
                  </span>
                </div>
              </div>
            </>
          )}

          {/* Duration & Audience Compact Row */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-full bg-surface-container border border-outline-variant shrink-0">
              <Clock className="w-3.5 h-3.5 text-on-surface-variant ml-2 mr-0.5" />
              {DURATION_OPTIONS.map((hrs) => {
                const active = durationHours === hrs;
                return (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setDurationHours(hrs)}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-primary text-white'
                        : 'text-on-surface-variant hover:text-white'
                    }`}
                  >
                    {hrs} sa
                  </button>
                );
              })}
            </div>

            <div className="flex-1 grid grid-cols-2 gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setAudience('all')}
                className={`h-8 px-2 rounded-full border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer truncate ${
                  audience === 'all'
                    ? 'bg-primary/20 border-primary text-white'
                    : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                }`}
              >
                <Globe className="w-3 h-3 shrink-0" />
                <span className="truncate">Herkes</span>
              </button>
              <button
                type="button"
                onClick={() => setAudience('close_friends')}
                className={`h-8 px-2 rounded-full border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors cursor-pointer truncate ${
                  audience === 'close_friends'
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                    : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                }`}
              >
                <Star className="w-3 h-3 shrink-0" />
                <span className="truncate">Yakın ({closeFriendsCount})</span>
              </button>
            </div>
          </div>

          {audience === 'close_friends' && closeFriendsCount === 0 && (
            <p className="text-[11px] text-emerald-300/90 text-center -mt-1">
              Listen boş — profilinden yakın arkadaş ekleyebilirsin.
            </p>
          )}

          {/* Location Input (collapsed unless opened) */}
          {locationOpen ? (
            <div className="flex items-center gap-2">
              <div className="relative flex-1 flex items-center">
                <MapPin className="w-4 h-4 text-primary absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  maxLength={60}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Konum yaz (ör. Kadıköy, İstanbul)"
                  className="w-full rounded-full bg-surface-container border border-outline-variant pl-8 pr-8 py-1.5 text-[12px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
                />
                {location && (
                  <button
                    type="button"
                    onClick={() => setLocation('')}
                    aria-label="Konumu temizle"
                    className="absolute right-2 w-5 h-5 rounded-full flex items-center justify-center text-on-surface-variant hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={locating}
                aria-label="Mevcut konumumu al"
                className="h-8 px-2.5 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-[11px] font-medium text-white flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
              >
                {locating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5 text-primary" />
                )}
                <span>GPS</span>
              </button>
            </div>
          ) : null}

          {/* Caption, Location shortcut & Publish */}
          <div className="flex items-center gap-2">
            {!locationOpen && (
              <button
                type="button"
                onClick={() => setLocationOpen(true)}
                aria-label="Konum ekle"
                title={location.trim() || 'Konum ekle'}
                className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  location.trim()
                    ? 'bg-primary/15 border-primary text-primary'
                    : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-white'
                }`}
              >
                <MapPin className="w-4 h-4" />
              </button>
            )}
            <input
              type="text"
              maxLength={120}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Hikayene bir not yaz..."
              className="flex-1 min-w-0 rounded-full bg-surface-container border border-outline-variant px-4 py-2.5 text-[13px] text-white placeholder:text-on-surface-variant focus:outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={!canPublish || publishing}
              className="h-10 px-5 rounded-full bg-primary hover:bg-primary-hover disabled:opacity-50 text-white font-semibold text-[13px] flex items-center gap-1.5 shrink-0 active:scale-95 transition-all cursor-pointer"
            >
              {publishing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>{publishing ? 'Hazırlanıyor' : 'Paylaş'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
