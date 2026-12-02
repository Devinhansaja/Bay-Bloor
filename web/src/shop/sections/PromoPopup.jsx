import { useEffect, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { photoUrl } from "../../shared/format.js";
import { usePromos } from "../promos.js";
import { orderReturn, showIntro } from "../startup.js";
import { OfferItems, PromoButton, promoDates } from "./Offers.jsx";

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
  return (
    <Dialog open onClose={close} className={promo.photo ? "modal promo-popup" : "modal promo-popup no-photo"} aria-labelledby="promoPopupTitle">
      <button className="icon-btn close" aria-label="Close" onClick={close}>✕</button>
      {promo.photo && <img src={photoUrl(promo.photo)} alt="" />}
      <div>
        <p className="promo-tag">{promo.kind === "event" ? "Event" : "Offer"}{dates && <span> · {dates}</span>}</p>
        <h2 id="promoPopupTitle">{promo.title}</h2>
        {promo.details && <p className="promo-details">{promo.details}</p>}
        <OfferItems promo={promo} onClick={close} limit={4} />
        <div className="promo-popup-actions">
          <PromoButton promo={promo} onClick={close} />
          <button className="btn light" onClick={close}>No Thanks</button>
        </div>
      </div>
    </Dialog>
  );
}
