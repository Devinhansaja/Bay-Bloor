import { useState } from "react";
import { cx } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { api } from "./api.js";
import { CountUp, cents, order as inOrder } from "./helpers.jsx";

const PAYMENT = {
  paid: ["good", "Paid"], pending: ["warn", "Waiting for payment"], failed: ["bad", "Payment failed"],
  expired: ["", "Not completed"], refunded: ["bad", "Refunded"], part_refunded: ["warn", "Partly refunded"],
};
const METHOD = { card: "Card (Stripe)", etransfer: "Interac e-Transfer", paypal: "PayPal", later: "Pay later" };
const WAITING = { etransfer: "Waiting for e-Transfer", paypal: "Waiting for PayPal", later: "To arrange payment" };
const FILTERS = {
  paid: ["Paid orders", (o) => o.payment === "paid"],
  all: ["All orders", () => true],
  unpaid: ["Not paid", (o) => o.payment !== "paid" && !o.payment.endsWith("refunded")],
  refunded: ["Refunded", (o) => o.payment.endsWith("refunded")],
};
const dateText = (ms) => new Date(ms).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });

function Row({ name, amount, sum }) {
  return <tr className={sum ? "sum" : undefined}><td>{name}</td><td>{cents(amount)}</td></tr>;
}

function Items({ order: o }) {
  return (
    <div>
      <h3>Items</h3>
      <table>
        <tbody>
          {o.items.map((item, i) => (
            <Row key={i} amount={item.price * item.qty} name={(
              <>
                {item.qty} × {item.name}<br />
                <small>{item.tagNo && `#${item.tagNo} · `}Size: {item.size}{item.colour && ` · Colour: ${item.colour}`}</small>
              </>
            )} />
          ))}
          <Row name="Subtotal" amount={o.subtotal} sum />
          {o.total !== null && (
            <>
              <Row name="Delivery" amount={o.shipping} />
              {o.method === "card" && <Row name="Tax" amount={o.tax} />}
              <Row name="Total" amount={o.total} sum />
            </>
          )}
        </tbody>
      </table>
      {o.stock_short === 1 && <p className="error">Not enough stock was left when this order was paid. Check it before you ship.</p>}
      {o.note && <><h3>Customer note</h3><p>{o.note}</p></>}
    </div>
  );
}

/** For e-Transfer, PayPal and pay-later orders: say when the money arrived, or that it won't. */
function PaidByHand({ order: o, refresh }) {
  const [saving, setSaving] = useState(false);
  if (o.method === "card" || o.payment !== "pending") return null;

  async function save(payment, question) {
    if (!confirm(question)) return;
    setSaving(true);
    try {
      await api("PUT", `/orders/${o.id}`, { payment });
      toast(payment === "paid" ? "Marked as paid" : "Marked as not paid");
      await refresh();
    } catch (err) { toast(err.message); }
    setSaving(false);
  }

  const amount = o.total === null ? "the total" : cents(o.total);
  return (
    <div className="paid-by-hand">
      <h3>Payment</h3>
      <p className="hint">Check your {o.method === "paypal" ? "PayPal account" : o.method === "etransfer" ? "bank" : "records"} for {amount} with order number {o.id}.</p>
      <div className="paid-buttons">
        <button className="btn" disabled={saving} onClick={() => save("paid", `Mark ${o.id} as paid? Its items will be taken out of stock.`)}>Mark as Paid</button>
        <button className="btn light" disabled={saving} onClick={() => save("expired", `Mark ${o.id} as not paid? Use this if the customer won't pay.`)}>Not Paid</button>
      </div>
    </div>
  );
}

function Customer({ order: o }) {
  const a = o.address;
  const lines = [a.line1, a.line2, [a.city, a.state, a.postal_code].filter(Boolean).join(", "), a.country].filter(Boolean);
  if (!o.email) return null;
  return (
    <>
      <h3>Customer</h3>
      <p>{o.name}<br /><a href={`mailto:${encodeURIComponent(o.email)}`}>{o.email}</a><br />{o.phone}</p>
      <h3>Delivery address</h3>
      <p>{lines.map((line, i) => <span key={i}>{line}<br /></span>)}</p>
    </>
  );
}

function OrderCard({ order: o, index, statuses, refresh }) {
  const [saving, setSaving] = useState(null); // the new status while it's being saved
  const [opened, setOpened] = useState(false); // animate only when it's opened by hand
  const [tone, label] = o.payment === "pending" && WAITING[o.method] ? ["warn", WAITING[o.method]] : PAYMENT[o.payment] || ["", o.payment];

  async function changeStatus(status) {
    setSaving(status);
    try {
      await api("PUT", `/orders/${o.id}`, { status });
      toast("Order status saved");
      await refresh();
    } catch (err) { toast(err.message); }
    setSaving(null);
  }

  return (
    <details className={cx("order", opened && "opened")} style={inOrder(index)}>
      <summary onClick={() => setOpened(true)}>
        <span><b>{o.id}</b><small>{dateText(o.created_at)} · {METHOD[o.method] || o.method}</small></span>
        <span>{o.name || "No customer details yet"}<small>{o.email}</small></span>
        <b>{cents(o.total ?? o.subtotal)}</b>
        <span className={cx("pill", tone)}>{label}{!o.live && " (test)"}</span>
        <span className="pill status">{saving ?? o.status}</span>
      </summary>
      <div className="order-body">
        <Items order={o} />
        <div>
          <PaidByHand order={o} refresh={refresh} />
          <Customer order={o} />
          <h3>Order status</h3>
          <select aria-label="Order status" value={saving ?? o.status} disabled={saving !== null} onChange={(e) => changeStatus(e.target.value)}>
            {statuses.map((status) => <option key={status}>{status}</option>)}
          </select>
          <p className="hint">
            Changing the status doesn't email the customer or refund them.
            {o.method === "card" ? " Make refunds in your Stripe Dashboard." : " Send any refund the same way the customer paid."}
          </p>
        </div>
      </div>
    </details>
  );
}

export default function Orders({ data, refresh }) {
  const { stats, orders, statuses, payments } = data;
  const [filter, setFilter] = useState("paid");
  const [search, setSearch] = useState("");
  const test = payments.mode === "live" ? "" : " (test)";
  const q = search.trim().toLowerCase();
  const list = orders.filter((o) => FILTERS[filter][1](o) && `${o.id} ${o.name || ""} ${o.email || ""}`.toLowerCase().includes(q));

  return (
    <>
      <header>
        <h1>Orders</h1>
        <button className="btn light" onClick={() => refresh().then(() => toast("Up to date"), (e) => toast(e.message))}>Refresh</button>
      </header>
      <div className="stats">
        <div style={inOrder(0)}><CountUp value={stats.paid} /><span>Paid orders{test}</span></div>
        <div style={inOrder(1)}><CountUp value={stats.revenue} format={cents} /><span>Total paid{test}</span></div>
        <div style={inOrder(2)}><CountUp value={stats.fresh} /><span>New, to prepare{test}</span></div>
      </div>
      <div className="filters">
        <select aria-label="Filter orders" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {Object.entries(FILTERS).map(([id, [label]]) => <option key={id} value={id}>{label}</option>)}
        </select>
        <input type="search" placeholder="Search name, email or order number" aria-label="Search orders"
          value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {list.map((o, i) => <OrderCard key={o.id} order={o} index={i + 3} statuses={statuses} refresh={refresh} />)}
      {list.length === 0 && <p className="empty">No orders here yet.</p>}
    </>
  );
}
