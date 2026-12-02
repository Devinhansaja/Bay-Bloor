import { useEffect, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { cx, photoUrl } from "../../shared/format.js";
import { photoOf } from "../catalogue.js";
import { useShop } from "../ShopContext.jsx";
import { usePromos } from "../promos.js";
import { orderReturn, showIntro } from "../startup.js";
import { PromoButton, promoDates } from "./Offers.jsx";
import Price from "../Price.jsx";

const SEEN_KEY = "bayandbloor-seen-offers";
function seenList() {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY)) || []; } catch { return []; }
}
function markSeen(id) {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seenList(), id].slice(-50))); } catch { /* storage unavailable */ }
}

/** The newest offer or event pops up once. Closing it, or using its button, means it won't pop up again. */
export default function PromoPopup() {
  const promos = usePromos();
  const [promo, setPromo] = useState(null);

  useEffect(() => {
    if (orderReturn) return undefined; // the payment message is showing
    const next = promos.find((p) => !seenList().includes(p.id));
    if (!next) return undefined;
    const timer = setTimeout(() => {
      if (!document.querySelector("dialog[open]")) setPromo(next);
    }, showIntro ? 3200 : 1500);
    return () => clearTimeout(timer);
  }, [promos]);

  if (!promo) return null;
  const close = () => { markSeen(promo.id); setPromo(null); };
  const dates = promoDates(promo);
  if (promo.photo) {
    // The photo is shown whole, like a poster, with the buttons under it.
    return (
      <Dialog open onClose={close} className="modal promo-popup poster" aria-label={promo.title}>
        <button className="icon-btn close" aria-label="Close" onClick={close}>✕</button>
        <img src={photoUrl(promo.photo)} alt={[promo.title, promo.details].filter(Boolean).join(". ")} />
        <div className="promo-popup-actions">
          <PromoButton promo={promo} onClick={close} label="Shop the Offer" toOffer />
          <button className="promo-later" onClick={close}>Maybe Later</button>
        </div>
      </Dialog>
    );
  }
  return <OfferCard promo={promo} dates={dates} close={close} />;
}

/** An offer without a photo: its items' photos on one side, the words, the items and prices on the other. */
function OfferCard({ promo, dates, close }) {
  const { byId, openProduct } = useShop();
  const items = (promo.products || []).map((id) => byId.get(id)).filter(Boolean);
  const shown = items.slice(0, 4);
  const open = (id) => { close(); openProduct(id); };
  return (
    <Dialog open onClose={close} className={cx("modal promo-popup offer-card", shown.length ? "with-items" : "words-only")}
      aria-labelledby="promoPopupTitle">
      <button className="icon-btn close" aria-label="Close" onClick={close}>✕</button>
      {shown.length > 0 && (
        <div className={`offer-card-photos n${shown.length}`}>
          {shown.map((p) => (
            <button key={p.id} aria-label={`View ${p.name}`} onClick={() => open(p.id)}>
              <img src={photoUrl(photoOf(p))} alt="" />
            </button>
          ))}
        </div>
      )}
      <div className="offer-card-copy">
        <p className="promo-tag">{promo.kind === "event" ? "Event" : "Offer"}{dates && <span> · {dates}</span>}</p>
        <h2 id="promoPopupTitle">{promo.title}</h2>
        {promo.details && <p className="promo-details">{promo.details}</p>}
        {items.length > 0 && (
          <ul className="offer-card-items">
            {items.slice(0, 5).map((p) => (
              <li key={p.id}>
                <button onClick={() => open(p.id)}><span>{p.name}</span><Price product={p} className="offer-card-price" /></button>
              </li>
            ))}
            {items.length > 5 && <li className="more">and {items.length - 5} more</li>}
          </ul>
        )}
        <div className="promo-popup-actions">
          <PromoButton promo={promo} onClick={close} label="Shop the Offer" toOffer />
          <button className="promo-later" onClick={close}>Maybe Later</button>
        </div>
      </div>
    </Dialog>
  );
}
