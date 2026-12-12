import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';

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
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 480) {
      onClose();
    }
  };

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
            className={`sheet-panel ${wide ? 'sheet-wide' : ''}`}
            initial={isWide ? { opacity: 0, scale: 0.96, y: 10 } : { y: '100%' }}
            animate={isWide ? { opacity: 1, scale: 1, y: 0 } : { y: 0 }}
            exit={isWide ? { opacity: 0, scale: 0.97, y: 8 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34, mass: 0.9 }}
            drag={isWide ? false : 'y'}
            dragConstraints={isWide ? undefined : { top: 0, bottom: 0 }}
            dragElastic={isWide ? undefined : { top: 0.06, bottom: 0.5 }}
            onDragEnd={isWide ? undefined : handleDragEnd}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-handle-bar">
              <div className="sheet-handle" />
            </div>
            <div className="sheet-scroll">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
