// Card Checkout (Moneris Checkout v2 or Stripe Checkout). Prices come from the database, and only the gateway can mark an order paid.
const crypto = require("node:crypto");
const {
  CLOUD, LIVE, MONERIS_API_TOKEN, MONERIS_CHECKOUT_ID, MONERIS_CONFIGURED, MONERIS_ENV, MONERIS_READY, MONERIS_STORE_ID,
  STRIPE_API, STRIPE_HOOK, STRIPE_KEY,
} = require("./config.js");
const { asArray, db } = require("./db.js");
const { notifyOrderPaid } = require("./email.js");
const { HttpError, need } = require("./http.js");
const { MAX_PER_ORDER } = require("./products.js");

const cardProvider = () => (MONERIS_CONFIGURED ? (MONERIS_CHECKOUT_ID ? "moneris_checkout" : "moneris_direct") : STRIPE_KEY ? "stripe" : null);

const xmlEscape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const xmlTag = (xml, tag) => {
  const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? m[1].trim() : "";
};

function luhnOk(digits) {
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) { n *= 2; if (n > 9) n -= 9; }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function detectCardBrandServer(pan) {
  if (/^4/.test(pan)) return "Visa";
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[01]\d|2720)/.test(pan)) return "Mastercard";
  if (/^3[47]/.test(pan)) return "Amex";
  if (/^(6011|65|64[4-9])/.test(pan)) return "Discover";
  if (/^35(2[89]|[3-8]\d)/.test(pan)) return "JCB";
  return "Card";
}

function cleanCard(card) {
  const name = typeof card?.name === "string" ? card.name.trim().slice(0, 100) : "";
  need(name.length >= 2, "Please enter the name on your card.");
  const pan = String(card?.number || "").replace(/\D/g, "");
  need(pan.length >= 13 && pan.length <= 19 && luhnOk(pan), "Please enter a valid card number.");
  const exp = String(card?.expiry || "").replace(/\D/g, "");
  need(exp.length === 4 || exp.length === 6, "Enter expiry as MM/YY.");
  const mm = exp.slice(0, 2);
  const yy = exp.length === 6 ? exp.slice(4, 6) : exp.slice(2, 4);
  const month = Number(mm);
  need(month >= 1 && month <= 12, "Enter a valid expiry month (01-12).");
  const cvv = String(card?.cvv || "").replace(/\D/g, "");
  need(cvv.length === 3 || cvv.length === 4, "Enter a valid 3 or 4 digit security code (CVV).");
  // Moneris expects expdate in YYMM format.
  return { name, pan, expdate: `${yy}${mm}`, expDisplay: `${mm}/${yy}`, last4: pan.slice(-4), brand: detectCardBrandServer(pan), cvv };
}

async function saveCardToMonerisVault(card, customer) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<request>
  <store_id>${xmlEscape(MONERIS_STORE_ID)}</store_id>
  <api_token>${xmlEscape(MONERIS_API_TOKEN)}</api_token>
  <res_add_cc>
    <email>${xmlEscape(customer.email || "")}</email>
    <phone>${xmlEscape(customer.phone || "")}</phone>
    <pan>${xmlEscape(card.pan)}</pan>
    <expdate>${xmlEscape(card.expdate)}</expdate>
    <crypt_type>7</crypt_type>
  </res_add_cc>
</request>`;
  const replyXml = await monerisDirectRequest(xml);
  const success = xmlTag(replyXml, "ResSuccess").toLowerCase() === "true";
  const dataKey = xmlTag(replyXml, "DataKey");
  if (!success || !dataKey) {
    throw new Error(xmlTag(replyXml, "Message") || "Vault not enabled");
  }
  return { token: dataKey, brand: card.brand, last4: card.last4, expiry: card.expDisplay, name: card.name };
}

async function monerisDirectRequest(xmlBody) {
  const endpoint = MONERIS_ENV === "qa"
    ? "https://esqa.moneris.com/gateway2/servlet/MpgRequest"
    : "https://www3.moneris.com/gateway2/servlet/MpgRequest";
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "text/xml; charset=utf-8" },
    body: xmlBody,
    signal: AbortSignal.timeout(25_000),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`Moneris HTTP ${r.status}`);
  return text;
}

async function monerisRequest(payload) {
  const endpoint = MONERIS_ENV === "qa"
    ? "https://gatewayt.moneris.com/chktv2/request/request.php"
    : "https://gateway.moneris.com/chktv2/request/request.php";
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      store_id: MONERIS_STORE_ID,
      api_token: MONERIS_API_TOKEN,
      checkout_id: MONERIS_CHECKOUT_ID,
      environment: MONERIS_ENV,
      ...payload,
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data?.response) throw new Error(`Moneris ${r.status}: invalid response`);
  if (data.response.success !== "true") {
    const errText = JSON.stringify(data.response.error || data.response.message || "request rejected");
    throw new Error(`Moneris error: ${errText}`);
  }
  return data.response;
}

async function stripe(method, route, params, idempotencyKey) {
  const headers = { Authorization: `Bearer ${STRIPE_KEY}`, "Stripe-Version": "2024-11-20.acacia" };
  if (params) headers["Content-Type"] = "application/x-www-form-urlencoded";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const r = await fetch(STRIPE_API + route, {
    method, headers, body: params ? new URLSearchParams(params) : undefined, signal: AbortSignal.timeout(20_000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Stripe ${r.status}: ${data.error?.code || data.error?.type || "unknown error"}`);
  return data;
}

