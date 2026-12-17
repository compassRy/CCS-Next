import { useEffect, useRef, useState, type RefObject } from 'react';

interface UsePullToRefreshOptions {
  containerRef: RefObject<HTMLElement | null>;
  refreshing: boolean;
  disabled?: boolean;
  enabled?: boolean;
  threshold?: number;
  maxPull?: number;
  onRefresh: () => void | Promise<void>;
}

function hasScrolledVerticalAncestor(target: EventTarget | null, boundary: HTMLElement): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    if (node.scrollTop > 0) {
      const style = window.getComputedStyle(node);
      if (style.overflowY === 'auto' || style.overflowY === 'scroll') {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

export function usePullToRefresh({
  containerRef,
  refreshing,
  disabled = false,
  enabled = true,
  threshold = 62,
  maxPull = 88,
  onRefresh,
}: UsePullToRefreshOptions) {
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const refreshingRef = useRef(refreshing);
  refreshingRef.current = refreshing;

  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;

  const pullDistanceRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const el = containerRef.current;
    if (!el) return;

    let startX = 0;
    let startY = 0;
    let tracking = false;
    let engaged = false;
    let cancelled = false;

    const reset = () => {
      tracking = false;
      engaged = false;
      cancelled = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
      setIsPulling(false);
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (disabledRef.current || refreshingRef.current || e.touches.length !== 1) return;
      if (el.scrollTop > 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [data-no-ptr]')) return;
      if (hasScrolledVerticalAncestor(target, el)) return;

      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      tracking = true;
      engaged = false;
      cancelled = false;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!tracking || cancelled || disabledRef.current || refreshingRef.current) return;
      if (e.touches.length !== 1) {
        reset();
        return;
      }

      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;

      if (!engaged) {
        if (el.scrollTop > 1) {
          cancelled = true;
          return;
        }
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (dy <= 0 || Math.abs(dx) > dy * 0.85) {
          cancelled = true;
          return;
        }
        engaged = true;
        setIsPulling(true);
      }

      if (dy <= 0) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }

      const damped = Math.min(maxPull, maxPull * (1 - Math.exp(-dy / 135)));
      pullDistanceRef.current = damped;
      setPullDistance(damped);
    };

    const handleTouchEnd = () => {
      if (!tracking) return;
      const shouldRefresh =
        engaged &&
        !cancelled &&
        pullDistanceRef.current >= threshold &&
        !refreshingRef.current &&
        !disabledRef.current;
      reset();
      if (shouldRefresh) {
        void onRefreshRef.current();
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchEnd);
    };
  }, [containerRef, enabled, maxPull, threshold]);

  return {
    pullDistance,
    isPulling,
    isReady: pullDistance >= threshold,
  };
}
