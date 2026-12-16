// Pieces of the checkout page: the ways to pay, the billing details form and the "order placed" screen.
import { useEffect, useMemo, useRef, useState } from "react";
import { cx, money } from "../../shared/format.js";
import Icon from "../../shared/Icon.jsx";
import { toast } from "../../shared/toast.jsx";

/** Every way to pay, in the order shown: [id, name, short line, what happens next]. The shop only lists the ones switched on in the admin panel. */
export const METHODS = [
  ["card", "Credit or Debit Card", "Visa, Mastercard, American Express and more.",
    "After you place the order you'll complete payment securely by card. Your card details are never stored on our website."],
  ["etransfer", "Interac e-Transfer", "Send the total from your bank.",
    "Place the order, then send the total by Interac e-Transfer from your bank's app. We'll show you the email address and your order number to write in the message. Your order is prepared once the payment arrives."],
  ["paypal", "PayPal", "Pay with your PayPal account.",
    "Place the order, then pay the total with PayPal. A button with the amount filled in opens on the next screen. Your order is prepared once the payment arrives."],
  ["later", "Pay later", "Order now, pay when we contact you.",
    "Place the order now and nothing is charged. We'll contact you by email to confirm your order and arrange payment."],
];
const PROVINCES = [
  ["AB", "Alberta"], ["BC", "British Columbia"], ["MB", "Manitoba"], ["NB", "New Brunswick"], ["NL", "Newfoundland and Labrador"],
  ["NS", "Nova Scotia"], ["NT", "Northwest Territories"], ["NU", "Nunavut"], ["ON", "Ontario"], ["PE", "Prince Edward Island"],
  ["QC", "Quebec"], ["SK", "Saskatchewan"], ["YT", "Yukon"],
];
const COUNTRY_CODES = [
  "AF","AL","DZ","AD","AO","AG","AR","AM","AU","AT","AZ","BS","BH","BD","BB","BY","BE","BZ","BJ","BT","BO","BA","BW","BR","BN","BG","BF","BI",
  "KH","CM","CA","CV","CF","TD","CL","CN","CO","KM","CG","CD","CR","CI","HR","CU","CY","CZ","DK","DJ","DM","DO","EC","EG","SV","GQ","ER","EE",
  "SZ","ET","FJ","FI","FR","GA","GM","GE","DE","GH","GR","GD","GT","GN","GW","GY","HT","HN","HK","HU","IS","IN","ID","IR","IQ","IE","IL","IT",
  "JM","JP","JO","KZ","KE","KI","KW","KG","LA","LV","LB","LS","LR","LY","LI","LT","LU","MO","MG","MW","MY","MV","ML","MT","MH","MR","MU","MX",
  "FM","MD","MC","MN","ME","MA","MZ","MM","NA","NR","NP","NL","NZ","NI","NE","NG","KP","MK","NO","OM","PK","PW","PS","PA","PG","PY","PE","PH",
  "PL","PT","QA","RO","RU","RW","KN","LC","VC","WS","SM","ST","SA","SN","RS","SC","SL","SG","SK","SI","SB","SO","ZA","KR","SS","ES","LK","SD",
  "SR","SE","CH","SY","TW","TJ","TZ","TH","TL","TG","TO","TT","TN","TR","TM","TV","UG","UA","AE","GB","US","UY","UZ","VU","VA","VE","VN","YE",
  "ZM","ZW",
];
const regionNames = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const COUNTRIES = [
  ["CA", "Canada"],
  ...COUNTRY_CODES.filter((c) => c !== "CA")
    .map((code) => [code, regionNames?.of(code) || code])
    .sort((a, b) => a[1].localeCompare(b[1])),
];
export const DETAILS_KEY = "bayandbloor-details";
const blankDetails = { name: "", email: "", phone: "", country: "CA", line1: "", line2: "", city: "", state: "ON", postal_code: "" };

export function loadDetails() {
  try { return { ...blankDetails, ...JSON.parse(localStorage.getItem(DETAILS_KEY)) }; } catch { return blankDetails; }
}

const cad = (cents) => money(cents / 100);
/** PayPal.Me opens with the amount filled in, for example paypal.me/name/189.99CAD */
const paypalLink = (name, cents) => `https://www.paypal.me/${encodeURIComponent(name)}/${(cents / 100).toFixed(2)}CAD`;

function Field({ label, wide, ...props }) {
  return <label className={cx("pay-field", wide && "wide")}>{label}<input {...props} /></label>;
}

const COUNTRY_BY_CODE = new Map(COUNTRIES);