/** What must be done before customers can pay online. `https`: whether the shop has a secure address. */
function paymentChecklist(settings, https) {
  const place = CLOUD ? "in Vercel" : "to the .env file";
  if (MONERIS_CONFIGURED) {
    return [
      { ok: Boolean(MONERIS_STORE_ID && MONERIS_API_TOKEN), text: `Moneris Store ID & API Token added ${place}` },
      { ok: https || !CLOUD || MONERIS_ENV !== "prod", text: "Secure https:// web address (required for live payments)" },
      { ok: Number.isInteger(settings.shipping_cents), text: "Delivery fee saved below" },
      { ok: settings.payments_on === true, text: "Online payments switched on below" },
    ];
  }
  return [
    { ok: /^(sk|rk)_(test|live)_/.test(STRIPE_KEY), text: `Stripe secret key added ${place}` },
    { ok: Boolean(STRIPE_HOOK) || (Boolean(STRIPE_KEY) && !LIVE), text: `Stripe webhook secret added ${place} (required for real payments)` },
    { ok: https || !LIVE, text: "Secure https:// web address (required for real payments)" },
    { ok: Number.isInteger(settings.shipping_cents), text: "Delivery fee saved below" },
    { ok: settings.tax_mode === "none" || settings.tax_mode === "stripe", text: "Tax option saved below" },
    { ok: settings.payments_on === true, text: "Online payments switched on below" },
  ];
}
const paymentsReady = (settings, https) => paymentChecklist(settings, https).every((c) => c.ok);

const CANADA_TAX = {
  ON: { rate: 0.13, label: "HST (13%)" },
  NB: { rate: 0.15, label: "HST (15%)" },
  NL: { rate: 0.15, label: "HST (15%)" },
  PE: { rate: 0.15, label: "HST (15%)" },
  NS: { rate: 0.14, label: "HST (14%)" },
  BC: { rate: 0.12, label: "GST + PST (12%)" },
  MB: { rate: 0.12, label: "GST + RST (12%)" },
  SK: { rate: 0.11, label: "GST + PST (11%)" },
  QC: { rate: 0.14975, label: "GST + QST (14.975%)" },
  AB: { rate: 0.05, label: "GST (5%)" },
  NT: { rate: 0.05, label: "GST (5%)" },
  NU: { rate: 0.05, label: "GST (5%)" },
  YT: { rate: 0.05, label: "GST (5%)" },
};

const DEFAULT_SHIPPING = { CA: 1000, US: 1000, INTL: 1000 };

function shippingCentsFor(settings, country = "CA") {
  if (country === "CA") return Number.isInteger(settings.shipping_cents) ? settings.shipping_cents : DEFAULT_SHIPPING.CA;
  if (country === "US") return Number.isInteger(settings.shipping_us_cents) ? settings.shipping_us_cents : DEFAULT_SHIPPING.US;
  return Number.isInteger(settings.shipping_intl_cents) ? settings.shipping_intl_cents : DEFAULT_SHIPPING.INTL;
}

function taxCentsFor(settings, country, state, taxableCents) {
  if (settings.tax_mode !== "canada" || country !== "CA") return 0;
  const info = CANADA_TAX[state];
  return info ? Math.round(taxableCents * info.rate) : 0;
}

