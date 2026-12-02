import { useRef, useState } from "react";
import { useAutoplay } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import { SantaFlights } from "../christmas/Effects.jsx";
import { LinesHeading } from "../PageEffects.jsx";
import { useShop } from "../ShopContext.jsx";

const JACKET = "442";
const DETAILS = [
  { title: "Wide lapel", text: "A broad, curved lapel frames the shirt and tie." },
  { title: "Gold-tone clasps", text: "Two decorative clasps fasten the front." },
  { title: "Patterned fabric", text: "A fine tonal pattern runs across the rayon fabric." },
  { title: "Flap pockets", text: "Matching flap pockets finish the jacket." },
];

export default function Details() {
  const { openProduct } = useShop();
  const ref = useRef(null);
  const [active, setActive] = useState(0);
  useAutoplay(ref, 2600, () => setActive((n) => (n + 1) % DETAILS.length), { restart: active });

  const choose = (i) => ({
    "aria-pressed": i === active,
    onClick: () => setActive(i),
    onPointerEnter: () => setActive(i),
  });

  return (
    <section ref={ref} className="wrap craft santa-sky">
      <SantaFlights />
      <div className="craft-copy">
        <p className="eyebrow">The Details</p>
        <LinesHeading lines={["Cut To Be", "Noticed."]} />
        <p>Take a closer look at our Rayon Suit Jacket in greenish blue. Choose a detail to learn more.</p>
        <ol>
          {DETAILS.map((d, i) => (
            <li key={d.title}><button className={i === active ? "active" : undefined} {...choose(i)}><i>{i + 1}</i>{d.title}</button></li>
          ))}
        </ol>
        <button className="btn" onClick={() => openProduct(JACKET)}>Shop The Jacket <Icon name="arrow" /></button>
      </div>
      <div className="craft-media">
        <img src="/images/products/442-1.jpg" alt="Patterned suit jacket with gold-tone clasps" loading="lazy" />
        <div key={active} className="craft-tip pop"><strong>{DETAILS[active].title}</strong>{DETAILS[active].text}</div>
      </div>
    </section>
  );
}
