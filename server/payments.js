// Stripe Checkout. Prices come from the database, and only Stripe can say that an order is paid.
const crypto = require("node:crypto");
const { CLOUD, LIVE, STRIPE_API, STRIPE_HOOK, STRIPE_KEY } = require("./config.js");
const { db } = require("./db.js");
const { HttpError, need } = require("./http.js");
const { MAX_PER_ORDER } = require("./products.js");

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

/** Checks the bag against the database. Names and prices never come from the browser. */
async function checkBag(lines, note, settings) {
  need(Array.isArray(lines) && lines.length > 0 && lines.length <= 50, "Your bag is empty.");
  const ids = [...new Set(lines.map((line) => line?.id).filter((id) => typeof id === "string"))];
  need(ids.length, "An item in your bag is no longer available. Please refresh the page.", 409);
  const rows = await db.all(`SELECT * FROM products WHERE visible = 1 AND id IN (${ids.map(() => "?").join(", ")})`, ...ids);
  const byId = new Map(rows.map((row) => [row.id, row]));

  let subtotal = 0, needsNote = false, ownShipping = 0, storeShipping = false;
  const wanted = new Map();
  const items = lines.map((line) => {
    const row = byId.get(line?.id);
    need(row, "An item in your bag is no longer available. Please refresh the page.", 409);
    need(row.price_cents > 0, `Please contact us for the price of ${row.name}.`, 409);
    need(row.in_stock, `${row.name} is sold out. Please remove it from your bag.`, 409);
    need(Number.isInteger(line.qty) && line.qty >= 1 && line.qty <= MAX_PER_ORDER, `Please choose a quantity from 1 to ${MAX_PER_ORDER}.`);
    // Stock is for the whole product, across all its sizes and colours.
    wanted.set(row.id, (wanted.get(row.id) || 0) + line.qty);
    need(row.qty !== 0, `${row.name} is sold out. Please remove it from your bag.`, 409);
    need(row.qty === null || wanted.get(row.id) <= row.qty, `Only ${row.qty} of ${row.name} left. Please change the quantity in your bag.`, 409);

    const sizes = JSON.parse(row.sizes);
    const colours = JSON.parse(row.colours);
    const colour = colours.length === 1 ? colours[0] : line.colour;
    need(!colours.length || colours.includes(colour), `Please choose a colour for ${row.name} again.`, 409);
    if (!sizes.length) needsNote = true;
    else need(sizes.includes(line.size), `Please choose a size for ${row.name} again.`, 409);

    if (row.shipping_cents === null) storeShipping = true;
    else ownShipping += row.shipping_cents * line.qty;
    subtotal += row.price_cents * line.qty;
    return {
      id: row.id, name: row.name, size: sizes.length ? line.size : "See note", qty: line.qty, price: row.price_cents,
      colour: colours.length ? colour : "", tagNo: row.tag_no,
    };
  });
  need(!needsNote || note.length >= 2, "Please tell us your preferred size and colour.");

  // Items with their own shipping cost pay it for each piece. The store's fee is added once for the other items.
  return { items, subtotal, shipping: ownShipping + (storeShipping ? settings.shipping_cents : 0) };
}

/** Saves an order and returns the address of Stripe's payment page. `site` is the shop's own address. */
async function createCheckout(body, settings, site) {
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 500) : "";
  const { items, subtotal, shipping } = await checkBag(body.items, note, settings);

  const id = `BB-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  await db.run("INSERT INTO orders (id, created_at, subtotal, note, items, live) VALUES (?, ?, ?, ?, ?, ?)",
    id, Date.now(), subtotal, note, JSON.stringify(items), LIVE ? 1 : 0);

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
    await db.run("UPDATE orders SET session_id = ? WHERE id = ?", session.id, id);
    return session.url;
  } catch (e) {
    console.error(`Order ${id}: ${e.message}`);
    await db.run("UPDATE orders SET payment = 'failed' WHERE id = ? AND payment = 'pending'", id);
    throw new HttpError(502, "Payment could not be started. You have not been charged. Please try again.");
  }
}

/** Records a payment and takes its items out of stock. Repeated calls change nothing more. */
async function recordPayment(order, s) {
  const ship = s.shipping_details || {};
  const who = s.customer_details || {};
  await db.transaction(async (t) => {
    const changed = await t.run(`UPDATE orders SET payment = 'paid', paid_at = ?, payment_intent = ?, shipping = ?, tax = ?, total = ?,
      name = ?, email = ?, phone = ?, address = ? WHERE id = ? AND payment NOT IN ('paid', 'refunded', 'part_refunded')`,
    Date.now(), typeof s.payment_intent === "string" ? s.payment_intent : null, s.total_details?.amount_shipping ?? 0,
    s.total_details?.amount_tax ?? 0, s.amount_total, ship.name || who.name || "", who.email || "", who.phone || "",
    JSON.stringify(ship.address || who.address || {}), order.id);
    if (!changed) return;

    // Always in the same order, so two payments can't block each other.
    const items = JSON.parse(order.items).sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const item of items) {
      // The subtraction also locks this product until the payment is saved.
      const left = await t.one("UPDATE products SET qty = qty - ? WHERE id = ? AND qty IS NOT NULL RETURNING qty", item.qty, item.id);
      if (left && left.qty < 0) {
        await t.run("UPDATE products SET qty = 0 WHERE id = ?", item.id);
        await t.run("UPDATE orders SET stock_short = 1 WHERE id = ?", order.id);
      }
    }
  });
}

/** Asks Stripe for the real state of a checkout and records it. Safe to call many times. */
async function syncSession(sessionId) {
  const order = typeof sessionId === "string" ? await db.one("SELECT * FROM orders WHERE session_id = ?", sessionId) : null;
  if (!order) return null;
  if (order.payment === "paid" || order.payment.endsWith("refunded")) return order;
  const s = await stripe("GET", `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`);
  if (s.id !== sessionId || s.client_reference_id !== order.id || s.currency !== "cad" || s.amount_subtotal !== order.subtotal) {
    console.error(`Order ${order.id}: Stripe details do not match, not marked as paid.`);
    return order;
  }
  if (s.payment_status === "paid") await recordPayment(order, s);
  else if (s.status === "expired") await db.run("UPDATE orders SET payment = 'expired' WHERE id = ? AND payment IN ('pending', 'failed')", order.id);
  return db.one("SELECT * FROM orders WHERE id = ?", order.id);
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
    if (event.type === "checkout.session.async_payment_failed") {
      await db.run("UPDATE orders SET payment = 'failed' WHERE session_id = ? AND payment = 'pending'", object.id);
    }
  } else if (event.type === "charge.refunded" && typeof object.payment_intent === "string") {
    const changed = await db.run("UPDATE orders SET payment = ? WHERE payment_intent = ? AND payment IN ('paid', 'part_refunded')",
      object.refunded ? "refunded" : "part_refunded", object.payment_intent);
    if (!changed) console.error("Refund received for a payment that isn't recorded as paid here.");
  }
}

module.exports = { paymentChecklist, paymentsReady, createCheckout, syncSession, handleWebhook };