/** Checks the bag against the database. Names and prices never come from the browser. */
async function checkBag(lines, note, settings, country = "CA") {
  need(Array.isArray(lines) && lines.length > 0 && lines.length <= 50, "Your bag is empty.");
  const ids = [...new Set(lines.map((line) => line?.id).filter((id) => typeof id === "string" && id.length > 0))];
  need(ids.length, "An item in your bag is no longer available. Please refresh the page.", 409);

  const snaps = await db.getAll(...ids.map((id) => db.collection("products").doc(id)));
  const byId = new Map();
  for (const snap of snaps) {
    if (snap.exists && Boolean(snap.data().visible)) byId.set(snap.id, { id: snap.id, ...snap.data() });
  }

  let subtotal = 0, needsNote = false, ownShipping = 0, storeShipping = false;
  const wanted = new Map();
  const items = lines.map((line) => {
    const row = byId.get(line?.id);
    need(row, "An item in your bag is no longer available. Please refresh the page.", 409);
    need(row.price_cents > 0, `Please contact us for the price of ${row.name}.`, 409);
    need(Boolean(row.in_stock), `${row.name} is sold out. Please remove it from your bag.`, 409);
    need(Number.isInteger(line.qty) && line.qty >= 1 && line.qty <= MAX_PER_ORDER, `Please choose a quantity from 1 to ${MAX_PER_ORDER}.`);
    // Stock is for the whole product, across all its sizes and colours.
    wanted.set(row.id, (wanted.get(row.id) || 0) + line.qty);
    const stockQty = row.qty ?? null;
    need(stockQty !== 0, `${row.name} is sold out. Please remove it from your bag.`, 409);
    need(stockQty === null || wanted.get(row.id) <= stockQty, `Only ${stockQty} of ${row.name} left. Please change the quantity in your bag.`, 409);

    const parsedSizes = asArray(row.sizes);
    const sizes = parsedSizes.length ? parsedSizes : ["S", "M", "L", "XL", "XXL"];
    const colours = asArray(row.colours);
    const colour = colours.length === 1 ? colours[0] : line.colour;
    need(!colours.length || colours.includes(colour), `Please choose a colour for ${row.name} again.`, 409);
    if (!parsedSizes.length && !sizes.includes(line.size)) needsNote = true;
    else need(sizes.includes(line.size), `Please choose a size for ${row.name} again.`, 409);

    if (row.shipping_cents == null) storeShipping = true;
    else ownShipping += row.shipping_cents * line.qty;
    subtotal += row.price_cents * line.qty;
    return {
      id: row.id, name: row.name, size: sizes.includes(line.size) ? line.size : "See note", qty: line.qty, price: row.price_cents,
      colour: colours.length ? colour : "", tagNo: row.tag_no || "",
    };
  });
  need(!needsNote || note.length >= 2, "Please tell us your preferred size and colour.");

  // Items with their own shipping cost pay it for each piece. The store's country fee is added once for the other items.
  return { items, subtotal, shipping: ownShipping + (storeShipping ? shippingCentsFor(settings, country) : 0) };
}

