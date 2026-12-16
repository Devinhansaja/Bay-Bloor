import { useState } from "react";
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from "firebase/auth";
import { auth } from "../shared/firebase.js";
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
  const toDollars = (cents) => (cents === null || cents === undefined ? "" : (cents / 100).toFixed(2));
  const [shipping, setShipping] = useState(toDollars(settings.shipping));
  const [shippingUs, setShippingUs] = useState(toDollars(settings.shippingUs));
  const [shippingIntl, setShippingIntl] = useState(toDollars(settings.shippingIntl));
  const [tax, setTax] = useState(settings.tax || "canada");
  const [on, setOn] = useState(settings.on);
  const [saving, setSaving] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api("PUT", "/settings", { shipping, shippingUs, shippingIntl, tax, on });
      await refresh();
      toast("Settings saved");
    } catch (err) { toast(err.message); }
    setSaving(false);
  }

  return (
    <form className="card form" id="settingsForm" style={inOrder(8)} onSubmit={onSubmit}>
      <h2>Delivery &amp; Tax Settings</h2>
      <p>Currency: <b>CAD (Canadian dollars)</b></p>
      <label>Canada delivery fee (CAD)
        <span className="prefix-input"><span>CA$</span>
          <input name="shipping" type="number" min="0" max="1000" step="0.01" required
            placeholder="10.00" value={shipping} onChange={(e) => setShipping(e.target.value)} />
        </span>
      </label>
      <label>USA delivery fee (CAD)
        <span className="prefix-input"><span>CA$</span>
          <input name="shippingUs" type="number" min="0" max="1000" step="0.01" required
            placeholder="25.00" value={shippingUs} onChange={(e) => setShippingUs(e.target.value)} />
        </span>
      </label>
      <label>International delivery fee — other countries (CAD)
        <span className="prefix-input"><span>CA$</span>
          <input name="shippingIntl" type="number" min="0" max="1000" step="0.01" required
            placeholder="45.00" value={shippingIntl} onChange={(e) => setShippingIntl(e.target.value)} />
        </span>
      </label>
      <p className="hint">Enter 0 for free delivery in any zone. The shop picks the right fee automatically from the customer's country.</p>
      <label>Canadian sales tax
        <select name="tax" required value={tax} onChange={(e) => setTax(e.target.value)}>
          <option value="canada">Automatic by Canadian province (HST/GST — 0% outside Canada)</option>
          <option value="none">Don't add tax at checkout</option>
        </select>
      </label>
      <p className="hint">When set to Automatic, Ontario orders add 13% HST, BC adds 12%, Alberta adds 5% GST, etc., and orders outside Canada have 0% Canadian tax.</p>
      <label className="check"><input type="checkbox" name="on" checked={on} onChange={(e) => setOn(e.target.checked)} /> Accept online card payments</label>
      <button className="btn" disabled={saving}>Save Settings</button>
    </form>
  );
}

/** e-Transfer, PayPal and pay later: the shop saves the order, and you mark it as paid when the money arrives. */
function MethodsForm({ methods, shippingSet, refresh }) {
  const [values, setValues] = useState(() => ({ ...methods }));
  const [saving, setSaving] = useState(false);
  const check = (name) => ({ type: "checkbox", checked: values[name], onChange: (e) => setValues({ ...values, [name]: e.target.checked }) });
  const text = (name) => ({ value: values[name], onChange: (e) => setValues({ ...values, [name]: e.target.value }) });

  async function onSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await api("PUT", "/methods", values);
      await refresh();
      toast("Payment methods saved");
    } catch (err) { toast(err.message); }
    setSaving(false);
  }

  const showing = [
    methods.live.card && "Card, Apple Pay and Google Pay", methods.live.etransfer && "Interac e-Transfer",
    methods.live.paypal && "PayPal", methods.live.later && "Pay later",
  ].filter(Boolean);

  return (
    <form className="card form methods-form" style={inOrder(9)} onSubmit={onSubmit}>
      <h2>Other payment methods</h2>
      <p className="hint">
        Customers place the order in the shop and pay you directly. Each order shows in Orders as “Waiting for payment”.
        Press “Mark as paid” when the money arrives. Card, Apple Pay and Google Pay come from the Stripe checklist above.
      </p>
      <div className="method-box">
        <label className="check"><input {...check("etransfer")} /> <b>Interac e-Transfer</b></label>
        <label>Email address that receives e-Transfers
          <input type="email" maxLength="200" placeholder="payments@example.com" required={values.etransfer} {...text("etransferEmail")} />
        </label>
      </div>
      <div className="method-box">
        <label className="check"><input {...check("paypal")} /> <b>PayPal</b></label>
        <label>PayPal.Me name
          <span className="prefix-input"><span>paypal.me/</span>
            <input maxLength="60" placeholder="yourname" required={values.paypal} {...text("paypalMe")} /></span>
        </label>
      </div>
      <div className="method-box">
        <label className="check"><input {...check("later")} /> <b>Pay later</b></label>
        <p className="hint">The customer places the order and you contact them to arrange payment.</p>
      </div>
      {!shippingSet && (values.etransfer || values.paypal) && (
        <p className="error">Save the delivery fee above first. e-Transfer and PayPal need the full total, so they stay hidden until then.</p>
      )}
      <p className="hint">In the shop now: <b>{showing.length ? showing.join(", ") : "none, so customers order by email"}</b></p>
      <button className="btn" disabled={saving}>Save Payment Methods</button>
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
      <MethodsForm key={JSON.stringify(data.methods)} methods={data.methods} shippingSet={settings.shipping !== null} refresh={refresh} />
      <ChangePasswordForm />
    </>
  );
}

function ChangePasswordForm() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError("");
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      if (!auth) throw new Error("Firebase Authentication is not configured.");
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user?.email) throw new Error("Please sign out and sign in again to change your password.");
      const credential = EmailAuthProvider.credential(user.email, currentPassword);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPassword);
      await api("POST", "/sessions/revoke-others").catch(() => {});
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast("Password changed");
    } catch (err) {
      if (err?.code === "auth/wrong-password" || err?.code === "auth/invalid-credential") {
        setError("Current password is incorrect.");
      } else if (err?.code === "auth/weak-password") {
        setError("Please choose a stronger password.");
      } else {
        setError(err?.message || "Could not change password.");
      }
    }
    setSaving(false);
  }

  return (
    <form className="card form" style={inOrder(10)} onSubmit={onSubmit}>
      <h2>Change password</h2>
      <p className="hint">Update your Firebase administrator password after signing in.</p>
      <label>Current password
        <input type="password" autoComplete="current-password" required maxLength="200"
          value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
      </label>
      <label>New password (8+ characters)
        <input type="password" autoComplete="new-password" required minLength="8" maxLength="200"
          value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
      </label>
      <label>Confirm new password
        <input type="password" autoComplete="new-password" required minLength="8" maxLength="200"
          value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn" disabled={saving}>Change Password</button>
    </form>
  );
}
