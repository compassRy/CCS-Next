import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, animate, motion, useMotionValue } from 'framer-motion';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}

export function BottomSheet({ open, onClose, wide = false, children }: BottomSheetProps) {
  const [isWide, setIsWide] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : false
  );
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dragY = useMotionValue(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e: MediaQueryListEvent) => setIsWide(e.matches);
    setIsWide(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!open) return;
    dragY.set(0);
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, dragY]);

  useEffect(() => {
    if (!open || isWide) return;
    const panel = panelRef.current;
    if (!panel) return;

    let startY = 0;
    let startX = 0;
    let startTime = 0;
    let fromHandle = false;
    let canPull = false;
    let pulling = false;
    let lastDy = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      const scrollEl = scrollRef.current;
      const handleEl = handleRef.current;
      startY = t.clientY;
      startX = t.clientX;
      startTime = Date.now();
      lastDy = 0;
      fromHandle = Boolean(handleEl && e.target instanceof Node && handleEl.contains(e.target));
      canPull = fromHandle || !scrollEl || scrollEl.scrollTop <= 1;
      pulling = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!canPull || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;

      if (!pulling) {
        if (Math.abs(dx) > Math.abs(dy) && !fromHandle) {
          canPull = false;
          return;
        }
        if (dy < -4 && !fromHandle) {
          canPull = false;
          return;
        }
        const scrollEl = scrollRef.current;
        if (dy > 6 && (fromHandle || !scrollEl || scrollEl.scrollTop <= 1)) {
          pulling = true;
        }
      }

      if (pulling) {
        if (e.cancelable) e.preventDefault();
        lastDy = Math.max(0, dy);
        dragY.set(lastDy);
      }
    };

    const finishDrag = () => {
      if (!pulling) {
        canPull = false;
        return;
      }
      pulling = false;
      canPull = false;
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocity = lastDy / elapsed; // px per ms
      if (lastDy > 80 || (lastDy > 28 && velocity > 0.45)) {
        onCloseRef.current();
      } else {
        animate(dragY, 0, { type: 'spring', stiffness: 420, damping: 36 });
      }
    };

    panel.addEventListener('touchstart', onTouchStart, { passive: true });
    panel.addEventListener('touchmove', onTouchMove, { passive: false });
    panel.addEventListener('touchend', finishDrag, { passive: true });
    panel.addEventListener('touchcancel', finishDrag, { passive: true });

    return () => {
      panel.removeEventListener('touchstart', onTouchStart);
      panel.removeEventListener('touchmove', onTouchMove);
      panel.removeEventListener('touchend', finishDrag);
      panel.removeEventListener('touchcancel', finishDrag);
    };
  }, [open, isWide, dragY]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
        >
          <motion.div
            ref={panelRef}
            className={`sheet-panel ${wide ? 'sheet-wide' : ''}`}
            style={isWide ? undefined : { y: dragY }}
            initial={isWide ? { opacity: 0, scale: 0.96, y: 10 } : { y: '100%' }}
            animate={isWide ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
            exit={isWide ? { opacity: 0, scale: 0.97, y: 8 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div ref={handleRef} className="sheet-handle-bar">
              <div className="sheet-handle" />
            </div>
            <div ref={scrollRef} className="sheet-scroll">
              {children}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
