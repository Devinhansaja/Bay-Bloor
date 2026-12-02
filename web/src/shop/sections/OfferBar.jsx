import { useEffect, useState } from "react";
import Icon from "../../shared/Icon.jsx";
import { isList } from "../catalogue.js";
import { usePromos } from "../promos.js";
import { useShop } from "../ShopContext.jsx";

const HIDE_KEY = "bb-offer-bar-hidden";
let hidden = false;
try { hidden = sessionStorage.getItem(HIDE_KEY) === "1"; } catch { /* storage unavailable */ }

/** A thin bar under the header with the offers and events that are on now. Several take turns. */
export default function OfferBar() {
  const promos = usePromos();
  const { byId, cats, openProduct, setFilter } = useShop();
  const [index, setIndex] = useState(0);
  const [closed, setClosed] = useState(hidden);

  useEffect(() => {
    if (promos.length < 2) return undefined;
    const timer = setInterval(() => setIndex((i) => (i + 1) % promos.length), 5000);
    return () => clearInterval(timer);
  }, [promos.length]);

  if (closed || !promos.length) return null;
  const p = promos[index % promos.length];
  const [type, target] = p.link.split(":");
  let action = () => document.querySelector("#offers")?.scrollIntoView();
  let label = "See Details";
  if (type === "product" && byId.has(target)) {
    action = () => openProduct(target);
    label = p.button || "View Item";
  } else if (type === "collection" && isList(target, cats)) {
    action = () => { setFilter(target); document.querySelector("#bestsellers")?.scrollIntoView(); };
    label = p.button || "Shop Now";
  }

  function close() {
    setClosed(true);
    try { sessionStorage.setItem(HIDE_KEY, "1"); } catch { /* storage unavailable */ }
  }

  return (
    <div className="offer-bar" role="region" aria-label="Offers and events">
      <button key={p.id} className="offer-bar-text" onClick={action}>
        <b>{p.kind === "event" ? "Event" : "Offer"}</b> {p.title}
        <span>{label} <Icon name="arrow" /></span>
      </button>
      <button className="offer-bar-close" aria-label="Hide offers bar" onClick={close}>✕</button>
    </div>
  );
}
