import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";

// The store asked for a site with no animations, so every visitor gets the still version:
// no scroll effects, typing, moving slides, flying photos or theme circle.
// To bring the animations back, use the visitor's own setting below instead.
export const prefersReducedMotion = () => true;
export const useReducedMotion = () => true;

// The visitor's own "reduce motion" setting. The Christmas snow and Santa, which the store wants to keep, follow it.
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
const watchMotion = (notify) => {
  motionQuery.addEventListener("change", notify);
  return () => motionQuery.removeEventListener("change", notify);
};
export const useVisitorWantsLessMotion = () => useSyncExternalStore(watchMotion, () => motionQuery.matches);

/**
 * Repeats an action while the element is on screen and nobody is using it or an open window.
 * The wait starts again when `restart` changes.
 */
export function useAutoplay(ref, ms, action, { restart, enabled = true, threshold = 0.35 } = {}) {
  const reduced = useReducedMotion();
  const run = useEffectEvent(action);
  useEffect(() => {
    if (reduced || !enabled) return undefined;
    let onScreen = false;
    const watcher = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; }, { threshold });
    watcher.observe(ref.current);
    const timer = setInterval(() => {
      const busy = !onScreen || document.hidden || ref.current?.matches(":hover, :focus-within") || document.querySelector("dialog[open]");
      if (!busy) run();
    }, ms);
    return () => { clearInterval(timer); watcher.disconnect(); };
  }, [ref, ms, reduced, enabled, restart, threshold]);
}

/** Runs once at the start, then at most once per frame while scrolling. */
export function useScrollFrame(action) {
  const run = useEffectEvent(action);
  useEffect(() => {
    let frame = 0;
    const queue = () => { frame ||= requestAnimationFrame(() => { frame = 0; run(); }); };
    run();
    addEventListener("scroll", queue, { passive: true });
    return () => { removeEventListener("scroll", queue); cancelAnimationFrame(frame); };
  }, []);
}

/** Left and right swipes on touch screens: calls onSwipe with 1 (next) or -1 (previous). */
export function useSwipe(onSwipe, distance = 45) {
  const start = useRef(null);
  return {
    onTouchStart: (e) => { start.current = e.touches[0].clientX; },
    onTouchEnd: (e) => {
      if (start.current === null) return;
      const moved = e.changedTouches[0].clientX - start.current;
      start.current = null;
      if (Math.abs(moved) > distance) onSwipe(moved < 0 ? 1 : -1);
    },
  };
}
