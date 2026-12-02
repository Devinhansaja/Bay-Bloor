import { useRef, useState } from "react";
import { cx, photoUrl } from "../../shared/format.js";
import { useAutoplay, useSwipe } from "../../shared/hooks.js";
import Icon from "../../shared/Icon.jsx";
import { isList, photoOf } from "../catalogue.js";
import { usePromos } from "../promos.js";
import { useShop } from "../ShopContext.jsx";
import Price from "../Price.jsx";

const shortDate = (text) => new Date(`${text}T12:00:00`).toLocaleDateString("en-CA", { month: "long", day: "numeric" });

export function promoDates(p) {
  if (p.kind === "event" && p.starts) {
    return p.ends && p.ends !== p.starts ? `${shortDate(p.starts)} – ${shortDate(p.ends)}` : shortDate(p.starts);
  }
  return p.ends ? `Until ${shortDate(p.ends)}` : "";
}

/**
 * The offer's button, if it goes to a product or collection that still exists.
 * With `toOffer`, an offer without a working link gets a button to its banner on the home page instead.
 */
export function PromoButton({ promo, onClick, label, toOffer = false }) {
  const { byId, cats, openProduct, setFilter } = useShop();
  const [type, target] = promo.link.split(":");
  if (type === "product" && byId.has(target)) {
    return <button className="btn" onClick={() => { onClick?.(); openProduct(target); }}>{promo.button || label || "View Item"} <Icon name="arrow" /></button>;
  }
  if (type === "collection" && isList(target, cats)) {
    return <a href="#bestsellers" className="btn" onClick={() => { onClick?.(); setFilter(target); }}>{promo.button || label || "Shop Now"} <Icon name="arrow" /></a>;
  }
  if (toOffer) {
    // Scroll once the popup has closed, so the page can move.
    const go = () => { onClick?.(); setTimeout(() => document.querySelector("#offers")?.scrollIntoView({ block: "start" }), 80); };
    return <button className="btn" onClick={go}>{label || "See the Offer"} <Icon name="arrow" /></button>;
  }
  return null;
}

/** The items an offer is for, as small cards. Clicking one opens the product. */
export function OfferItems({ promo, onClick, limit = 8 }) {
  const { byId, openProduct } = useShop();
  const items = (promo.products || []).map((id) => byId.get(id)).filter(Boolean);
  if (!items.length) return null;
  return (
    <div className="offer-items">
      <p className="offer-items-title">{items.length === 1 ? "On offer" : `${items.length} items on offer`}</p>
      <div className="offer-items-row">
        {items.slice(0, limit).map((p) => (
          <button key={p.id} className="offer-item" onClick={() => { onClick?.(); openProduct(p.id); }}>
            <img src={photoUrl(photoOf(p))} alt="" loading="lazy" />
            <span>{p.name}<Price product={p} className="offer-item-price" /></span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Offers and events from the admin panel as a wide banner, one at a time. Hidden when there are none. */
export default function Offers() {
  const promos = usePromos();
  const ref = useRef(null);
  const [active, setActive] = useState(0);
  const count = promos.length;
  const step = (by) => setActive((n) => (n + by + count) % count);
  useAutoplay(ref, 7000, () => step(1), { restart: active, enabled: count > 1, threshold: 0.2 });
  const swipe = useSwipe(step, 50);

  if (!count) return null;
  const p = promos[active % count];
  const dates = promoDates(p);
  return (
    <section ref={ref} className="wrap offer-banner-wrap" id="offers" aria-roledescription="carousel" aria-label="Offers and events" {...(count > 1 ? swipe : {})}>
      {p.photo ? (
        // A photo is shown whole, like a poster, so an offer designed as one picture reads as it was made.
        <article key={p.id} className="offer-poster">
          <img src={photoUrl(p.photo)} alt={[p.title, p.details].filter(Boolean).join(". ")} />
          <div className="offer-poster-bar">
            <p className="promo-tag">{p.kind === "event" ? "Event" : "Offer"}{dates && <span> · {dates}</span>}</p>
            <h2 className="offer-poster-title">{p.title}</h2>
            <PromoButton promo={p} label="Shop the Offer" />
          </div>
          <OfferItems promo={p} />
        </article>
      ) : (
        <article key={p.id} className="offer-banner no-photo">
          <div className="offer-banner-copy">
            <p className="promo-tag">{p.kind === "event" ? "Event" : "Offer"}{dates && <span> · {dates}</span>}</p>
            <h2>{p.title}</h2>
            {p.details && <p className="promo-details">{p.details}</p>}
            <PromoButton promo={p} />
            <OfferItems promo={p} />
          </div>
        </article>
      )}
      {count > 1 && (
        <div className="offer-banner-nav">
          <button aria-label="Previous offer" onClick={() => step(-1)}>‹</button>
          {promos.map((x, i) => (
            <button key={x.id} className={cx("dot", i === active % count && "on")} aria-label={`Show ${x.title}`}
              aria-current={i === active % count} onClick={() => setActive(i)} />
          ))}
          <button aria-label="Next offer" onClick={() => step(1)}>›</button>
        </div>
      )}
    </section>
  );
}
