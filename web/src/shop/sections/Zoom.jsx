import { useEffectEvent, useLayoutEffect, useRef } from "react";
import { clamp, cx } from "../../shared/format.js";
import { useLayoutChange, useReducedMotion, useScrollFrame } from "../../shared/hooks.js";

/** Three photos. The middle one grows to fill the screen while the page scrolls. */
export default function Zoom() {
  const reduced = useReducedMotion();
  const section = useRef(null), left = useRef(null), centre = useRef(null), photo = useRef(null);
  const right = useRef(null), word = useRef(null), caption = useRef(null);

  function update() {
    if (reduced) return;
    const r = section.current.getBoundingClientRect();
    if (r.bottom < -100 || r.top > innerHeight + 100) return;
    const p = clamp(-r.top / (r.height - innerHeight));
    const closed = 1 - clamp(p / 0.55);
    const narrow = innerWidth <= 900;
    centre.current.style.clipPath = `inset(${closed * 20}% ${closed * (narrow ? 18 : 10)}% round ${closed * 20}px)`;
    photo.current.style.scale = 1 + closed * 0.25;
    left.current.style.translate = `${-closed * 130}% 0`;
    right.current.style.translate = `${closed * 130}% 0`;
    word.current.style.translate = `${-50 + (0.7 - p) * 55}% -50%`;
    word.current.style.opacity = clamp((p - 0.35) / 0.2);
    caption.current.style.opacity = clamp((p - 0.7) / 0.15);
  }
  useScrollFrame(update);
  useLayoutChange(update);

  const onMotionChange = useEffectEvent(() => {
    if (reduced) [left, centre, photo, right, word, caption].forEach((ref) => ref.current.removeAttribute("style"));
    else update();
  });
  useLayoutEffect(() => { onMotionChange(); }, [reduced]);

  return (
    <section ref={section} className={cx("zoom", !reduced && "live")} id="zoom" aria-label="Bay and Bloor, style for every moment">
      <div className="zoom-pin">
        <div ref={left} className="zoom-panel side left"><img src="/images/products/473-1.jpg" alt="" /></div>
        <div ref={centre} className="zoom-panel center"><img ref={photo} src="/images/products/442-1.jpg" alt="" /></div>
        <div ref={right} className="zoom-panel side right"><img src="/images/products/475-1.jpg" alt="" /></div>
        <p ref={word} className="zoom-word" aria-hidden="true">BAY &amp; BLOOR</p>
        <p ref={caption} className="zoom-caption">Style for every moment.</p>
      </div>
    </section>
  );
}
