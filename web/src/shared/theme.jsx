import { useRef, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import Icon from "./Icon.jsx";
import { prefersReducedMotion } from "./hooks.js";

const KEY = "bayandbloor-theme";
const MODES = [["auto", "Auto", "auto"], ["light", "Light", "sun"], ["dark", "Dark", "moon"], ["night", "Night", "night"]];
const root = document.documentElement;
const system = matchMedia("(prefers-color-scheme: dark)");
const clean = (m) => (MODES.some(([id]) => id === m) ? m : "auto");
const listeners = new Set();
const subscribe = (notify) => { listeners.add(notify); return () => listeners.delete(notify); };

// Light, like the shop's first website, until the customer picks another mode.
let mode = "light";
try { const saved = localStorage.getItem(KEY); if (saved) mode = clean(saved); } catch { /* storage unavailable */ }

function apply() {
  root.dataset.theme = mode === "auto" ? (system.matches ? "dark" : "light") : mode;
  listeners.forEach((notify) => notify());
}
apply();
system.addEventListener("change", apply);
// Keep other open tabs in step.
addEventListener("storage", (e) => {
  if (e.key !== KEY) return;
  mode = clean(e.newValue);
  apply();
});

function choose(next, button) {
  mode = next;
  try { localStorage.setItem(KEY, mode); } catch { /* storage unavailable */ }
  if (!document.startViewTransition || document.hidden || prefersReducedMotion()) {
    apply();
    return;
  }
  // The new colours spread out in a circle from the theme button.
  const r = button.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const size = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.classList.add("theme-changing");
  const change = document.startViewTransition(() => flushSync(apply));
  change.ready.then(() => root.animate(
    { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${size}px at ${x}px ${y}px)`] },
    { duration: 750, easing: "cubic-bezier(.6, 0, .2, 1)", pseudoElement: "::view-transition-new(root)" },
  )).catch(() => {});
  change.finished.catch(() => {}).then(() => root.classList.remove("theme-changing"));
}

export default function ThemePicker({ className }) {
  const selected = useSyncExternalStore(subscribe, () => mode);
  const button = useRef(null);
  const menu = useRef(null);
  return (
    <>
      <button ref={button} id="themeBtn" className={className} popoverTarget="themeMenu" aria-label="Choose light, dark or night mode">
        <Icon name="sun" className="sun" /><Icon name="moon" className="moon" /><Icon name="night" className="stars" />
      </button>
      <div ref={menu} id="themeMenu" className="theme-menu" popover="auto">
        {MODES.map(([id, label, icon]) => (
          <button key={id} data-mode={id} aria-pressed={selected === id}
            onClick={() => { menu.current.hidePopover(); choose(id, button.current); }}>
            <Icon name={icon} />{label}
          </button>
        ))}
      </div>
    </>
  );
}
