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
// A flight starts every 15 seconds while one of these sections is on screen.
// Flights take turns: one in front of the words, the next behind them.
const EVERY = 15_000;
const CHECK_AGAIN = 1_000;
const SPARKLES = [0, 1, 2, 3, 4, 5, 6, 7];
let lastStart = Date.now() - EVERY + 3_000; // the first flight comes soon after the page opens
let flightCount = 0;

function Flights() {
  const ref = useRef(null);
  const [flight, setFlight] = useState(null); // { number, front } while flying

  useEffect(() => {
    if (flight) return undefined;
    let onScreen = false;
    // On a phone a section can be taller than the screen, so count how much of the screen it fills too.
    const watcher = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting && entry.intersectionRect.height >= Math.min(entry.boundingClientRect.height, innerHeight) * 0.3;
    }, { threshold: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1] });
    watcher.observe(ref.current);
    const timer = setInterval(() => {
      // Fly only while someone can see this section, and no window such as the bag is open.
      if (!onScreen || document.hidden || document.querySelector("dialog[open]") || Date.now() - lastStart < EVERY) return;
      lastStart = Date.now();
      flightCount += 1;
      // In a section taller than the screen, fly across the part that can be seen.
      const box = ref.current.getBoundingClientRect();
      const top = box.height > innerHeight * 1.1 ? `${Math.round(Math.min(Math.max(-box.top + innerHeight * 0.18, 0), box.height - 120))}px` : null;
      setFlight({ number: flightCount, front: flightCount % 2 === 1, top });
    }, CHECK_AGAIN);
    return () => { clearInterval(timer); watcher.disconnect(); };
  }, [flight]);

  return (
    <div ref={ref} className={flight?.front ? "sleigh-sky front" : "sleigh-sky"} aria-hidden="true">
      {flight && (
        <div key={flight.number} className="sleigh" style={flight.top ? { "--sleigh-top": flight.top } : undefined} onAnimationEnd={(e) => { if (e.target === e.currentTarget) setFlight(null); }}>
          <div className="sleigh-wave">
            {SPARKLES.map((i) => <i key={i} style={{ "--i": i }} />)}
            <img src="/images/site/santa-sleigh.webp" alt="" width="480" height="216" />
          </div>
        </div>
      )}
    </div>
  );
}

/** Santa flies through a section now and then. Put this inside a section that has the "santa-sky" class. */
export function SantaFlights() {
  const active = useEffectsOn();
  const reduced = useVisitorWantsLessMotion();
  return christmas && active && !reduced ? <Flights /> : null;
}

/** Snow, and the button that turns the snow and Santa off. Visitors who prefer less motion get neither. */
export function ChristmasEffects() {
  const active = useEffectsOn();
  const reduced = useVisitorWantsLessMotion();
  if (!christmas || reduced) return null;
  return (
    <>
      {active && <Snow />}
      <button className="xmas-toggle" aria-pressed={active} aria-label="Christmas effects" title={active ? "Turn off snow and Santa" : "Turn on snow and Santa"}
        onClick={() => setOn(!active)}><span aria-hidden="true">❄</span></button>
    </>
  );
}

