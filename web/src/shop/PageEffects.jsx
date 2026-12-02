import { Fragment, useEffect, useRef, useState } from "react";
import { cx } from "../shared/format.js";
import { prefersReducedMotion } from "../shared/hooks.js";
import { showIntro } from "./startup.js";

/** The small "B" that follows the mouse. */
export function Cursor() {
  const ref = useRef(null);
  useEffect(() => {
    if (!matchMedia("(pointer: fine)").matches) return undefined;
    const dot = ref.current;
    const page = document.documentElement;
    let x = 0, y = 0, tx = 0, ty = 0, frame = 0;
    const follow = () => {
      x += (tx - x) * 0.2;
      y += (ty - y) * 0.2;
      dot.style.translate = `${x}px ${y}px`;
      frame = Math.abs(tx - x) + Math.abs(ty - y) > 0.3 ? requestAnimationFrame(follow) : 0;
    };
    const onMove = (e) => {
      // Sit just below and right of the real pointer, so it never hides what you click.
      tx = e.clientX + 22;
      ty = e.clientY + 22;
      if (!dot.classList.contains("on")) { x = tx; y = ty; }
      const hot = Boolean(e.target.closest?.("a, button, input"));
      if (hot) { tx = e.clientX; ty = e.clientY; }
      dot.classList.toggle("grow", hot);
      dot.classList.toggle("on", !prefersReducedMotion() && !document.querySelector("dialog[open]"));
      frame ||= requestAnimationFrame(follow);
    };
    const onLeave = () => dot.classList.remove("on");
    addEventListener("pointermove", onMove, { passive: true });
    page.addEventListener("pointerleave", onLeave);
    return () => {
      removeEventListener("pointermove", onMove);
      page.removeEventListener("pointerleave", onLeave);
      cancelAnimationFrame(frame);
    };
  }, []);
  return <div className="cursor" ref={ref} aria-hidden="true">B</div>;
}

/** The opening screen with the gold coin. */
export function Intro() {
  const [visible, setVisible] = useState(showIntro);
  useEffect(() => {
    const timer = setTimeout(() => setVisible(false), 2400);
    return () => clearTimeout(timer);
  }, []);
  return visible && <div className="intro" aria-hidden="true"><img src="/images/logo.png" alt="" /></div>;
}

/** A section with the "reveal" spacing. */
export function Reveal({ as: Tag = "section", className, children, ...props }) {
  return <Tag {...props} className={cx(className, "reveal")}>{children}</Tag>;
}

/** A heading with each line on its own row. */
export function LinesHeading({ lines, className }) {
  return (
    <h2 data-lines="" className={className}>
      {lines.map((line, i) => <span className="line" key={i}><span>{line}</span></span>)}
    </h2>
  );
}

/** Text with a line break between its parts. */
export function Lines({ of }) {
  return of.map((line, i) => <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>);
}

const TYPED = "h2:not([data-lines]), .eyebrow, .zoom-word, .wordmark, .made-by-name";
const BIG = ".zoom-word, .wordmark"; // the store's name in large letters: typed more slowly

/** Types one line of words after `delay` ms. Returns how long the typing takes. */
function typeOne(el, { delay = 0, perChar = 55, most = 1700, last = true } = {}) {
  const chars = el.textContent.trim().length;
  const range = document.createRange();
  range.selectNodeContents(el);
  const text = range.getBoundingClientRect();
  const box = el.getBoundingClientRect();
  if (!chars || !text.width) return 0;
  const time = Math.min(chars * perChar, most);
  el.style.setProperty("--type-start", `${Math.max(0, box.right - text.left)}px`);
  el.style.setProperty("--type-end", `${Math.max(0, box.right - text.right)}px`);
  el.style.setProperty("--caret-start", `${text.left - box.left}px`);
  el.style.setProperty("--caret-end", `${text.right - box.left}px`);
  el.style.setProperty("--type-steps", Math.min(chars, 60));
  el.style.setProperty("--type-time", `${time}ms`);
  el.style.setProperty("--type-delay", `${delay}ms`);
  el.classList.add("typing");
  // The cursor moves on to the next line, and blinks a little after the last line, then goes.
  setTimeout(() => el.classList.remove("typing"), delay + time + (last ? 1400 : 0));
  return time;
}

/**
 * The headings in a section appear letter by letter, as if typed, with a blinking cursor.
 * Headings set in lines are typed one line after another. Only styles change, so the words React wrote are left alone.
 */
function typeIn(section) {
  const found = [...(section.matches(TYPED) ? [section] : []), ...section.querySelectorAll(TYPED)];
  for (const el of found) {
    // The name over the three photos waits for the photos to come in.
    typeOne(el, el.matches(BIG) ? { perChar: 150, most: 2600, delay: el.matches(".zoom-word") ? 900 : 0 } : {});
  }
  for (const heading of section.querySelectorAll("h2[data-lines]")) {
    const lines = [...heading.querySelectorAll(".line > span")];
    let delay = 0;
    lines.forEach((line, i) => { delay += typeOne(line, { delay, perChar: 110, most: 1600, last: i === lines.length - 1 }); });
  }
}

/**
 * Sections lower down the page fade and rise in as they are scrolled to, and their headings type themselves out.
 * Sections that are already on screen when the page opens show at once. Visitors who prefer less motion see no effect.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (prefersReducedMotion() || !("IntersectionObserver" in window)) return undefined;
    const watcher = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("seen");
        typeIn(entry.target);
        watcher.unobserve(entry.target);
      }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.01 });

    const prepare = (el) => {
      if (el.dataset.revealReady || !(el instanceof HTMLElement)) return;
      el.dataset.revealReady = "1";
      if (el.getBoundingClientRect().top < innerHeight) { el.classList.add("seen"); return; } // already in view: no waiting
      el.classList.add("will-reveal");
      watcher.observe(el);
    };
    const parts = () => document.querySelectorAll("main > *, footer > *");
    parts().forEach(prepare);
    // Offers and the gallery arrive a moment after the page opens.
    const added = new MutationObserver(() => parts().forEach(prepare));
    const main = document.querySelector("main");
    if (main) added.observe(main, { childList: true });
    // At the very bottom, the last parts can't scroll any higher, so show whatever is left.
    const onScroll = () => {
      if (scrollY + innerHeight < document.documentElement.scrollHeight - 60) return;
      document.querySelectorAll(".will-reveal:not(.seen)").forEach((el) => { el.classList.add("seen"); typeIn(el); watcher.unobserve(el); });
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => { watcher.disconnect(); added.disconnect(); removeEventListener("scroll", onScroll); };
  }, []);
  return null;
}
