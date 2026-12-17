import { useEffect, useRef, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { auth } from "../../shared/firebase.js";
import { cx, money } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";
import { EMAIL, NO_SIZE, calculateTax, deliveryCost, photoOf, photoUrl, shippingForCountry } from "../catalogue.js";
import { useShop } from "../ShopContext.jsx";
import { DETAILS_KEY, DetailsForm, METHODS, Placed, loadDetails } from "./checkout-parts.jsx";
import "../../styles/checkout.css";

/** The order table: each item, then subtotal, delivery, tax and total. */
function OrderTable({ cart, byId, subtotal, delivery, tax, country }) {
  const deliveryLabel = country === "CA" ? "Delivery (Canada)" : country === "US" ? "Delivery (USA)" : "Delivery (International)";
  const total = delivery === null ? null : subtotal + delivery + tax.amount;
  return (
    <table className="co-table">
      <thead><tr><th>Product</th><th>Subtotal</th></tr></thead>
      <tbody>
        {cart.map((line) => {
          const p = byId.get(line.id);
          return (
            <tr key={`${line.id}|${line.size}|${line.colour}`}>
              <td>
                <span className="co-item">
                  <img src={photoUrl(photoOf(p))} alt="" />
                  <span>{p.name} <b>× {line.qty}</b><small>Size: {line.size}{line.colour && ` · ${line.colour}`}</small></span>
                </span>
              </td>
              <td>{money(p.price * line.qty)}</td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr><th>Subtotal</th><td>{money(subtotal)}</td></tr>
        <tr><th>{deliveryLabel}</th><td>{delivery === null || delivery === 0 ? "Standard Shipping — Confirmed after order" : money(delivery)}</td></tr>
        {tax.label && (
          <tr><th>{tax.label}</th><td>{tax.amount === 0 ? "CAD 0.00" : money(tax.amount)}</td></tr>
        )}
        <tr className="co-total"><th>Total</th><td>{total === null ? `${money(subtotal)} + delivery` : money(total)}</td></tr>
      </tfoot>
    </table>
  );
}

/** Crisp inline SVG card network logos (Visa, Mastercard, Amex, Discover, JCB). */
function CardBrandLogo({ id, active }) {
  const cls = cx("card-logo", id, active && "active");
  if (id === "visa") {
    return (
      <svg className={cls} viewBox="0 0 48 30" role="img" aria-label="Visa">
        <rect width="48" height="30" rx="4" fill="#fff" />
        <rect y="25" width="48" height="5" rx="0" fill="#f7b600" />
        <rect width="48" height="5" fill="#1a1f71" />
        <text x="24" y="20" textAnchor="middle" fill="#1a1f71" fontFamily="Arial, Helvetica, sans-serif" fontWeight="900" fontStyle="italic" fontSize="13" letterSpacing="0.5">VISA</text>
      </svg>
    );
  }
  if (id === "mastercard") {
    return (
      <svg className={cls} viewBox="0 0 48 30" role="img" aria-label="Mastercard">
        <rect width="48" height="30" rx="4" fill="#1f1f1f" />
        <circle cx="19" cy="15" r="8.5" fill="#eb001b" />
        <circle cx="29" cy="15" r="8.5" fill="#f79e1b" />
        <path d="M24 8.3a8.5 8.5 0 0 0 0 13.4 8.5 8.5 0 0 0 0-13.4z" fill="#ff5f00" />
      </svg>
    );
  }
  if (id === "amex") {
    return (
      <svg className={cls} viewBox="0 0 48 30" role="img" aria-label="American Express">
        <rect width="48" height="30" rx="4" fill="#2e77bc" />
        <text x="24" y="19" textAnchor="middle" fill="#fff" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="10.5" letterSpacing="0.6">AMEX</text>
      </svg>
    );
  }
  if (id === "discover") {
    return (
      <svg className={cls} viewBox="0 0 48 30" role="img" aria-label="Discover">
        <rect width="48" height="30" rx="4" fill="#fff" />
        <path d="M26 30h18a4 4 0 0 0 4-4v-9c-6 7-14 11-22 13z" fill="#f47216" />
        <text x="23" y="17" textAnchor="middle" fill="#111" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="7.2" letterSpacing="0.3">DISCOVER</text>
      </svg>
    );
  }
  if (id === "jcb") {
    return (
      <svg className={cls} viewBox="0 0 48 30" role="img" aria-label="JCB">
        <rect width="48" height="30" rx="4" fill="#fff" />
        <rect x="7" y="5" width="10" height="20" rx="3" fill="#0e4c96" />
        <rect x="19" y="5" width="10" height="20" rx="3" fill="#cc0033" />
        <rect x="31" y="5" width="10" height="20" rx="3" fill="#007a3d" />
        <text x="24" y="19" textAnchor="middle" fill="#fff" fontFamily="Arial, Helvetica, sans-serif" fontWeight="800" fontSize="9.5" letterSpacing="1.8">JCB</text>
      </svg>
    );
  }
  return null;
}

/** Loads the Moneris Checkout v2 script once for the active mode (prod or qa). */
function loadMonerisScript(mode) {
  const src = mode === "qa"
    ? "https://gatewayt.moneris.com/chktv2/js/chkt_v1.00.js"
    : "https://gateway.moneris.com/chktv2/js/chkt_v1.00.js";
  return new Promise((resolve, reject) => {
    if (window.monerisCheckout && document.querySelector(`script[src="${src}"]`)) return resolve();
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error("Could not load Moneris Checkout.")), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Could not load Moneris Checkout."));
    document.head.appendChild(script);
  });
}

/** The checkout page: billing details, the order, the ways to pay and Place Order, all on one page. */
export default function CheckoutPage({ open, onClose, onBackToBag, accountUser, onUserChange }) {
  const { cart, byId, subtotal, config, clearCart } = useShop();
  const [note, setNote] = useState("");
  const [method, setMethod] = useState("");
  const [details, setDetails] = useState(loadDetails);
  const [agreed, setAgreed] = useState(false);
  const [placed, setPlaced] = useState(null);
  const [loading, setLoading] = useState(false);
  const [monerisSession, setMonerisSession] = useState(null);
  const [cardInfo, setCardInfo] = useState({ name: "", number: "", expiry: "", cvv: "" });
  const [useSavedCard, setUseSavedCard] = useState(false);
  const [saveCardPrompt, setSaveCardPrompt] = useState(false);
  const noteBox = useRef(null);
  const monerisRef = useRef(null);
  const savedCard = accountUser?.savedCard || null;
  const country = details.country || "CA";
  const delivery = deliveryCost(cart, byId, shippingForCountry(config, country));
  const tax = calculateTax(config.taxMode, country, details.state, delivery === null ? null : subtotal + delivery);
  const needsNote = cart.some((line) => line.size === NO_SIZE);
  const methods = METHODS.filter(([id]) => config.methods?.[id]);
  const chosen = methods.some(([id]) => id === method) ? method : methods[0]?.[0] || "";
  const card = chosen === "card";
  const isMonerisDirect = card && config.cardProvider === "moneris_direct";
  const isMonerisCard = card && (config.cardProvider === "moneris_direct" || config.cardProvider === "moneris_checkout");

  const detectCardBrand = (v) => {
    const d = v.replace(/\D/g, "");
    if (!d) return null;
    if (/^4/.test(d)) return { id: "visa", label: "Visa" };
    if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(d)) return { id: "mastercard", label: "Mastercard" };
    if (/^3[47]/.test(d)) return { id: "amex", label: "Amex" };
    if (/^(6011|65|64[4-9])/.test(d)) return { id: "discover", label: "Discover" };
    if (/^35(2[89]|[3-8]\d)/.test(d)) return { id: "jcb", label: "JCB" };
    return null;
  };
  const cardBrand = detectCardBrand(cardInfo.number);
  const formatCardNum = (v) => v.replace(/\D/g, "").slice(0, 19).replace(/(.{4})/g, "$1 ").trim();
  const formatExpiry = (v) => {
    const d = v.replace(/\D/g, "").slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  };

  // Auto-fill billing & delivery details from the signed-in user's profile whenever checkout opens.
  useEffect(() => {
    if (!open) {
      monerisRef.current?.closeCheckout?.("");
      monerisRef.current = null;
      setMonerisSession(null);
      setCardInfo({ name: "", number: "", expiry: "", cvv: "" });
      setSaveCardPrompt(false);
      setPlaced(null);
      setAgreed(false);
      return;
    }
    if (accountUser) {
      const s = accountUser.shipping || {};
      setDetails((prev) => ({
        ...prev,
        name: accountUser.name || prev.name || "",
        email: accountUser.email || prev.email || "",
        phone: s.phone || prev.phone || "",
        country: s.country || prev.country || "CA",
        line1: s.line1 || prev.line1 || "",
        line2: s.line2 ?? prev.line2 ?? "",
        city: s.city || prev.city || "",
        state: s.state || prev.state || "ON",
        postal_code: s.postal_code || prev.postal_code || "",
      }));
      setUseSavedCard(Boolean(accountUser.savedCard));
    } else {
      setUseSavedCard(false);
    }
  }, [open, accountUser]);
  // Nothing left to buy: back to the shop.
  useEffect(() => { if (open && !placed && !monerisSession && !cart.length) onClose(); }, [open, placed, monerisSession, cart.length, onClose]);
  // Coming back with the browser's Back button from Stripe: make the button usable again.
  useEffect(() => {
    const onShow = (e) => { if (e.persisted) setLoading(false); };
    addEventListener("pageshow", onShow);
    return () => removeEventListener("pageshow", onShow);
  }, []);

  async function send(url, body) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error);
    return data;
  }

  useEffect(() => {
    if (!monerisSession) return undefined;
    let active = true;
    let finished = false;

    const finalize = async (ticket) => {
      if (finished || !active) return;
      finished = true;
      monerisRef.current?.closeCheckout?.("");
      monerisRef.current = null;
      setMonerisSession(null);
      setLoading(true);
      try {
        const result = await send("/api/moneris/receipt", { ticket });
        if (!active) return;
        if (result.approved) {
          clearCart();
          setNote("");
          setPlaced({ ...result, method: "card" });
          document.querySelector(".checkout-page .co-scroll")?.scrollTo(0, 0);
        } else {
          toast("Payment was declined. You have not been charged. Please try again.");
        }
      } catch (err) {
        if (active) toast(err.message || "Could not verify payment. Please try again.");
      }
      if (active) setLoading(false);
    };

    loadMonerisScript(monerisSession.mode).then(() => {
      if (!active) return;
      const checkout = new window.monerisCheckout();
      monerisRef.current = checkout;
      checkout.setMode(monerisSession.mode);
      checkout.setCheckoutDiv("monerisCheckout");
      checkout.setCallback("cancel_transaction", () => {
        checkout.closeCheckout("");
        monerisRef.current = null;
        if (active) { setMonerisSession(null); setLoading(false); toast("Payment cancelled."); }
      });
      checkout.setCallback("error_event", () => {
        checkout.closeCheckout("");
        monerisRef.current = null;
        if (active) { setMonerisSession(null); setLoading(false); toast("Payment error. Please try again."); }
      });
      checkout.setCallback("payment_receipt", () => finalize(monerisSession.ticket));
      checkout.setCallback("payment_complete", () => finalize(monerisSession.ticket));
      checkout.startCheckout(monerisSession.ticket);
    }).catch((err) => {
      if (active) { setMonerisSession(null); setLoading(false); toast(err.message); }
    });

    return () => {
      active = false;
      monerisRef.current?.closeCheckout?.("");
      monerisRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [monerisSession]);

  async function submitOrder(shouldSaveCard = false) {
    setSaveCardPrompt(false);
    setLoading(true);
    try {
      const { line1, line2, city, state, postal_code, country, ...person } = details;
      const customer = { ...person, address: { line1, line2, city, state, postal_code, country: country || "CA" } };
      const idToken = auth?.currentUser ? await auth.currentUser.getIdToken().catch(() => "") : "";
      if (card) {
        const payload = isMonerisDirect
          ? {
            items: cart, note: note.trim(), customer, idToken: idToken || undefined,
            useSavedCard: Boolean(useSavedCard && savedCard),
            saveCard: Boolean(shouldSaveCard && !useSavedCard),
            ...(useSavedCard && savedCard ? {} : { card: cardInfo }),
          }
          : isMonerisCard
            ? { items: cart, note: note.trim(), customer }
            : { items: cart, note: note.trim() };
        const data = await send("/api/checkout", payload);
        if (data.provider === "moneris_direct") {
          try { localStorage.setItem(DETAILS_KEY, JSON.stringify(details)); } catch { /* storage unavailable */ }
          if (accountUser && onUserChange) {
            onUserChange({
              ...accountUser,
              shipping: {
                phone: person.phone || "", country: country || "CA",
                line1, line2, city, state, postal_code,
              },
              ...(data.savedCard ? { savedCard: data.savedCard } : {}),
            });
          }
          if (data.savedCard) toast("Card saved to your profile");
          else if (data.cardSaveNote) toast(data.cardSaveNote);
          setCardInfo({ name: "", number: "", expiry: "", cvv: "" });
          clearCart();
          setNote("");
          setPlaced({ ...data, method: "card" });
          document.querySelector(".checkout-page .co-scroll")?.scrollTo(0, 0);
          setLoading(false);
          return;
        }
        if (data.provider === "moneris") {
          try { localStorage.setItem(DETAILS_KEY, JSON.stringify(details)); } catch { /* storage unavailable */ }
          setMonerisSession(data);
          return;
        }
        location.href = data.url; // Stripe's secure payment page
        return;
      }
      const order = await send("/api/order-request", {
        items: cart, note: note.trim(), method: chosen, customer,
      });
      try { localStorage.setItem(DETAILS_KEY, JSON.stringify(details)); } catch { /* storage unavailable */ }
      clearCart();
      setNote("");
      setPlaced(order);
      document.querySelector(".checkout-page .co-scroll")?.scrollTo(0, 0);
    } catch (err) {
      const offline = err instanceof TypeError || err instanceof SyntaxError;
      toast(offline ? "Connection problem. Nothing was ordered or charged. Please try again." : err.message);
    }
    setLoading(false);
  }

  async function placeOrder(e) {
    e.preventDefault();
    if (needsNote && note.trim().length < 2) {
      toast("Please add your preferred size and colour");
      noteBox.current.focus();
      return;
    }
    // For signed-in users entering a new card, ask via popup if they want to save it to their profile.
    if (isMonerisDirect && accountUser && !useSavedCard) {
      setSaveCardPrompt(true);
      return;
    }
    await submitOrder(false);
  }

  return (
    <Dialog open={open} onClose={onClose} closeOutside={false} className="checkout-page" aria-labelledby="coTitle">
      <div className="co-scroll">
        <header className="co-head">
          {!placed && !monerisSession && (
            <button type="button" className="co-back" onClick={onBackToBag}><Icon name="arrow" /> Back to bag</button>
          )}
          <h1 id="coTitle">{placed ? "Order Placed" : monerisSession ? "Secure Card Payment" : "Checkout"}</h1>
          <button type="button" className="icon-btn" aria-label="Close checkout" onClick={onClose}><Icon name="close" /></button>
        </header>

        {monerisSession && <div id="monerisCheckout" className="moneris-host" />}

        {placed ? (
          <div className="co-done"><Placed order={placed} tax={config.tax} onClose={onClose} /></div>
        ) : !monerisSession && (
          <form className="co-grid" onSubmit={placeOrder}>
            <section className="co-billing" aria-labelledby="billingTitle">
              <h2 id="billingTitle">Billing &amp; delivery details</h2>
              {card && !isMonerisCard
                ? <p className="co-hint">You'll enter your name and delivery address on Stripe's secure page after you place the order.</p>
                : <DetailsForm details={details} setDetails={setDetails} />}
              <label className="pay-field wide co-note">
                {needsNote ? "Preferred size and colour *" : "Order notes (optional)"}
                <textarea ref={noteBox} rows="3" maxLength="500" required={needsNote} minLength={needsNote ? 2 : undefined}
                  placeholder={needsNote ? "For example: size M, navy" : "Notes about your order, for example special notes for delivery"}
                  value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
            </section>

            <section className="co-order" aria-labelledby="orderTitle">
              <h2 id="orderTitle">Your order</h2>
              <OrderTable cart={cart} byId={byId} subtotal={subtotal} delivery={delivery} tax={tax} country={country} />
              {country !== "CA" && config.taxMode === "canada" && (
                <p className="co-hint">International orders have no Canadian sales tax. Local customs or import duties may apply on delivery.</p>
              )}

              <fieldset className="co-methods">
                <legend>Payment method</legend>
                {methods.length === 0 && (
                  <p className="pay-none">
                    Online ordering is being set up. Please email <a href={`mailto:${EMAIL}`}>{EMAIL}</a>.
                  </p>
                )}
                {methods.map(([id, name, line, more]) => (
                  <div key={id} className={cx("co-method", chosen === id && "on")}>
                    <label>
                      <input type="radio" name="method" value={id} checked={chosen === id} onChange={() => setMethod(id)} />
                      <span className={`pay-icon pay-${id}`} aria-hidden="true" />
                      <span><b>{name}</b><small>{line}</small></span>
                    </label>
                    {chosen === id && (
                      id === "card" && isMonerisDirect ? (
                        <div className="co-card-fields">
                          {savedCard && (
                            <div className="saved-card-box">
                              <label className={cx("saved-card-opt", useSavedCard && "on")}>
                                <input type="radio" name="cardChoice" checked={useSavedCard} onChange={() => setUseSavedCard(true)} />
                                <CardBrandLogo id={savedCard.brand?.toLowerCase() || "visa"} active={useSavedCard} />
                                <span>
                                  <b>{savedCard.brand} •••• {savedCard.last4}</b>
                                  <small>{savedCard.name}{savedCard.expiry ? ` · Exp ${savedCard.expiry}` : ""}</small>
                                </span>
                              </label>
                              <label className={cx("saved-card-opt", !useSavedCard && "on")}>
                                <input type="radio" name="cardChoice" checked={!useSavedCard} onChange={() => setUseSavedCard(false)} />
                                <span><b>Use a different card</b></span>
                              </label>
                            </div>
                          )}
                          {(!savedCard || !useSavedCard) && (
                            <>
                              <label className="pay-field wide">Name on card *
                                <input type="text" autoComplete="cc-name" required maxLength="100" placeholder="Name as shown on card"
                                  value={cardInfo.name} onChange={(e) => setCardInfo({ ...cardInfo, name: e.target.value })} />
                              </label>
                              <label className="pay-field wide">
                                <span className="card-label-row">
                                  <span>Card number *</span>
                                  <span className="card-brands" aria-live="polite">
                                    {cardBrand ? (
                                      <CardBrandLogo id={cardBrand.id} active />
                                    ) : (
                                      <>
                                        <CardBrandLogo id="visa" />
                                        <CardBrandLogo id="mastercard" />
                                        <CardBrandLogo id="amex" />
                                      </>
                                    )}
                                  </span>
                                </span>
                                <input type="text" inputMode="numeric" autoComplete="cc-number" required maxLength="23" placeholder="4532 0151 1283 0366"
                                  value={cardInfo.number} onChange={(e) => setCardInfo({ ...cardInfo, number: formatCardNum(e.target.value) })} />
                              </label>
                              <label className="pay-field">Expiry (MM/YY) *
                                <input type="text" inputMode="numeric" autoComplete="cc-exp" required maxLength="5" placeholder="MM/YY"
                                  value={cardInfo.expiry} onChange={(e) => setCardInfo({ ...cardInfo, expiry: formatExpiry(e.target.value) })} />
                              </label>
                              <label className="pay-field">Security code (CVV) *
                                <input type="password" inputMode="numeric" autoComplete="cc-csc" required maxLength="4" placeholder={cardBrand?.id === "amex" ? "1234" : "123"}
                                  value={cardInfo.cvv} onChange={(e) => setCardInfo({ ...cardInfo, cvv: e.target.value.replace(/\D/g, "").slice(0, 4) })} />
                              </label>
                            </>
                          )}
                        </div>
                      ) : <p className="co-method-more">{more}</p>
                    )}
                  </div>
                ))}
              </fieldset>

              {methods.length > 0 && (
                <>
                  <p className="co-privacy">
                    Your details are used to process your order and to contact you about it. They are never sold or shared for marketing.
                  </p>
                  <label className="co-agree">
                    <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                    I confirm my order and details are correct, and agree to be contacted about this order. *
                  </label>
                </>
              )}
              <button className={cx("btn co-place", loading && "loading")} disabled={loading || !chosen}>
                <span>{card ? "Place Order & Pay" : "Place Order"}</span> <Icon name="arrow" />
              </button>
              {chosen && (
                <p className="co-hint">
                  {isMonerisDirect
                    ? "Processed securely via Moneris."
                    : isMonerisCard
                      ? "You'll pay on Moneris's secure payment form next."
                      : card
                        ? "You'll pay on Stripe's secure page next."
                        : "Nothing is charged now."}
                </p>
              )}
            </section>
          </form>
        )}
      </div>
      {saveCardPrompt && (
        <div className="save-card-backdrop" role="dialog" aria-modal="true" aria-labelledby="saveCardTitle">
          <div className="save-card-dialog">
            <h3 id="saveCardTitle">Save card to your profile?</h3>
            <p className="save-card-preview">
              {cardBrand && <CardBrandLogo id={cardBrand.id} active />}
              <span>{cardBrand?.label || "Card"} •••• {cardInfo.number.replace(/\D/g, "").slice(-4)}</span>
            </p>
            <p className="co-hint">
              Save this card securely via Moneris Vault for faster future checkouts. Your CVV is never stored, and you can remove it anytime from your profile.
            </p>
            <div className="save-card-actions">
              <button type="button" className="btn" disabled={loading} onClick={() => submitOrder(true)}>Save Card &amp; Pay</button>
              <button type="button" className="btn btn-outline" disabled={loading} onClick={() => submitOrder(false)}>Pay Once (Don&apos;t Save)</button>
              <button type="button" className="account-back-btn" disabled={loading} onClick={() => setSaveCardPrompt(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
