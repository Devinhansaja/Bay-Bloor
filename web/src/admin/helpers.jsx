import { useEffect, useRef, useState } from "react";
import { money } from "../shared/format.js";
import { prefersReducedMotion } from "../shared/hooks.js";

export const cents = (n) => money((n || 0) / 100);

/** Sets the order in which cards animate in. */
export const order = (i) => ({ "--i": Math.min(i, 12) });

/** A number that counts up to its new value. */
export function CountUp({ value, format = String }) {
  const [shown, setShown] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    const from = last.current;
    last.current = value;
    setShown(value); // the right number is there even if the animation can't run
    if (from === value || prefersReducedMotion()) return undefined;
    let frame = 0;
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(Math.max((now - start) / 900, 0), 1);
      setShown(t === 1 ? value : Math.round(from + (value - from) * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <b>{format(shown)}</b>;
}
