import { useEffect, useMemo, useRef, useState } from "react";
import { clamp, cx } from "../../shared/format.js";
import { useAutoplay, useSwipe } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import { photoOf, photoUrl } from "../catalogue.js";
import { magnetic } from "../effects.js";
import { SantaFlights } from "../christmas/Effects.jsx";
import { Lines, LinesHeading } from "../PageEffects.jsx";
import { useShop } from "../ShopContext.jsx";
import { COLLECTION } from "../year.js";
import Price from "../Price.jsx";

/** Up to 7 products marked "featured" in the admin panel, or the first products if none are. */
export default function Showcase() {
  const { products } = useShop();
  const pieces = useMemo(() => {
    const featured = products.filter((p) => p.tags.includes("featured"));
    return (featured.length ? featured : products).slice(0, 7);
  }, [products]);
  return pieces.length > 0 && <Pieces pieces={pieces} />;
}

function Pieces({ pieces }) {
  const { openProduct } = useShop();
  const ref = useRef(null);
  const [active, setActive] = useState(0);
  const [shown, setShown] = useState(0); // the words change a moment after the photo
  const count = pieces.length;

  const step = (by) => setActive((n) => (n + by + count) % count);
  useAutoplay(ref, 2800, () => step(1), { restart: active });
  useEffect(() => {
    const timer = setTimeout(() => setShown(active), 300);
    return () => clearTimeout(timer);
  }, [active]);

  const position = (i) => {
    let offset = (i - active + count) % count;
    if (offset > count / 2) offset -= count;
    return clamp(offset, -2, 2);
  };

  return (
    <section ref={ref} className="drop santa-sky" id="drop" aria-roledescription="carousel" aria-label="The signature collection" {...useSwipe(step, 50)}>
      <SantaFlights />
      <div className="drop-copy">
        <LinesHeading lines={[<em key="year">{COLLECTION}</em>, "The Signature", "Collection"]} />
        <p><Lines of={["Featured looks, from the", "office to the weekend."]} /></p>
        <div className={cx("drop-item", shown !== active && "out")}>
          <strong>{pieces[shown].name}</strong><Price product={pieces[shown]} id="dropPrice" />
        </div>
        <button className="btn" onClick={() => openProduct(pieces[active].id)}>Quick View <Icon name="arrow" /></button>
      </div>
      <div className="drop-stage">
        {pieces.map((p, i) => (
          <button key={p.id} className="garment" aria-label={p.name} data-pos={position(i)} tabIndex={Math.abs(position(i)) > 1 ? -1 : 0}
            onClick={() => (i === active ? openProduct(p.id) : setActive(i))}>
            <img src={photoUrl(photoOf(p))} alt="" />
          </button>
        ))}
      </div>
      <div className="drop-nav">
        <button id="dropPrev" aria-label="Previous piece" onClick={() => step(-1)} {...magnetic}>‹</button>
        <button id="dropNext" aria-label="Next piece" onClick={() => step(1)} {...magnetic}>›</button>
      </div>
    </section>
  );
}