/** Saves an order and returns the address of Stripe's payment page. `site` is the shop's own address. */
async function createCheckout(body, settings, site) {
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  const { items, subtotal, shipping } = await checkBag(body.items, note, settings);

  const id = `BB-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  const orderRef = db.collection("orders").doc(id);
  await orderRef.set({
    created_at: Date.now(), paid_at: null, payment: "pending", status: "new",
    session_id: null, payment_intent: null, live: LIVE, subtotal, shipping: null, tax: null, total: null,
    name: null, email: null, phone: null, address: null, note, items, stock_short: false, method: "card",
  });

  const tax = settings.tax_mode === "stripe";
  const params = {
    "adaptive_pricing[enabled]": "false", // always show and charge CAD, whatever the Stripe Dashboard setting
    mode: "payment", client_reference_id: id, "metadata[order_id]": id, "payment_intent_data[metadata][order_id]": id,
    success_url: `${site}/?order=success&session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${site}/?order=cancelled`,
    "shipping_address_collection[allowed_countries][0]": "CA", "phone_number_collection[enabled]": "true",
    "shipping_options[0][shipping_rate_data][type]": "fixed_amount",
    "shipping_options[0][shipping_rate_data][display_name]": "Delivery",
    "shipping_options[0][shipping_rate_data][fixed_amount][amount]": shipping,
    "shipping_options[0][shipping_rate_data][fixed_amount][currency]": "cad",
  };
  if (tax) {
    params["automatic_tax[enabled]"] = "true";
    params["shipping_options[0][shipping_rate_data][tax_behavior]"] = "exclusive";
  }
  items.forEach((it, i) => {
    const k = `line_items[${i}]`;
    params[`${k}[quantity]`] = it.qty;
    params[`${k}[price_data][currency]`] = "cad";
    params[`${k}[price_data][unit_amount]`] = it.price;
    params[`${k}[price_data][product_data][name]`] = `${it.name} (Size: ${it.size}${it.colour ? `, ${it.colour}` : ""})`;
    if (tax) params[`${k}[price_data][tax_behavior]`] = "exclusive";
  });

  try {
    const session = await stripe("POST", "/v1/checkout/sessions", params, id);
    need(typeof session.url === "string" && session.id, "Payment could not be started.", 502);
    await orderRef.update({ session_id: session.id });
    return session.url;
  } catch (e) {
    console.error(`Order ${id}: ${e.message}`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (snap.exists && snap.data().payment === "pending") tx.update(orderRef, { payment: "failed" });
    });
    throw new HttpError(502, "Payment could not be started. You have not been charged. Please try again.");
  }
}

/** Reads all products for an order inside a Firestore transaction and returns the stock updates to apply. */
async function planStockDeduction(tx, orderItems) {
  const needed = new Map();
  for (const item of asArray(orderItems)) {
    needed.set(item.id, (needed.get(item.id) || 0) + item.qty);
  }
  const sortedIds = [...needed.keys()].sort();
  const refs = sortedIds.map((id) => db.collection("products").doc(id));
  const snaps = refs.length ? await Promise.all(refs.map((ref) => tx.get(ref))) : [];

  const updates = [];
  let stockShort = false;
  for (const snap of snaps) {
    if (!snap.exists) continue;
    const current = snap.data().qty;
    if (current === null || current === undefined) continue;
    const left = current - needed.get(snap.id);
    if (left < 0) {
      stockShort = true;
      updates.push({ ref: snap.ref, qty: 0 });
    } else {
      updates.push({ ref: snap.ref, qty: left });
    }
  }
  return { updates, stockShort };
}

/** Records a payment and takes its items out of stock. Repeated calls change nothing more. */
async function recordPayment(order, s) {
  const ship = s.shipping_details || {};
  const who = s.customer_details || {};
  const orderRef = db.collection("orders").doc(order.id);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) return;
    const current = snap.data();
    if (["paid", "refunded", "part_refunded"].includes(current.payment)) return;

    const { updates, stockShort } = await planStockDeduction(tx, current.items);
    tx.update(orderRef, {
      payment: "paid",
      paid_at: Date.now(),
      payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : null,
      shipping: s.total_details?.amount_shipping ?? 0,
      tax: s.total_details?.amount_tax ?? 0,
      total: s.amount_total,
      name: ship.name || who.name || "",
      email: who.email || "",
      phone: who.phone || "",
      address: ship.address || who.address || {},
      stock_short: Boolean(current.stock_short) || stockShort,
    });
    for (const u of updates) tx.update(u.ref, { qty: u.qty });
  });
  await notifyOrderPaid(order.id).catch((e) => console.error("Order email error:", e.message));
}

/* ---------- Other ways to pay: the shop saves the order, and the admin marks it as paid by hand ---------- */
const MANUAL = ["etransfer", "paypal", "later"];
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const PAYPAL_RE = /^[A-Za-z0-9]{1,20}$/;
const PROVINCES = ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"];

/** Which ways to pay are switched on. Until the admin saves a choice, "Pay later" is on so customers can always order. */
const methodSwitches = (settings) => settings.methods_on || { etransfer: false, paypal: false, later: false };

function methodsFor(settings, https) {
  return {
    card: paymentsReady(settings, https),
    etransfer: null,
    paypal: null,
    later: false,
  };
}

/** Checks the payment method settings from the admin panel. Returns what to save. */
function cleanMethods(b) {
  const text = (v) => (typeof v === "string" ? v.trim() : "");
  const etransfer = text(b.etransferEmail).toLowerCase();
  const paypal = text(b.paypalMe).replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, "").replace(/\/+$/, "");
  const on = { etransfer: b.etransfer === true, paypal: b.paypal === true, later: b.later === true };
  need(!etransfer || EMAIL_RE.test(etransfer), "Enter a valid e-Transfer email address.");
  need(!on.etransfer || etransfer, "Enter the email address that receives e-Transfers.");
  need(!paypal || PAYPAL_RE.test(paypal), "Enter only the PayPal.Me name: letters and numbers, up to 20.");
  need(!on.paypal || paypal, "Enter your PayPal.Me name.");
  return { etransfer_email: etransfer, paypal_me: paypal, methods_on: on };
}

/** Checks the name, contact details and worldwide delivery address a customer typed. */
function cleanCustomer(b) {
  const text = (v, max) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");
  const a = b && typeof b.address === "object" && b.address ? b.address : {};
  const country = text(a.country || "CA", 2).toUpperCase();
  need(/^[A-Z]{2}$/.test(country), "Please choose your country.");
  const isCanada = country === "CA";
  const rawPostal = text(a.postal_code, 20);
  const caPostal = rawPostal.toUpperCase().replace(/\s+/g, "");
  const state = isCanada ? text(a.state, 2).toUpperCase() : text(a.state, 60);
  const c = {
    name: text(b?.name, 100), email: text(b?.email, 200).toLowerCase(), phone: text(b?.phone, 30),
    address: {
      line1: text(a.line1, 120), line2: text(a.line2, 120), city: text(a.city, 80),
      state, postal_code: isCanada ? `${caPostal.slice(0, 3)} ${caPostal.slice(3)}` : rawPostal, country,
    },
  };
  need(c.name.length >= 2, "Please enter your name.");
  need(EMAIL_RE.test(c.email), "Please enter a valid email address.");
  need(/^[+(\d][\d\s().-]{6,28}$/.test(c.phone), "Please enter a valid phone number.");
  need(c.address.line1.length >= 3 && c.address.city.length >= 2, "Please enter your delivery address.");
  if (isCanada) {
    need(PROVINCES.includes(c.address.state), "Please choose your province.");
    need(/^[A-Z]\d[A-Z]\d[A-Z]\d$/.test(caPostal), "Please enter a valid postal code, such as M5X 1C7.");
  } else {
    need(c.address.state.length >= 1, "Please enter your state, province or region.");
    need(/^[A-Za-z0-9][A-Za-z0-9\s-]{1,19}$/.test(rawPostal), "Please enter a valid postal or ZIP code.");
  }
  return c;
}

/** Saves an order that is paid outside the shop. Returns what the customer needs to pay it. */
async function createManualOrder(body, settings, https) {
  const method = body.method;
  need(MANUAL.includes(method), "Please choose how you'd like to pay.");
  const methods = methodsFor(settings, https);
  need(methods[method], "This payment method isn't available right now. Please choose another.", 409);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  const customer = cleanCustomer(body.customer);
  const { items, subtotal, shipping } = await checkBag(body.items, note, settings, customer.address.country);
  const delivery = shipping;
  const tax = taxCentsFor(settings, customer.address.country, customer.address.state, subtotal + delivery);
  const total = subtotal + delivery + tax;

  const id = `BB-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  await db.collection("orders").doc(id).set({
    created_at: Date.now(), paid_at: null, payment: "pending", status: "new",
    session_id: null, payment_intent: null, live: true, subtotal, shipping: delivery,
    tax, total, note, items, stock_short: false, method,
    name: customer.name, email: customer.email, phone: customer.phone, address: customer.address,
  });
  return {
    id, method, subtotal, shipping: delivery, tax, total,
    etransfer: method === "etransfer" ? methods.etransfer : null, paypal: method === "paypal" ? methods.paypal : null,
  };
}

