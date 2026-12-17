import { useEffect, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { cx, money } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { deliveryCost, photoOf, photoUrl } from "../catalogue.js";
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

/** The bag. Checkout opens the checkout page. */
export default function CartDrawer({ open, onClose, onCheckout }) {
  const { cart, byId, subtotal, config } = useShop();
  const [opening, setOpening] = useState(false); // lines slide in only just after the bag opens
  const delivery = deliveryCost(cart, byId, config.shipping);

  useEffect(() => {
    if (!open) return undefined;
    setOpening(true);
    const timer = setTimeout(() => setOpening(false), 1500);
    return () => clearTimeout(timer);
  }, [open]);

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
        <p><span>Subtotal</span><strong id="subtotal">{money(subtotal)}</strong></p>
        {cart.length > 0 && delivery !== null && (
          <p><span>Shipping</span><strong id="delivery">{delivery === 0 ? "Standard Shipping — Confirmed after order" : money(delivery)}</strong></p>
        )}
        <button type="button" className="btn" id="checkout" disabled={!cart.length} onClick={onCheckout}>
          <span>Checkout</span> <Icon name="arrow" />
        </button>
        <small>Enter your details and choose how to pay on the next page.</small>
      </div>
    </Dialog>
  );
}
