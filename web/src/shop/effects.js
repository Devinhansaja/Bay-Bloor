// Short one-off animations drawn over the page. They add and remove their own elements, outside React.
import { prefersReducedMotion } from "../shared/hooks.js";

const bagButton = () => document.querySelector("#cartBtn");
// Never wait forever: a hidden browser tab can pause animations.
const finished = (animation, ms) => Promise.race([
  animation.finished.catch(() => {}),
  new Promise((done) => setTimeout(done, ms + 400)),
]);

/** The item flies from its photo into the bag. Finishes when it lands. */
export async function flyToBag(from, picture) {
  if (prefersReducedMotion() || document.hidden || !HTMLElement.prototype.showPopover) return;
  const bag = bagButton().getBoundingClientRect();
  const width = Math.min(170, innerWidth * 0.4);
  const height = width * 1.3;
  // Start at the photo's centre, kept on screen in case the photo was scrolled out of view.
  const x = Math.min(Math.max(from.left + from.width / 2, width / 2), innerWidth - width / 2) - width / 2;
  const y = Math.min(Math.max(from.top + from.height / 2, height / 2), innerHeight - height / 2) - height / 2;
  const dx = bag.left + bag.width / 2 - (x + width / 2);
  const dy = bag.top + bag.height / 2 - (y + height / 2);
  const ms = 1000;

  const flyer = document.createElement("div");
  flyer.className = "flyer";
  flyer.popover = "manual"; // so it sits above everything
  Object.assign(flyer.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` });
  const inner = document.createElement("div");
  const img = document.createElement("img");
  img.src = picture;
  img.alt = "";
  inner.append(img);
  flyer.append(inner);
  document.body.append(flyer);
  flyer.showPopover();

  // Sideways and upward movement use different speeds, which draws a curve.
  const options = { duration: ms, fill: "forwards" };
  flyer.animate({ transform: ["translateX(0)", `translateX(${dx}px)`] }, { ...options, easing: "cubic-bezier(.45, 0, .75, .6)" });
  inner.animate({ transform: ["translateY(0)", `translateY(${dy}px)`] }, { ...options, easing: "cubic-bezier(.3, -.35, .5, 1)" });
  const last = img.animate([
    { transform: "scale(.7) rotate(0)", opacity: 0, borderRadius: "16px" },
    { transform: "scale(1.06) rotate(-5deg)", opacity: 1, borderRadius: "16px", offset: 0.22 },
    { transform: "scale(.5) rotate(10deg)", opacity: 1, borderRadius: "50%", offset: 0.75 },
    { transform: "scale(.08) rotate(24deg)", opacity: 0.5, borderRadius: "50%" },
  ], { ...options, easing: "ease-in-out" });
  await finished(last, ms);
  flyer.remove();
}

/** The bag swings and gold sparks fly out when an item lands. */
let landTimer;
export function bagLanded() {
  const bag = bagButton();
  bag.classList.remove("landed");
  void bag.offsetWidth; // restart the animation
  bag.classList.add("landed");
  clearTimeout(landTimer);
  landTimer = setTimeout(() => bag.classList.remove("landed"), 800);
  if (prefersReducedMotion()) return;

  const r = bag.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  for (let i = 0; i < 12; i++) {
    const spark = document.createElement("i");
    spark.className = "spark";
    document.body.append(spark);
    const angle = (i / 12) * Math.PI * 2;
    const animation = spark.animate([
      { transform: `translate(${cx}px, ${cy}px)`, opacity: 1 },
      { transform: `translate(${cx + Math.cos(angle) * 46}px, ${cy + Math.sin(angle) * 46}px) scale(0)`, opacity: 0 },
    ], { duration: 650, easing: "ease-out", fill: "forwards" });
    finished(animation, 650).then(() => spark.remove());
  }
}

/** Gold confetti after a successful payment. */
export function celebrate() {
  if (prefersReducedMotion() || !HTMLElement.prototype.showPopover) return;
  const layer = document.createElement("div");
  layer.className = "gold-rain";
  layer.popover = "manual";
  document.body.append(layer);
  layer.showPopover();
  const colours = ["#d8b25a", "#f0d48a", "#a67c1e", "#12100e"];
  for (let i = 0; i < 90; i++) {
    const piece = document.createElement("i");
    piece.style.left = `${Math.random() * 100}%`;
    piece.style.background = colours[i % colours.length];
    layer.append(piece);
    piece.animate([
      { transform: "translateY(0) rotate(0)" },
      { transform: `translate(${Math.random() * 160 - 80}px, ${innerHeight + 60}px) rotate(${Math.random() * 1080}deg)` },
    ], { duration: 2200 + Math.random() * 1800, delay: Math.random() * 900, easing: "cubic-bezier(.2, .4, .6, 1)", fill: "forwards" });
  }
  setTimeout(() => layer.remove(), 5200);
}

/* ---------- Mouse effects ---------- */
const hasMouse = matchMedia("(hover: hover) and (pointer: fine)").matches;

/** Spread onto a button to pull it slightly toward the mouse. */
export const magnetic = hasMouse ? {
  onPointerMove: (e) => {
    if (prefersReducedMotion()) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${((e.clientX - r.left - r.width / 2) * 0.14).toFixed(1)}px, ${((e.clientY - r.top - r.height / 2) * 0.22).toFixed(1)}px)`;
  },
  onPointerLeave: (e) => { e.currentTarget.style.transform = ""; },
} : {};

/** Spread onto a product photo to tilt it toward the mouse. */
export const tilt = hasMouse ? {
  onPointerMove: (e) => {
    if (prefersReducedMotion()) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.classList.add("tilt");
    el.style.transform = `perspective(800px) rotateX(${(-py * 9).toFixed(2)}deg) rotateY(${(px * 9).toFixed(2)}deg)`;
  },
  onPointerLeave: (e) => {
    e.currentTarget.classList.remove("tilt");
    e.currentTarget.style.transform = "";
  },
} : {};
