import { useEffect, useState } from "react";
import { photoUrl } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { isList } from "../catalogue.js";
import { useShop } from "../ShopContext.jsx";

const shortDate = (text) => new Date(`${text}T12:00:00`).toLocaleDateString("en-CA", { month: "long", day: "numeric" });

function dates(p) {
  if (p.kind === "event" && p.starts) {
    return p.ends && p.ends !== p.starts ? `${shortDate(p.starts)} – ${shortDate(p.ends)}` : shortDate(p.starts);
  }
  return p.ends ? `Until ${shortDate(p.ends)}` : "";
}

function PromoButton({ promo }) {
  const { byId, cats, openProduct, setFilter } = useShop();
  const [type, target] = promo.link.split(":");
  if (type === "product" && byId.has(target)) {
    return <button className="btn" onClick={() => openProduct(target)}>{promo.button || "View Item"} <Icon name="arrow" /></button>;
  }
  if (type === "collection" && isList(target, cats)) {
    return <a href="#bestsellers" className="btn" onClick={() => setFilter(target)}>{promo.button || "Shop Now"} <Icon name="arrow" /></a>;
  }
  return null;
}

/** Offers and events from the admin panel, while they are on. Hidden when there are none. */
export default function Offers() {
  const [promos, setPromos] = useState([]);
  useEffect(() => {
    const request = new AbortController();
    fetch("/api/promos", { signal: request.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => { if (Array.isArray(list)) setPromos(list); })
      .catch(() => {}); // the rest of the shop works without them
    return () => request.abort();
  }, []);

  if (!promos.length) return null;
  return (
    <section className="wrap section promos-live" id="offers" aria-labelledby="offersTitle">
      <div className="section-head">
        <div><p className="eyebrow">Don't Miss</p><h2 id="offersTitle">Offers &amp; Events</h2></div>
      </div>
      <div className="promo-cards">
        {promos.map((p) => (
          <article key={p.id} className={p.photo ? "promo-card" : "promo-card no-photo"}>
            {p.photo && <img src={photoUrl(p.photo)} alt="" loading="lazy" />}
            <div>
              <p className="promo-tag">{p.kind === "event" ? "Event" : "Offer"}{dates(p) && <span> · {dates(p)}</span>}</p>
              <h3>{p.title}</h3>
              {p.details && <p className="promo-details">{p.details}</p>}
              <PromoButton promo={p} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