/** The admin received the money for an order paid outside the shop. */
async function markPaidByHand(id) {
  const orderRef = db.collection("orders").doc(id);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    need(snap.exists, "Order not found.", 404);
    const order = snap.data();
    need(order.method !== "card", "Card orders are marked as paid by Stripe.", 409);
    need(order.payment === "pending", "This order isn't waiting for payment.", 409);

    const { updates, stockShort } = await planStockDeduction(tx, order.items);
    tx.update(orderRef, { payment: "paid", paid_at: Date.now(), stock_short: Boolean(order.stock_short) || stockShort });
    for (const u of updates) tx.update(u.ref, { qty: u.qty });
  });
  await notifyOrderPaid(id).catch((e) => console.error("Order email error:", e.message));
}

/** The customer won't pay an order paid outside the shop. Nothing was taken out of stock for it. */
async function cancelUnpaid(id) {
  const orderRef = db.collection("orders").doc(id);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    need(snap.exists, "Order not found.", 404);
    const order = snap.data();
    need(order.method !== "card" && order.payment === "pending", "Only unpaid e-Transfer, PayPal or pay-later orders can be closed here.", 409);
    tx.update(orderRef, { payment: "expired" });
  });
}

/** Asks Stripe for the real state of a checkout and records it. Safe to call many times. */
async function syncSession(sessionId) {
  if (typeof sessionId !== "string" || !sessionId) return null;
  const querySnap = await db.collection("orders").where("session_id", "==", sessionId).limit(1).get();
  if (querySnap.empty) return null;
  const doc = querySnap.docs[0];
  const order = { id: doc.id, ...doc.data() };
  if (order.payment === "paid" || order.payment.endsWith("refunded")) return order;

  const s = await stripe("GET", `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`);
  if (s.id !== sessionId || s.client_reference_id !== order.id || s.currency !== "cad" || s.amount_subtotal !== order.subtotal) {
    console.error(`Order ${order.id}: Stripe details do not match, not marked as paid.`);
    return order;
  }
  if (s.payment_status === "paid") {
    await recordPayment(order, s);
  } else if (s.status === "expired") {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(doc.ref);
      if (snap.exists && ["pending", "failed"].includes(snap.data().payment)) {
        tx.update(doc.ref, { payment: "expired" });
      }
    });
  }
  const latest = await doc.ref.get();
  return latest.exists ? { id: latest.id, ...latest.data() } : null;
}

