import { useEffect, useRef, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { cx, money } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";
import { NO_SIZE, deliveryCost, emailOrder, photoOf, photoUrl } from "../catalogue.js";
import { useShop } from "../ShopContext.jsx";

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

export default function CartDrawer({ open, onClose }) {
  const { cart, byId, subtotal, config } = useShop();
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState(false); // lines slide in only just after the bag opens
  const noteBox = useRef(null);
  const delivery = deliveryCost(cart, byId, config.shipping);
  const needsNote = cart.some((line) => line.size === NO_SIZE);

  useEffect(() => {
    if (!open) return undefined;
    setOpening(true);
    const timer = setTimeout(() => setOpening(false), 1500);
    return () => clearTimeout(timer);
  }, [open]);

  // Coming back with the browser's Back button: make the pay button usable again.
  useEffect(() => {
    const onShow = (e) => { if (e.persisted) setLoading(false); };
    addEventListener("pageshow", onShow);
    return () => removeEventListener("pageshow", onShow);
  }, []);

  async function checkout() {
    const text = note.trim();
    if (needsNote && text.length < 2) {
      toast("Please add your preferred size and colour");
      noteBox.current.focus();
      return;
    }
    if (!config.payments) {
      emailOrder(cart, byId, subtotal, text);
      toast("Opening your email app. Press send there to place your request.");
      return;
    }
    setLoading(true);
    try {
      const r = await fetch("/api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items: cart, note: text }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      location.href = data.url; // Stripe's secure payment page
    } catch (err) {
      const offline = err instanceof TypeError || err instanceof SyntaxError;
      toast(offline ? "Connection problem. You have not been charged. Please try again." : err.message);
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} className={cx("drawer", opening && "opening")} id="cart" aria-labelledby="cartTitle">
      <div className="drawer-head">
        <h2 id="cartTitle">Your Bag</h2>
        <button className="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
      </div>
      <ul className="cart-items" id="cartItems">
        {cart.map((line, i) => <CartLine key={`${line.id}|${line.size}|${line.colour}`} line={line} index={i} />)}
        {cart.length === 0 && <li className="cart-empty">Your bag is empty.</li>}
      </ul>
      <div className="drawer-foot">
        <div id="noteBox" hidden={!cart.length}>
          <label htmlFor="orderNote">{needsNote ? "Preferred size and colour (required)" : "Order note (optional)"}</label>
          <textarea ref={noteBox} id="orderNote" rows="2" maxLength="500" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <p><span>Subtotal</span><strong id="subtotal">{money(subtotal)}</strong></p>
        {cart.length > 0 && delivery !== null && (
          <p><span>Delivery within Canada</span><strong id="delivery">{delivery === 0 ? "Free" : money(delivery)}</strong></p>
        )}
        <button className={cx("btn", loading && "loading")} id="checkout" disabled={!cart.length || loading} onClick={checkout}>
          <span>{config.payments ? "Pay Securely" : "Email This Order"}</span> <Icon name="arrow" />
        </button>
        <small>
          {config.payments
            ? `${config.tax ? "Tax is calculated at checkout. " : ""}Card payment is handled by Stripe.`
            : "Opens your email app with the order filled in. Nothing is charged here."}
        </small>
      </div>
    </Dialog>
  );
}
