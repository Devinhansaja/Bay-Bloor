import { useEffect, useRef, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { cx, money } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";
import { NO_SIZE, deliveryCost, emailOrder, photoOf, photoUrl } from "../catalogue.js";
import { useShop } from "../ShopContext.jsx";
import "../../styles/checkout.css";

/** Every way to pay, in the order shown. The shop only lists the ones that are switched on in the admin panel. */
const METHODS = [
  ["card", "Card, Apple Pay or Google Pay", "Visa, Mastercard, American Express and more, paid securely through Stripe."],
  ["etransfer", "Interac e-Transfer", "Place the order, then send the total from your bank."],
  ["paypal", "PayPal", "Place the order, then pay with your PayPal account."],
  ["later", "Pay later", "Place the order now. We'll contact you to arrange payment."],
];
const PROVINCES = [
  ["AB", "Alberta"], ["BC", "British Columbia"], ["MB", "Manitoba"], ["NB", "New Brunswick"], ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"], ["NT", "Northwest Territories"], ["NU", "Nunavut"], ["ON", "Ontario"], ["PE", "Prince Edward Island"],
  ["QC", "Quebec"], ["SK", "Saskatchewan"], ["YT", "Yukon"],
];
const DETAILS_KEY = "bayandbloor-details";
const blankDetails = { name: "", email: "", phone: "", line1: "", line2: "", city: "", state: "ON", postal_code: "" };

function loadDetails() {
  try { return { ...blankDetails, ...JSON.parse(localStorage.getItem(DETAILS_KEY)) }; } catch { return blankDetails; }
}

const cad = (cents) => money(cents / 100);
/** PayPal.Me opens with the amount filled in, for example paypal.me/name/189.99CAD */
const paypalLink = (name, cents) => `https://www.paypal.me/${encodeURIComponent(name)}/${(cents / 100).toFixed(2)}CAD`;

function CartLine({ line, index }) {
  const { byId, changeQty, removeLine } = useShop();
  const p = byId.get(line.id);
  return (
    <li style={{ "--i": index }}>
      <img src={photoUrl(photoOf(p))} alt="" />
      <div>
        <strong>{p.name}</strong>
        <small>Size: {line.size}{line.colour && ` · ${line.colour}`}</small>
        {money(p.price * line.qty)}
        <div className="qty">
          <button aria-label="Decrease quantity" onClick={() => changeQty(index, -1)}>−</button><span>{line.qty}</span>
          <button aria-label="Increase quantity" onClick={() => changeQty(index, 1)}>+</button>
          <button className="remove" onClick={() => removeLine(index)}>Remove</button>
        </div>
      </div>
    </li>
  );
}

function Field({ label, wide, ...props }) {
  return <label className={cx("pay-field", wide && "wide")}>{label}<input {...props} /></label>;
}

/** Name, contact and delivery address, for orders that aren't paid through Stripe. */
function DetailsForm({ details, setDetails }) {
  const set = (name) => (e) => setDetails({ ...details, [name]: e.target.value });
  return (
    <fieldset className="pay-details">
      <legend>Your details</legend>
      <Field label="Full name" wide required maxLength="100" autoComplete="name" value={details.name} onChange={set("name")} />
      <Field label="Email" type="email" required maxLength="200" autoComplete="email" value={details.email} onChange={set("email")} />
      <Field label="Phone" type="tel" required maxLength="30" autoComplete="tel" value={details.phone} onChange={set("phone")} />
      <Field label="Address" wide required maxLength="120" autoComplete="address-line1" value={details.line1} onChange={set("line1")} />
      <Field label="Apartment or suite (optional)" wide maxLength="120" autoComplete="address-line2" value={details.line2} onChange={set("line2")} />
      <Field label="City" required maxLength="80" autoComplete="address-level2" value={details.city} onChange={set("city")} />
      <label className="pay-field">Province
        <select required autoComplete="address-level1" value={details.state} onChange={set("state")}>
          {PROVINCES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <Field label="Postal code" required maxLength="7" autoComplete="postal-code" placeholder="M5X 1C7" value={details.postal_code} onChange={set("postal_code")} />
      <p className="pay-country">Delivery within Canada</p>
    </fieldset>
  );
}

/** What the customer does next, after an e-Transfer, PayPal or pay-later order is saved. */
function Placed({ order, tax, onClose }) {
  const amount = order.total === null ? null : cad(order.total);
  const taxNote = tax ? " Tax isn't included. If any is due, we'll email you before you pay." : "";
  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => toast("Copied"), () => {});
  }
  return (
    <div className="pay-done" role="status">
      <img className="coin" src="/images/logo.png" alt="" />
      <h3>Thank you! Your order is placed.</h3>
      <p className="pay-number">Order number <b>{order.id}</b> <button type="button" onClick={() => copy(order.id)}>Copy</button></p>

      {order.method === "etransfer" && (
        <ol className="pay-steps">
          <li>Open your bank's app or website and choose Interac e-Transfer.</li>
          <li>Send <b>{amount}</b> to <b>{order.etransfer}</b> <button type="button" onClick={() => copy(order.etransfer)}>Copy</button></li>
          <li>Write your order number <b>{order.id}</b> in the message.</li>
        </ol>
      )}
      {order.method === "paypal" && (
        <>
          <p>Pay <b>{amount}</b> with PayPal. Please write your order number in the PayPal note.</p>
          <a className="btn paypal-btn" href={paypalLink(order.paypal, order.total)} target="_blank" rel="noopener noreferrer">
            Pay {amount} with PayPal <Icon name="arrow" />
          </a>
        </>
      )}
      {order.method === "later" && (
        <p>{amount ? <>Your total is <b>{amount}</b>. </> : <>We'll confirm the delivery fee and total. </>}We'll contact you to arrange payment.</p>
      )}
      <p className="pay-hint">
        {order.method === "later" ? "" : "We'll prepare your order once your payment arrives."}
        {order.method !== "later" && taxNote} Please keep your order number.
      </p>
      <button className="btn light" onClick={onClose}>Continue Shopping</button>
    </div>
  );
}

export default function CartDrawer({ open, onClose }) {
  const { cart, byId, subtotal, config, clearCart } = useShop();
  const [note, setNote] = useState("");
  const [step, setStep] = useState("bag"); // bag, pay or done
  const [method, setMethod] = useState("");
  const [details, setDetails] = useState(loadDetails);
  const [placed, setPlaced] = useState(null);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(false); // lines slide in only just after the bag opens
  const noteBox = useRef(null);
  const delivery = deliveryCost(cart, byId, config.shipping);
  const needsNote = cart.some((line) => line.size === NO_SIZE);
  const methods = METHODS.filter(([id]) => config.methods?.[id]);
  const chosen = methods.some(([id]) => id === method) ? method : methods[0]?.[0] || "";

  useEffect(() => {
    if (!open) return undefined;
    setOpening(true);
    const timer = setTimeout(() => setOpening(false), 1500);
    return () => clearTimeout(timer);
  }, [open]);

  // A finished order isn't shown again the next time the bag opens.
  useEffect(() => {
    if (!open && step === "done") { setStep("bag"); setPlaced(null); }
  }, [open, step]);
  useEffect(() => { if (!cart.length && step === "pay") setStep("bag"); }, [cart.length, step]);

  // Coming back with the browser's Back button: make the pay button usable again.
  useEffect(() => {
    const onShow = (e) => { if (e.persisted) setLoading(false); };
    addEventListener("pageshow", onShow);
    return () => removeEventListener("pageshow", onShow);
  }, []);

  function toCheckout() {
    const text = note.trim();
    if (needsNote && text.length < 2) {
      toast("Please add your preferred size and colour");
      noteBox.current.focus();
      return;
    }
    if (!methods.length) {
      emailOrder(cart, byId, subtotal, text);
      toast("Opening your email app. Press send there to place your request.");
      return;
    }
    setStep("pay");
  }

  async function send(url, body) {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error);
    return data;
  }

  async function pay(e) {
    e.preventDefault();
    setLoading(true);
    try {
      if (chosen === "card") {
        const data = await send("/api/checkout", { items: cart, note: note.trim() });
        location.href = data.url; // Stripe's secure payment page
        return;
      }
      const { line1, line2, city, state, postal_code, ...person } = details;
      const order = await send("/api/order-request", {
        items: cart, note: note.trim(), method: chosen, customer: { ...person, address: { line1, line2, city, state, postal_code } },
      });
      try { localStorage.setItem(DETAILS_KEY, JSON.stringify(details)); } catch { /* storage unavailable */ }
      clearCart();
      setNote("");
      setPlaced(order);
      setStep("done");
    } catch (err) {
      const offline = err instanceof TypeError || err instanceof SyntaxError;
      toast(offline ? "Connection problem. Nothing was ordered or charged. Please try again." : err.message);
    }
    setLoading(false);
  }

  const total = delivery === null ? null : subtotal + delivery;
  const title = { bag: "Your Bag", pay: "Checkout", done: "Order Placed" }[step];

  return (
    <Dialog open={open} onClose={onClose} className={cx("drawer", opening && "opening")} id="cart" aria-labelledby="cartTitle">
      <div className="drawer-head">
        {step === "pay" && (
          <button className="icon-btn pay-back" aria-label="Back to your bag" onClick={() => setStep("bag")}><Icon name="arrow" /></button>
        )}
        <h2 id="cartTitle">{title}</h2>
        <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      </div>

      {step === "done" && placed && <div className="pay-body"><Placed order={placed} tax={config.tax} onClose={onClose} /></div>}

      {step === "pay" && (
        <form className="pay-body" id="payForm" onSubmit={pay}>
          <fieldset className="pay-methods">
            <legend>Choose how to pay</legend>
            {methods.map(([id, name, text]) => (
              <label key={id} className={cx("pay-method", chosen === id && "on")}>
                <input type="radio" name="method" value={id} checked={chosen === id} onChange={() => setMethod(id)} />
                <span className={`pay-icon pay-${id}`} aria-hidden="true" />
                <span><b>{name}</b><small>{text}</small></span>
              </label>
            ))}
          </fieldset>
          {chosen !== "card" && <DetailsForm details={details} setDetails={setDetails} />}
        </form>
      )}

      {step === "bag" && (
        <ul className="cart-items" id="cartItems">
          {cart.map((line, i) => <CartLine key={`${line.id}|${line.size}|${line.colour}`} line={line} index={i} />)}
          {cart.length === 0 && <li className="cart-empty">Your bag is empty.</li>}
        </ul>
      )}

      {step !== "done" && (
        <div className="drawer-foot">
          {step === "bag" && (
            <div id="noteBox" hidden={!cart.length}>
              <label htmlFor="orderNote">{needsNote ? "Preferred size and colour (required)" : "Order note (optional)"}</label>
              <textarea ref={noteBox} id="orderNote" rows="2" maxLength="500" value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          )}
          <p><span>Subtotal</span><strong id="subtotal">{money(subtotal)}</strong></p>
          {cart.length > 0 && delivery !== null && (
            <p><span>Delivery within Canada</span><strong id="delivery">{delivery === 0 ? "Free" : money(delivery)}</strong></p>
          )}
          {step === "pay" && total !== null && <p className="pay-total"><span>Total</span><strong>{money(total)}</strong></p>}

          {step === "bag" ? (
            <button key="checkout" type="button" className="btn" id="checkout" disabled={!cart.length} onClick={toCheckout}>
              <span>{methods.length ? "Checkout" : "Email This Order"}</span> <Icon name="arrow" />
            </button>
          ) : (
            <button key="place" type="submit" className={cx("btn", loading && "loading")} id="placeOrder" form="payForm" disabled={loading || !chosen}>
              <span>{chosen === "card" ? "Pay Securely" : "Place Order"}</span> <Icon name="arrow" />
            </button>
          )}
          <small>
            {step === "bag" && (methods.length
              ? "Choose how to pay on the next step."
              : "Opens your email app with the order filled in. Nothing is charged here.")}
            {step === "pay" && (chosen === "card"
              ? `${config.tax ? "Tax is calculated on the next page. " : ""}You'll enter your card on Stripe's secure page.`
              : "Nothing is charged now. You'll see how to pay after you place the order.")}
          </small>
        </div>
      )}
    </Dialog>
  );
}