/** Makes sure a message really came from Stripe. `raw` must be the exact bytes that were sent. */
function verifyWebhook(raw, header) {
  const parts = String(header || "").split(",").map((p) => p.split("="));
  const time = parts.find(([k]) => k === "t")?.[1];
  need(STRIPE_HOOK && time && Math.abs(Date.now() / 1000 - Number(time)) < 300, "Invalid signature.");
  const expected = crypto.createHmac("sha256", STRIPE_HOOK).update(`${time}.`).update(raw).digest();
  const match = parts.some(([k, v]) => {
    const given = k === "v1" ? Buffer.from(v || "", "hex") : Buffer.alloc(0);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  });
  need(match, "Invalid signature.");
}

async function handleWebhook(raw, signature) {
  verifyWebhook(raw, signature);
  let event;
  try { event = JSON.parse(raw.toString("utf8")); } catch { throw new HttpError(400, "Invalid event."); }
  const object = event?.data?.object || {};
  if (String(event.type).startsWith("checkout.session.")) {
    await syncSession(object.id);
    if (event.type === "checkout.session.async_payment_failed" && typeof object.id === "string") {
      const snap = await db.collection("orders").where("session_id", "==", object.id).limit(1).get();
      if (!snap.empty && snap.docs[0].data().payment === "pending") {
        await snap.docs[0].ref.update({ payment: "failed" });
      }
    }
  } else if (event.type === "charge.refunded" && typeof object.payment_intent === "string") {
    const snap = await db.collection("orders").where("payment_intent", "==", object.payment_intent).get();
    let changed = 0;
    const nextPayment = object.refunded ? "refunded" : "part_refunded";
    for (const doc of snap.docs) {
      if (["paid", "part_refunded"].includes(doc.data().payment)) {
        await doc.ref.update({ payment: nextPayment });
        changed++;
      }
    }
    if (!changed) console.error("Refund received for a payment that isn't recorded as paid here.");
  }
}