function CountryPicker({ value, onChange }) {
  const currentName = COUNTRY_BY_CODE.get(value) || "Canada";
  const [text, setText] = useState(currentName);
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const wrap = useRef(null);

  useEffect(() => { setText(currentName); }, [currentName]);

  const matches = useMemo(() => {
    const q = text.trim().toLowerCase();
    if (!q || q === currentName.toLowerCase()) return COUNTRIES;
    const starts = [];
    const contains = [];
    for (const entry of COUNTRIES) {
      const [code, name] = entry;
      const n = name.toLowerCase();
      if (n.startsWith(q) || code.toLowerCase() === q) starts.push(entry);
      else if (n.includes(q)) contains.push(entry);
    }
    return [...starts, ...contains];
  }, [text, currentName]);

  const pick = (code, name) => {
    setText(name);
    setOpen(false);
    onChange(code);
  };

  const onBlur = (e) => {
    if (wrap.current?.contains(e.relatedTarget)) return;
    setOpen(false);
    const exact = COUNTRIES.find(([code, name]) => name.toLowerCase() === text.trim().toLowerCase() || code.toLowerCase() === text.trim().toLowerCase());
    if (exact) pick(exact[0], exact[1]);
    else setText(currentName);
  };

  const onKeyDown = (e) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) { setOpen(true); return; }
    if (!open) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setHi((n) => Math.min(n + 1, Math.max(0, matches.length - 1))); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHi((n) => Math.max(0, n - 1)); }
    else if (e.key === "Enter" && matches[hi]) { e.preventDefault(); pick(matches[hi][0], matches[hi][1]); }
    else if (e.key === "Escape") { setOpen(false); setText(currentName); }
  };

  return (
    <div ref={wrap} className="pay-field wide country-combo" onBlur={onBlur}>
      <label htmlFor="countryInput">Country / Region *</label>
      <div className="country-input-wrap">
        <input id="countryInput" type="text" required role="combobox" aria-expanded={open} aria-autocomplete="list" aria-controls="countryList"
          autoComplete="country-name" placeholder="Type to search country..." value={text}
          onFocus={(e) => { setOpen(true); setHi(0); e.target.select(); }}
          onChange={(e) => { setText(e.target.value); setOpen(true); setHi(0); }}
          onKeyDown={onKeyDown} />
        <span className="country-caret" aria-hidden="true">▾</span>
      </div>
      {open && (
        <ul id="countryList" role="listbox" className="country-list">
          {matches.slice(0, 60).map(([code, name], i) => (
            <li key={code} role="option" aria-selected={code === value}>
              <button type="button" className={cx(code === value && "on", i === hi && "hi")}
                onMouseDown={(e) => e.preventDefault()} onClick={() => pick(code, name)}>
                {name}
              </button>
            </li>
          ))}
          {matches.length === 0 && <li className="country-empty">No matching country</li>}
        </ul>
      )}
    </div>
  );
}

/** Name, contact and delivery address (worldwide). */
export function DetailsForm({ details, setDetails }) {
  const set = (name) => (e) => setDetails({ ...details, [name]: e.target.value });
  const isCanada = (details.country || "CA") === "CA";
  const onCountry = (next) => {
    setDetails({ ...details, country: next, state: next === "CA" ? "ON" : (isCanada ? "" : details.state) });
  };
  return (
    <div className="pay-details">
      <Field label="Full name *" wide required maxLength="100" autoComplete="name" value={details.name} onChange={set("name")} />
      <Field label="Email address *" type="email" required maxLength="200" autoComplete="email" value={details.email} onChange={set("email")} />
      <Field label="Phone *" type="tel" required maxLength="30" autoComplete="tel" value={details.phone} onChange={set("phone")} />
      <CountryPicker value={details.country || "CA"} onChange={onCountry} />
      <Field label="Street address *" wide required maxLength="120" autoComplete="address-line1" placeholder="House number and street name"
        value={details.line1} onChange={set("line1")} />
      <Field label="Apartment, suite, unit (optional)" wide maxLength="120" autoComplete="address-line2" value={details.line2} onChange={set("line2")} />
      <Field label="Town / City *" required maxLength="80" autoComplete="address-level2" value={details.city} onChange={set("city")} />
      {isCanada ? (
        <label className="pay-field">Province *
          <select required autoComplete="address-level1" value={details.state} onChange={set("state")}>
            {PROVINCES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </select>
        </label>
      ) : (
        <Field label="State / Province / Region *" required maxLength="60" autoComplete="address-level1" placeholder="State or region"
          value={details.state} onChange={set("state")} />
      )}
      <Field label={isCanada ? "Postal code *" : "Postal / ZIP code *"} required maxLength={isCanada ? 7 : 20} autoComplete="postal-code"
        placeholder={isCanada ? "M5X 1C7" : "Postal / ZIP code"} value={details.postal_code} onChange={set("postal_code")} />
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
