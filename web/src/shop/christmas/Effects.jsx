import { useEffect, useRef, useSyncExternalStore } from "react";
import { useReducedMotion } from "../../shared/hooks.js";
import { christmas } from "./season.js";

/* ---------- On and off, remembered for next time ---------- */
const KEY = "bayandbloor-christmas-effects";
const listeners = new Set();
const subscribe = (notify) => { listeners.add(notify); return () => listeners.delete(notify); };
let on = true;
try { on = localStorage.getItem(KEY) !== "off"; } catch { /* storage unavailable */ }

function setOn(next) {
  on = next;
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* storage unavailable */ }
  listeners.forEach((notify) => notify());
}
const useEffectsOn = () => useSyncExternalStore(subscribe, () => on);

/* ---------- Snow ---------- */
const SNOW = { light: "rgb(120 150 185 / .5)", dark: "rgb(255 255 255 / .7)", night: "rgb(236 214 178 / .4)" };

function Snow() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext("2d");
    let width = 0, height = 0, flakes = [], frame = 0, last = 0;

    const newFlake = (y) => ({
      x: Math.random() * width, y, size: 1 + Math.random() * 2.4, speed: 18 + Math.random() * 34, sway: Math.random() * Math.PI * 2,
    });
    const resize = () => {
      if (innerWidth === width && Math.abs(innerHeight - height) < 120 && flakes.length) return; // a phone's toolbar moved
      const sharpness = Math.min(devicePixelRatio || 1, 1.5);
      width = innerWidth;
      height = innerHeight;
      canvas.width = width * sharpness;
      canvas.height = height * sharpness;
      context.setTransform(sharpness, 0, 0, sharpness, 0, 0);
      flakes = Array.from({ length: Math.min(70, Math.round(width / 16)) }, () => newFlake(Math.random() * height));
    };
    const draw = (now) => {
      const seconds = Math.min((now - last) / 1000, 0.05); // no jump after the tab was hidden
      last = now;
      context.clearRect(0, 0, width, height);
      context.fillStyle = SNOW[document.documentElement.dataset.theme] || SNOW.light;
      for (const flake of flakes) {
        flake.y += flake.speed * seconds;
        flake.sway += seconds;
        if (flake.y > height + 5) Object.assign(flake, newFlake(-5));
        context.beginPath();
        context.arc(flake.x + Math.sin(flake.sway) * 14, flake.y, flake.size, 0, Math.PI * 2);
        context.fill();
      }
      frame = requestAnimationFrame(draw);
    };

    resize();
    addEventListener("resize", resize);
    frame = requestAnimationFrame(draw);
    return () => { removeEventListener("resize", resize); cancelAnimationFrame(frame); };
  }, []);
  return <canvas ref={ref} className="snow" aria-hidden="true" />;
}

/** Snow, and the button that turns the snow off. Visitors who prefer less motion get neither. */
export function ChristmasEffects() {
  const active = useEffectsOn();
  const reduced = useReducedMotion();
  if (!christmas || reduced) return null;
  return (
    <>
      {active && <Snow />}
      <button className="xmas-toggle" aria-pressed={active} aria-label="Christmas effects" title={active ? "Turn off snow" : "Turn on snow"}
        onClick={() => setOn(!active)}><span aria-hidden="true">❄</span></button>
    </>
  );
}

