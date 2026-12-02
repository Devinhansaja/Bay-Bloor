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
