import { useEffect, useEffectEvent, useRef } from "react";
import { cx, pad } from "../../shared/format.js";
import { useInView, useLayoutChange, useReducedMotion, useScrollFrame } from "../../shared/hooks.js";
import { LinesHeading } from "../PageEffects.jsx";
import { useShop } from "../ShopContext.jsx";

// speed: how much each card drifts while the page scrolls
const LOOKS = [
  { id: "468", image: "468-1", name: "Tailored Ease", speed: 0.05 },
  { id: "450", image: "450-1", name: "The Double-Breasted", speed: -0.07 },
  { id: "560", image: "560-5", name: "On The Move", speed: 0.12 },
  { id: "475", image: "475-1", name: "Batik Gold", speed: -0.04 },
  { id: "470", image: "470-1", name: "Niagara Weekend", speed: 0.1 },
];

function LookCard({ look, index }) {
  const { openProduct } = useShop();
  const [ref, seen] = useInView();
  const reduced = useReducedMotion();

  function drift() {
    const card = ref.current;
    if (innerWidth <= 900 || reduced) {
      card.style.translate = "";
      return;
    }
    const shift = parseFloat(card.style.translate.split(" ")[1]) || 0;
    const r = card.getBoundingClientRect();
    const fromCentre = r.top - shift + r.height / 2 - innerHeight / 2;
    card.style.translate = `0 ${(fromCentre * look.speed).toFixed(1)}px`;
  }
  useScrollFrame(drift);
  useLayoutChange(drift);
  const onMotionChange = useEffectEvent(drift);
  useEffect(() => { onMotionChange(); }, [reduced]);

  return (
    <button ref={ref} className={cx("look-card", `l${index + 1}`, seen && "in")} onClick={() => openProduct(look.id)}>
      <span><img src={`/images/products/${look.image}.jpg`} alt="" loading="lazy" /></span>
      <small><b>Look {pad(index + 1)}</b> {look.name}</small>
    </button>
  );
}

export default function Lookbook() {
  return (
    <section className="wrap journal" id="journal">
      <p className="eyebrow">Lookbook</p>
      <LinesHeading className="giant" lines={["Wear It", "Your Way."]} />
      <div className="journal-grid">
        {LOOKS.map((look, i) => <LookCard key={look.id} look={look} index={i} />)}
      </div>
    </section>
  );
}
