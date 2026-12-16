// Pieces of the checkout page: the ways to pay, the billing details form and the "order placed" screen.
import { cx, money } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";

/** Every way to pay, in the order shown: [id, name, short line, what happens next]. The shop only lists the ones switched on in the admin panel. */
export const METHODS = [
  ["card", "Card, Apple Pay or Google Pay", "Visa, Mastercard, American Express and more.",
    "After you place the order you'll go to Stripe's secure payment page to pay by card, Apple Pay or Google Pay. Your card details are never stored on our website."],
  ["etransfer", "Interac e-Transfer", "Send the total from your bank.",
    "Place the order, then send the total by Interac e-Transfer from your bank's app. We'll show you the email address and your order number to write in the message. Your order is prepared once the payment arrives."],
  ["paypal", "PayPal", "Pay with your PayPal account.",
    "Place the order, then pay the total with PayPal. A button with the amount filled in opens on the next screen. Your order is prepared once the payment arrives."],
  ["later", "Pay later", "Order now, pay when we contact you.",
    "Place the order now and nothing is charged. We'll contact you by email or phone to confirm your order and arrange payment."],
];
const PROVINCES = [
  ["AB", "Alberta"], ["BC", "British Columbia"], ["MB", "Manitoba"], ["NB", "New Brunswick"], ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"], ["NT", "Northwest Territories"], ["NU", "Nunavut"], ["ON", "Ontario"], ["PE", "Prince Edward Island"],
  ["QC", "Quebec"], ["SK", "Saskatchewan"], ["YT", "Yukon"],
];
export const DETAILS_KEY = "bayandbloor-details";
const blankDetails = { name: "", email: "", phone: "", line1: "", line2: "", city: "", state: "ON", postal_code: "" };

export function loadDetails() {
  try { return { ...blankDetails, ...JSON.parse(localStorage.getItem(DETAILS_KEY)) }; } catch { return blankDetails; }
}

const cad = (cents) => money(cents / 100);
/** PayPal.Me opens with the amount filled in, for example paypal.me/name/189.99CAD */
const paypalLink = (name, cents) => `https://www.paypal.me/${encodeURIComponent(name)}/${(cents / 100).toFixed(2)}CAD`;

function Field({ label, wide, ...props }) {
  return <label className={cx("pay-field", wide && "wide")}>{label}<input {...props} /></label>;
}

/** Name, contact and delivery address. */
export function DetailsForm({ details, setDetails }) {
  const set = (name) => (e) => setDetails({ ...details, [name]: e.target.value });
  return (
    <div className="pay-details">
      <Field label="Full name *" wide required maxLength="100" autoComplete="name" value={details.name} onChange={set("name")} />
      <Field label="Email address *" type="email" required maxLength="200" autoComplete="email" value={details.email} onChange={set("email")} />
      <Field label="Phone *" type="tel" required maxLength="30" autoComplete="tel" value={details.phone} onChange={set("phone")} />
      <p className="pay-country wide">Country: <b>Canada</b></p>
      <Field label="Street address *" wide required maxLength="120" autoComplete="address-line1" placeholder="House number and street name"
        value={details.line1} onChange={set("line1")} />
      <Field label="Apartment, suite, unit (optional)" wide maxLength="120" autoComplete="address-line2" value={details.line2} onChange={set("line2")} />
      <Field label="Town / City *" required maxLength="80" autoComplete="address-level2" value={details.city} onChange={set("city")} />
      <label className="pay-field">Province *
        <select required autoComplete="address-level1" value={details.state} onChange={set("state")}>
          {PROVINCES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
        </select>
      </label>
      <Field label="Postal code *" required maxLength="7" autoComplete="postal-code" placeholder="M5X 1C7" value={details.postal_code} onChange={set("postal_code")} />
    </div>
  );
}

/** What the customer does next, after an e-Transfer, PayPal or pay-later order is saved. */
export function Placed({ order, tax, onClose }) {
  const amount = order.total === null ? null : cad(order.total);
  const taxNote = tax ? " Tax isn't included. If any is due, we'll email you before you pay." : "";
  function copy(text) {
    navigator.clipboard?.writeText(text).then(() => toast("Copied"), () => {});
  }
  return (
    <div className="pay-done" role="status">
      <img className="coin" src="/images/logo.png" alt="" />
      <h2>Thank you! Your order is placed.</h2>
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
      {order.method === "card" && (
        <p>Your card payment of <b>{amount}</b> has been received. We'll prepare your order right away.</p>
      )}
      {order.method === "later" && (
        <p>{amount ? <>Your total is <b>{amount}</b>. </> : <>We'll confirm the delivery fee and total. </>}We'll contact you to arrange payment.</p>
      )}
      <p className="pay-hint">
        {order.method === "later" || order.method === "card" ? "" : "We'll prepare your order once your payment arrives."}
        {order.method !== "later" && order.method !== "card" && taxNote} Please keep your order number.
      </p>
      <button className="btn light" onClick={onClose}>Continue Shopping</button>
    </div>
  );
}
