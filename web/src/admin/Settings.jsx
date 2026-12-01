import { useState } from "react";
import { cx } from "../shared/format.js";
import { toast } from "../shared/toast.jsx";
import { api } from "./api.js";
import { order as inOrder } from "./helpers.jsx";

function PaymentStatus({ payments }) {
  const live = payments.mode === "live";
  if (!payments.ready) return <span className="pill bad">Payments off</span>;
  return <span className={cx("pill", live ? "good" : "warn")}>{live ? "Real payments on" : "Test payments on"}</span>;
}

function SettingsForm({ settings, refresh }) {
  const [shipping, setShipping] = useState(settings.shipping === null ? "" : (settings.shipping / 100).toFixed(2));
  const [tax, setTax] = useState(settings.tax || "");
  const [on, setOn] = useState(settings.on);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api("PUT", "/settings", { shipping, tax, on });
      await refresh();
      toast("Settings saved");
    } catch (err) { toast(err.message); }
    setSaving(false);
  }

  return (
    <form className="card form" id="settingsForm" style={inOrder(8)} onSubmit={onSubmit}>
      <h2>Payment settings</h2>
      <p>Currency: <b>CAD (Canadian dollars)</b></p>
      <label>Delivery fee within Canada (CAD) <input name="shipping" type="number" min="0" max="1000" step="0.01" required
        placeholder="Enter 0 for free delivery" value={shipping} onChange={(e) => setShipping(e.target.value)} /></label>
      <label>Sales tax
        <select name="tax" required value={tax} onChange={(e) => setTax(e.target.value)}>
          <option value="">Choose…</option>
          <option value="stripe">Calculate with Stripe Tax (set it up in Stripe first)</option>
          <option value="none">Don't add tax at checkout</option>
        </select>
      </label>
      <p className="hint">Ask your accountant which tax option is right for your business.</p>
      <label className="check"><input type="checkbox" name="on" checked={on} onChange={(e) => setOn(e.target.checked)} /> Accept online payments</label>
      <button className="btn" disabled={saving}>Save Settings</button>
    </form>
  );
}

export default function Settings({ data, refresh }) {
  const { settings, payments } = data;
  return (
    <>
      <header><h1>Settings</h1><PaymentStatus payments={payments} /></header>
      <div className="card" style={inOrder(0)}>
        <h2>Online payment checklist</h2>
        <ul className="checklist">
          {payments.checklist.map((item, i) => (
            <li key={item.text} className={item.ok ? "ok" : undefined} style={inOrder(i + 1)}>{item.text}</li>
          ))}
        </ul>
      </div>
      {/* The form starts again only when the saved settings change, so unsaved edits are kept */}
      <SettingsForm key={JSON.stringify(settings)} settings={settings} refresh={refresh} />
    </>
  );
}
