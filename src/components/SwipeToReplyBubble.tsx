import { useRef, useState } from 'react';
import { CornerUpLeft } from 'lucide-react';

interface SwipeToReplyBubbleProps {
  children: React.ReactNode;
  onReply: () => void;
  disabled?: boolean;
  className?: string;
}

const TRIGGER_THRESHOLD = 56;
const MAX_PULL = 78;

export function SwipeToReplyBubble({
  children,
  onReply,
  disabled = false,
  className = '',
}: SwipeToReplyBubbleProps) {
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const stateRef = useRef<{
    active: boolean;
    locked: 'h' | 'v' | null;
    startX: number;
    startY: number;
    triggered: boolean;
  }>({
    active: false,
    locked: null,
    startX: 0,
    startY: 0,
    triggered: false,
  });

  const reset = () => {
    stateRef.current.active = false;
    stateRef.current.locked = null;
    stateRef.current.triggered = false;
    setDragging(false);
    setOffsetX(0);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (disabled || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, a, [data-no-swipe="true"]')) return;
    const t = e.touches[0];
    stateRef.current = {
      active: true,
      locked: null,
      startX: t.clientX,
      startY: t.clientY,
      triggered: false,
    };
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const s = stateRef.current;
    if (!s.active || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - s.startX;
    const dy = t.clientY - s.startY;

    if (!s.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.35) {
        s.locked = 'h';
        setDragging(true);
      } else {
        s.locked = 'v';
        s.active = false;
        return;
      }
    }

    if (s.locked !== 'h') return;
    const clamped = Math.max(-MAX_PULL, Math.min(0, dx * 0.85));
    setOffsetX(clamped);

    if (!s.triggered && clamped <= -TRIGGER_THRESHOLD) {
      s.triggered = true;
      try {
        navigator.vibrate?.(12);
      } catch {
        // ignore vibration unsupported
      }
    } else if (s.triggered && clamped > -TRIGGER_THRESHOLD) {
      s.triggered = false;
    }
  };

  const handleTouchEnd = () => {
    const shouldReply = stateRef.current.locked === 'h' && stateRef.current.triggered;
    reset();
    if (shouldReply) onReply();
  };

  const progress = Math.min(1, Math.abs(offsetX) / TRIGGER_THRESHOLD);
  const ready = Math.abs(offsetX) >= TRIGGER_THRESHOLD;

  return (
    <div
      className={`relative w-full ${className}`}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={reset}
    >
      {/* Reply icon peeking in from the right */}
      {offsetX < -4 && (
        <div
          aria-hidden="true"
          style={{
            opacity: progress,
            transform: `translateY(-50%) scale(${0.7 + progress * 0.3})`,
          }}
          className={`pointer-events-none absolute right-1 top-1/2 w-8 h-8 rounded-full flex items-center justify-center border transition-colors ${
            ready
              ? 'bg-primary border-primary text-white shadow-[0_0_12px_rgba(255,0,102,0.45)]'
              : 'bg-surface-container border-outline-variant text-on-surface-variant'
          }`}
        >
          <CornerUpLeft className="w-4 h-4" />
        </div>
      )}

      <div
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="w-full"
      >
        {children}
      </div>
    </div>
  );
}
