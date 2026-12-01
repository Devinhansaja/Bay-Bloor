import { useEffect, useEffectEvent, useState } from "react";
import Dialog from "../../shared/Dialog.jsx";
import { toast } from "../../shared/toast.jsx";
import { EMAIL } from "../catalogue.js";
import { celebrate } from "../effects.js";
import { useShop } from "../ShopContext.jsx";
import { orderReturn, orderSession } from "../startup.js";

const CHECKING = { title: "Checking your payment…", text: "This only takes a moment." };
const UNSURE = { title: "We're still confirming your payment", text: `Please don't pay again. If you don't hear from us, email ${EMAIL}.` };

/** Shown after a customer comes back from Stripe. Only the server can say that an order is paid. */
export default function ThanksDialog() {
  const { clearCart } = useShop();
  const [open, setOpen] = useState(orderReturn === "success");
  const [message, setMessage] = useState(CHECKING);

  const onPaid = useEffectEvent((id) => {
    clearCart();
    setMessage({ title: "Thank you!", text: `Your payment was received. Your order number is ${id}.` });
    celebrate();
  });

  useEffect(() => {
    if (orderReturn === "cancelled") toast("Payment cancelled. Your bag is still here.");
    if (orderReturn !== "success") return undefined;
    let active = true;
    (async () => {
      for (let attempt = 0; attempt < 5 && active; attempt++) {
        try {
          const r = await fetch(`/api/order?session_id=${encodeURIComponent(orderSession)}`);
          const order = await r.json();
          if (!active) return;
          if (r.ok && order.payment === "paid") { onPaid(order.id); return; }
          if (r.status === 404) break;
        } catch { /* try again */ }
        await new Promise((done) => setTimeout(done, 2000));
      }
      if (active) setMessage(UNSURE);
    })();
    return () => { active = false; };
  }, []);

  return (
    <Dialog open={open} onClose={() => setOpen(false)} className="modal thanks" id="thanks" aria-labelledby="thanksTitle">
      <img className="coin" src="/images/logo.png" alt="" />
      <h2 id="thanksTitle" aria-live="polite">{message.title}</h2>
      <p aria-live="polite">{message.text}</p>
      <button className="btn" onClick={() => setOpen(false)}>Continue Shopping</button>
    </Dialog>
  );
}