/** Saves an order and starts a Moneris Checkout v2 preload ticket. */
async function createMonerisCheckout(body, settings) {
  need(MONERIS_READY, "Moneris Checkout is not fully configured yet.", 503);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  const customer = cleanCustomer(body.customer);
  const { items, subtotal, shipping } = await checkBag(body.items, note, settings, customer.address.country);
  const tax = taxCentsFor(settings, customer.address.country, customer.address.state, subtotal + shipping);
  const total = subtotal + shipping + tax;

  const id = `BB-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  const orderRef = db.collection("orders").doc(id);
  await orderRef.set({
    created_at: Date.now(), paid_at: null, payment: "pending", status: "new",
    session_id: null, payment_intent: null, live: MONERIS_ENV === "prod",
    subtotal, shipping, tax, total,
    name: customer.name, email: customer.email, phone: customer.phone, address: customer.address,
    note, items, stock_short: false, method: "card",
  });

  try {
    const res = await monerisRequest({
      action: "preload",
      txn_total: (total / 100).toFixed(2),
      order_no: id,
      cust_id: customer.email.slice(0, 50),
    });
    const ticket = res.ticket;
    need(typeof ticket === "string" && ticket.length >= 10, "Payment could not be started.", 502);
    await orderRef.update({ session_id: ticket });
    return { provider: "moneris", ticket, mode: MONERIS_ENV, orderId: id, subtotal, shipping, tax, total };
  } catch (e) {
    console.error(`Moneris order ${id}: ${e.message}`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(orderRef);
      if (snap.exists && snap.data().payment === "pending") tx.update(orderRef, { payment: "failed" });
    });
    throw new HttpError(502, "Payment could not be started. You have not been charged. Please try again.");
  }
}

/** Verifies a Moneris Checkout ticket server-to-server and marks the order paid if approved. */
async function verifyMonerisReceipt(ticket) {
  need(MONERIS_READY, "Moneris Checkout is not configured.", 503);
  need(typeof ticket === "string" && /^[\w-]{10,120}$/.test(ticket), "Invalid payment ticket.", 400);
  const querySnap = await db.collection("orders").where("session_id", "==", ticket).limit(1).get();
  need(!querySnap.empty, "Order not found.", 404);
  const doc = querySnap.docs[0];
  const existing = { id: doc.id, ...doc.data() };
  if (existing.payment === "paid" || existing.payment.endsWith("refunded")) {
    return { id: existing.id, payment: existing.payment, approved: true, subtotal: existing.subtotal, shipping: existing.shipping, total: existing.total };
  }

  const res = await monerisRequest({ action: "receipt", ticket });
  const receipt = res.receipt || {};
  const cc = receipt.cc || {};
  const result = String(receipt.result || res.result || "").toLowerCase();
  const code = Number(cc.response_code ?? res.response_code);
  const paidCents = cc.amount ? Math.round(Number(cc.amount) * 100) : existing.total;
  const approved = (result === "a" || result === "true")
    && Number.isFinite(code) && code >= 0 && code < 50
    && paidCents === existing.total;

  if (approved) {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(doc.ref);
      if (!snap.exists) return;
      const current = snap.data();
      if (["paid", "refunded", "part_refunded"].includes(current.payment)) return;
      const { updates, stockShort } = await planStockDeduction(tx, current.items);
      tx.update(doc.ref, {
        payment: "paid",
        paid_at: Date.now(),
        payment_intent: String(cc.reference_no || cc.auth_code || ticket),
        stock_short: Boolean(current.stock_short) || stockShort,
      });
      for (const u of updates) tx.update(u.ref, { qty: u.qty });
    });
    await notifyOrderPaid(existing.id).catch((e) => console.error("Order email error:", e.message));
  } else {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(doc.ref);
      if (snap.exists && snap.data().payment === "pending") tx.update(doc.ref, { payment: "failed" });
    });
  }

  return {
    id: existing.id,
    payment: approved ? "paid" : "failed",
    approved,
    subtotal: existing.subtotal,
    shipping: existing.shipping,
    total: existing.total,
  };
}

/** Processes a direct card purchase via Moneris Gateway XML API (or Moneris Vault saved card token). */
async function createMonerisDirectPurchase(body, settings, userUid = null) {
  need(MONERIS_READY, "Moneris payment gateway is not configured yet.", 503);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  const customer = cleanCustomer(body.customer);
  const useSaved = Boolean(body.useSavedCard && userUid);
  let vaultToken = "";
  let card = null;
  if (useSaved) {
    const userSnap = await db.collection("users").doc(userUid).get();
    vaultToken = userSnap.exists ? String(userSnap.data()?.savedCard?.token || "") : "";
    need(vaultToken, "No saved card found on your profile. Please enter your card details.");
  } else {
    card = cleanCard(body.card);
  }
  const { items, subtotal, shipping } = await checkBag(body.items, note, settings, customer.address.country);
  const tax = taxCentsFor(settings, customer.address.country, customer.address.state, subtotal + shipping);
  const total = subtotal + shipping + tax;

  const id = `BB-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  const orderRef = db.collection("orders").doc(id);
  await orderRef.set({
    created_at: Date.now(), paid_at: null, payment: "pending", status: "new",
    session_id: null, payment_intent: null, live: MONERIS_ENV === "prod",
    subtotal, shipping, tax, total,
    name: customer.name, email: customer.email, phone: customer.phone, address: customer.address,
    note, items, stock_short: false, method: "card",
  });

  const xml = useSaved
    ? `<?xml version="1.0" encoding="UTF-8"?>
<request>
  <store_id>${xmlEscape(MONERIS_STORE_ID)}</store_id>
  <api_token>${xmlEscape(MONERIS_API_TOKEN)}</api_token>
  <res_purchase_cc>
    <data_key>${xmlEscape(vaultToken)}</data_key>
    <order_id>${xmlEscape(id)}</order_id>
    <cust_id>${xmlEscape(customer.email.slice(0, 50))}</cust_id>
    <amount>${(total / 100).toFixed(2)}</amount>
    <crypt_type>7</crypt_type>
  </res_purchase_cc>
</request>`
    : `<?xml version="1.0" encoding="UTF-8"?>
<request>
  <store_id>${xmlEscape(MONERIS_STORE_ID)}</store_id>
  <api_token>${xmlEscape(MONERIS_API_TOKEN)}</api_token>
  <purchase>
    <order_id>${xmlEscape(id)}</order_id>
    <cust_id>${xmlEscape(customer.email.slice(0, 50))}</cust_id>
    <amount>${(total / 100).toFixed(2)}</amount>
    <pan>${card.pan}</pan>
    <expdate>${card.expdate}</expdate>
    <crypt_type>7</crypt_type>
    <cvd_info>
      <cvd_indicator>1</cvd_indicator>
      <cvd_value>${card.cvv}</cvd_value>
    </cvd_info>
  </purchase>
</request>`;

  let replyXml;
  try {
    replyXml = await monerisDirectRequest(xml);
  } catch (e) {
    console.error(`Moneris direct order ${id}: ${e.message}`);
    await orderRef.update({ payment: "failed" }).catch(() => {});
    throw new HttpError(502, "Payment could not be processed. Please try again.");
  }

  const complete = xmlTag(replyXml, "Complete").toLowerCase() === "true";
  const codeText = xmlTag(replyXml, "ResponseCode");
  const code = codeText === "" || codeText === "null" ? NaN : Number(codeText);
  const approved = complete && Number.isFinite(code) && code >= 0 && code < 50;
  const refNum = xmlTag(replyXml, "ReferenceNum") || xmlTag(replyXml, "TransID") || xmlTag(replyXml, "AuthCode") || id;

  if (!approved) {
    const msg = xmlTag(replyXml, "Message");
    console.error(`Moneris declined ${id}: code=${codeText} msg=${msg}`);
    await orderRef.update({ payment: "failed" }).catch(() => {});
    throw new HttpError(402, "Card payment was declined. Please check your card details or try another card.");
  }

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(orderRef);
    if (!snap.exists) return;
    const current = snap.data();
    if (["paid", "refunded", "part_refunded"].includes(current.payment)) return;
    const { updates, stockShort } = await planStockDeduction(tx, current.items);
    tx.update(orderRef, {
      payment: "paid",
      paid_at: Date.now(),
      payment_intent: refNum,
      stock_short: Boolean(current.stock_short) || stockShort,
    });
    for (const u of updates) tx.update(u.ref, { qty: u.qty });
  });

  // Save shipping details and (if requested) Moneris Vault token to the signed-in user's profile.
  let savedCard = null;
  let cardSaveNote = "";
  if (userUid) {
    const profilePatch = {
      shipping: {
        phone: customer.phone || "",
        country: customer.address.country || "CA",
        line1: customer.address.line1 || "",
        line2: customer.address.line2 || "",
        city: customer.address.city || "",
        state: customer.address.state || "",
        postal_code: customer.address.postal_code || "",
      },
      updated_at: Date.now(),
    };
    if (!useSaved && body.saveCard && card) {
      try {
        const vaulted = await saveCardToMonerisVault(card, customer);
        profilePatch.savedCard = vaulted;
        savedCard = { brand: vaulted.brand, last4: vaulted.last4, expiry: vaulted.expiry, name: vaulted.name };
      } catch (e) {
        console.error(`Moneris Vault save failed (${id}): ${e.message}`);
        cardSaveNote = "Order paid! To save cards on file, enable Moneris Vault on your Moneris merchant account.";
      }
    }
    await db.collection("users").doc(userUid).set(profilePatch, { merge: true }).catch(() => {});
  }

  await notifyOrderPaid(id).catch((e) => console.error("Order email error:", e.message));

  return {
    provider: "moneris_direct", id, payment: "paid", approved: true, subtotal, shipping, tax, total,
    savedCard, cardSaveNote,
  };
}

module.exports = {
  DEFAULT_SHIPPING, shippingCentsFor, cardProvider, paymentChecklist, paymentsReady, createCheckout, createMonerisCheckout,
  createMonerisDirectPurchase, verifyMonerisReceipt, syncSession, handleWebhook,
  methodsFor, methodSwitches, cleanMethods, createManualOrder, markPaidByHand, cancelUnpaid,
};
