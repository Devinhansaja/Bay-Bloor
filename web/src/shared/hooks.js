import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";

const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
const watchMotion = (notify) => {
  motionQuery.addEventListener("change", notify);
  return () => motionQuery.removeEventListener("change", notify);
};
export const prefersReducedMotion = () => motionQuery.matches;
export const useReducedMotion = () => useSyncExternalStore(watchMotion, prefersReducedMotion);

/** True from the first time the element scrolls into view. */
export function useInView(threshold = 0.15) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      watcher.disconnect();
    }, { threshold });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, [threshold]);
  return [ref, seen];
}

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

/** Runs when the page layout changes: after a real resize, or when the fonts finish loading. */
export function useLayoutChange(action) {
  const run = useEffectEvent(action);
  useEffect(() => {
    let width = innerWidth, height = innerHeight, timer, active = true;
    const onResize = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        // Phone toolbars change only the height while scrolling. Ignore that.
        if (innerWidth === width && (innerWidth <= 900 || innerHeight === height)) return;
        width = innerWidth;
        height = innerHeight;
        run();
      }, 150);
    };
    addEventListener("resize", onResize);
    document.fonts?.ready.then(() => { if (active) run(); });
    return () => { active = false; clearTimeout(timer); removeEventListener("resize", onResize); };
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
