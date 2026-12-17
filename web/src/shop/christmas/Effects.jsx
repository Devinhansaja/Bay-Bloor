import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useVisitorWantsLessMotion } from "../../shared/hooks.js";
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

/* ---------- Santa's sleigh ---------- */
// One Santa flies left-to-right across the middle of the screen, then waits 15 seconds before flying again.
const GAP_MS = 15_000;
const SPARKLES = [0, 1, 2, 3, 4, 5, 6, 7];

function GlobalSanta() {
  const [flight, setFlight] = useState(0);
  const [flying, setFlying] = useState(false);
  const hasFlown = useRef(false);

  useEffect(() => {
    if (flying) return undefined;
    const delay = hasFlown.current ? GAP_MS : 2_000;
    let retry = 0;
    const launch = () => {
      if (document.hidden || document.querySelector("dialog[open]")) {
        retry = setTimeout(launch, 1_000);
        return;
      }
      hasFlown.current = true;
      setFlight((n) => n + 1);
      setFlying(true);
    };
    const timer = setTimeout(launch, delay);
    return () => { clearTimeout(timer); clearTimeout(retry); };
  }, [flying]);

  if (!flying) return null;

  return (
    <div className="sleigh-stage" aria-hidden="true">
      <div key={flight} className="sleigh" onAnimationEnd={(e) => { if (e.target === e.currentTarget) setFlying(false); }}>
        <div className="sleigh-wave">
          {SPARKLES.map((i) => <i key={i} style={{ "--i": i }} />)}
          <img src="/images/site/santa-sleigh.webp" alt="" width="480" height="216" />
        </div>
      </div>
    </div>
  );
}

/** Kept for section imports; Santa now flies globally across whichever section is on screen. */
export function SantaFlights() {
  return null;
}

/** Snow, Santa flight, and the button that turns them off. */
export function ChristmasEffects() {
  const active = useEffectsOn();
  const reduced = useVisitorWantsLessMotion();
  if (!christmas || reduced) return null;
  return (
    <>
      {active && <Snow />}
      {active && <GlobalSanta />}
      <button className="xmas-toggle" aria-pressed={active} aria-label="Christmas effects" title={active ? "Turn off snow and Santa" : "Turn on snow and Santa"}
        onClick={() => setOn(!active)}><span aria-hidden="true">❄</span></button>
    </>
  );
}

