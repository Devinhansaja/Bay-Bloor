// Order confirmation (customer) and new-order alert (store owner) emails via Resend API.
const { EMAIL_FROM, ORDER_NOTIFY_EMAILS, RESEND_API_KEY } = require("./config.js");
const { asArray, db } = require("./db.js");

const RESEND_URL = "https://api.resend.com/emails";
const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const cad = (cents) => `CAD $${(Number(cents || 0) / 100).toFixed(2)}`;
const regionNames = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const countryName = (code) => {
  const c = String(code || "").trim().toUpperCase();
  if (!c) return "";
  try { return regionNames?.of(c) || c; } catch { return c; }
};

function formatOrderDate(ts) {
  try {
    return new Date(ts || Date.now()).toLocaleString("en-CA", {
      timeZone: "America/Toronto",
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit",
    }) + " (Toronto)";
  } catch {
    return new Date(ts || Date.now()).toISOString();
  }
}

function paymentStatusBlock(order) {
  const isPaid = order.payment === "paid";
  const badgeBg = isPaid ? "#173d25" : "#4a1c1c";
  const badgeColor = isPaid ? "#6ee7a0" : "#ff9aa3";
  const badgeLabel = isPaid ? "PAID ✓" : String(order.payment || "UNPAID").toUpperCase();
  const methodLabel = order.method === "card" ? "Credit / Debit Card (Moneris)" : String(order.method || "Online Payment");
  return `
    <div style="background:#14110d;border:1px solid #2c261c;border-radius:12px;padding:14px 16px;margin-bottom:16px;">
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
        <tr>
          <td style="padding:4px 0;color:#b8ad99;font-size:13px;">Payment Status</td>
          <td style="padding:4px 0;text-align:right;">
            <span style="display:inline-block;padding:3px 10px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:12px;font-weight:700;letter-spacing:0.5px;">${esc(badgeLabel)}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:4px 0;color:#b8ad99;font-size:13px;">Order Number</td>
          <td style="padding:4px 0;color:#f5efe4;font-size:13px;font-weight:600;text-align:right;">#${esc(order.id)}</td>
        </tr>
        <tr>
          <td style="padding:4px 0;color:#b8ad99;font-size:13px;">Payment Method</td>
          <td style="padding:4px 0;color:#f5efe4;font-size:13px;text-align:right;">${esc(methodLabel)}</td>
        </tr>
        ${order.payment_intent ? `<tr><td style="padding:4px 0;color:#b8ad99;font-size:13px;">Transaction Ref</td><td style="padding:4px 0;color:#f5efe4;font-size:13px;text-align:right;">${esc(order.payment_intent)}</td></tr>` : ""}
        <tr>
          <td style="padding:4px 0;color:#b8ad99;font-size:13px;">Order Date</td>
          <td style="padding:4px 0;color:#f5efe4;font-size:13px;text-align:right;">${esc(formatOrderDate(order.paid_at || order.created_at))}</td>
        </tr>
      </table>
    </div>`;
}

function formatAddress(addr) {
  if (!addr || typeof addr !== "object") return "—";
  const parts = [
    addr.line1,
    addr.line2,
    [addr.city, addr.state, addr.postal_code].filter(Boolean).join(", "),
    countryName(addr.country),
  ].filter(Boolean);
  return parts.length ? parts.map(esc).join("<br/>") : "—";
}

function itemsTable(items) {
  const rows = asArray(items).map((it) => {
    const meta = [it.size && `Size: ${it.size}`, it.colour && `Colour: ${it.colour}`].filter(Boolean).join(" · ");
    const lineTotal = Number(it.unit_price || 0) * Number(it.qty || 1);
    return `
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #2c261c;color:#f5efe4;font-size:14px;">
          <strong>${esc(it.name || "Item")}</strong> × ${Number(it.qty || 1)}
          ${meta ? `<div style="color:#b8ad99;font-size:12px;margin-top:2px;">${esc(meta)}</div>` : ""}
        </td>
        <td style="padding:10px 0;border-bottom:1px solid #2c261c;color:#f5efe4;font-size:14px;text-align:right;white-space:nowrap;">
          ${cad(lineTotal)}
        </td>
      </tr>`;
  }).join("");

  return `<table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:14px 0;">${rows}</table>`;
}

function totalsBlock(order) {
  const shipping = Number(order.shipping || 0);
  const tax = Number(order.tax || 0);
  const subtotal = Number(order.subtotal || 0);
  const total = Number(order.total ?? (subtotal + shipping + tax));
  return `
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:8px;">
      <tr><td style="padding:4px 0;color:#b8ad99;font-size:13px;">Subtotal</td><td style="padding:4px 0;color:#f5efe4;font-size:13px;text-align:right;">${cad(subtotal)}</td></tr>
      <tr><td style="padding:4px 0;color:#b8ad99;font-size:13px;">Shipping</td><td style="padding:4px 0;color:#f5efe4;font-size:13px;text-align:right;">${shipping === 0 ? "Standard Shipping — Confirmed after order" : cad(shipping)}</td></tr>
      ${tax > 0 ? `<tr><td style="padding:4px 0;color:#b8ad99;font-size:13px;">Tax</td><td style="padding:4px 0;color:#f5efe4;font-size:13px;text-align:right;">${cad(tax)}</td></tr>` : ""}
      <tr>
        <td style="padding:12px 0 4px;border-top:1px solid #3d3322;color:#e5c158;font-size:16px;font-weight:700;">Total Paid</td>
        <td style="padding:12px 0 4px;border-top:1px solid #3d3322;color:#e5c158;font-size:16px;font-weight:700;text-align:right;">${cad(total)}</td>
      </tr>
    </table>`;
}

function wrapEmail(title, subtitle, bodyHtml) {
  return `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#110f0c;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f5efe4;">
  <div style="max-width:580px;margin:0 auto;background:#1a1712;border:1px solid #3a3120;border-radius:16px;overflow:hidden;">
    <div style="padding:26px 28px 18px;background:linear-gradient(180deg,#2a2214,#1a1712);border-bottom:1px solid #2f281b;text-align:center;">
      <div style="color:#e5c158;font-size:12px;letter-spacing:2px;text-transform:uppercase;font-weight:600;">Bay &amp; Bloor Designers</div>
      <h1 style="margin:8px 0 4px;font-size:24px;color:#ffffff;font-weight:600;">${title}</h1>
      <p style="margin:0;color:#b8ad99;font-size:14px;">${subtitle}</p>
    </div>
    <div style="padding:24px 28px;">
      ${bodyHtml}
    </div>
    <div style="padding:16px 28px;border-top:1px solid #2f281b;text-align:center;color:#8e8473;font-size:12px;">
      Bay &amp; Bloor Designers Inc. · Toronto, Canada · info@bayandbloordesigners.com
    </div>
  </div>
</body>
</html>`;
}

function customerHtml(order) {
  return wrapEmail(
    "Thank you for your order!",
    `Order #${esc(order.id)} has been confirmed and paid.`,
    `
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#e6dfd2;">
        Hi ${esc(order.name || "there")}, we've received your payment and are preparing your order.
      </p>
      ${paymentStatusBlock(order)}
      <div style="background:#14110d;border:1px solid #2c261c;border-radius:12px;padding:16px;">
        <div style="color:#e5c158;font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:600;">Order Summary</div>
        ${itemsTable(order.items)}
        ${totalsBlock(order)}
      </div>
      <div style="margin-top:18px;background:#14110d;border:1px solid #2c261c;border-radius:12px;padding:16px;">
        <div style="color:#e5c158;font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:600;margin-bottom:8px;">Delivery Address</div>
        <div style="color:#e6dfd2;font-size:14px;line-height:1.55;">
          <strong>${esc(order.name || "")}</strong><br/>
          ${formatAddress(order.address)}
          ${order.phone ? `<br/>Phone: ${esc(order.phone)}` : ""}
        </div>
      </div>
      <p style="margin:18px 0 0;font-size:13px;color:#b8ad99;line-height:1.5;">
        Questions about your order? Reply to <a href="mailto:info@bayandbloordesigners.com" style="color:#e5c158;">info@bayandbloordesigners.com</a> with your order number <strong>#${esc(order.id)}</strong>.
      </p>
    `,
  );
}

function ownerHtml(order) {
  const noteText = order.note || order.notes || "";
  const notes = noteText ? `<div style="margin-top:10px;padding-top:10px;border-top:1px solid #2c261c;color:#f5efe4;font-size:13px;"><strong>Customer Notes:</strong> ${esc(noteText)}</div>` : "";
  return wrapEmail(
    `New Paid Order — ${cad(order.total ?? order.subtotal)}`,
    `Order #${esc(order.id)} received from ${esc(order.name || order.email || "Customer")}`,
    `
      ${paymentStatusBlock(order)}
      <div style="background:#14110d;border:1px solid #2c261c;border-radius:12px;padding:16px;margin-bottom:16px;">
        <div style="color:#e5c158;font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:600;margin-bottom:8px;">Customer &amp; Shipping Details</div>
        <div style="color:#e6dfd2;font-size:14px;line-height:1.6;">
          <strong>${esc(order.name || "—")}</strong><br/>
          Email: <a href="mailto:${esc(order.email || "")}" style="color:#e5c158;">${esc(order.email || "—")}</a><br/>
          Phone: ${esc(order.phone || "—")}<br/>
          ${formatAddress(order.address)}
        </div>
        ${notes}
      </div>
      <div style="background:#14110d;border:1px solid #2c261c;border-radius:12px;padding:16px;">
        <div style="color:#e5c158;font-size:12px;letter-spacing:1px;text-transform:uppercase;font-weight:600;">Items Ordered</div>
        ${itemsTable(order.items)}
        ${totalsBlock(order)}
      </div>
    `,
  );
}

async function sendResendEmail({ to, subject, html, replyTo }) {
  const payload = { from: EMAIL_FROM, to: Array.isArray(to) ? to : [to], subject, html };
  if (replyTo) payload.reply_to = replyTo;
  const r = await fetch(RESEND_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15_000),
  });
  if (!r.ok) {
    const text = await r.text().catch(() => "");
    throw new Error(`Resend ${r.status}: ${text.slice(0, 240)}`);
  }
  return r.json().catch(() => ({}));
}

/** Sends customer receipt + store owner notification once per paid order. Never throws into checkout. */
async function notifyOrderPaid(orderId) {
  if (!RESEND_API_KEY || !db || !orderId) return;
  const ref = db.collection("orders").doc(orderId);
  const order = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return null;
    const data = snap.data();
    if (data.payment !== "paid" || data.emailed_at) return null;
    tx.update(ref, { emailed_at: Date.now() });
    return { id: snap.id, ...data };
  });
  if (!order) return;

  const jobs = [];
  if (order.email) {
    jobs.push(
      sendResendEmail({
        to: order.email,
        subject: `Order Confirmed — Bay & Bloor (#${order.id})`,
        html: customerHtml(order),
        replyTo: ORDER_NOTIFY_EMAILS[0] || undefined,
      }).catch((e) => console.error(`Customer email failed (${order.id}):`, e.message)),
    );
  }
  if (ORDER_NOTIFY_EMAILS.length) {
    jobs.push(
      sendResendEmail({
        to: ORDER_NOTIFY_EMAILS,
        subject: `New Paid Order #${order.id} — ${cad(order.total ?? order.subtotal)}`,
        html: ownerHtml(order),
        replyTo: order.email || undefined,
      }).catch((e) => console.error(`Store owner email failed (${order.id}):`, e.message)),
    );
  }
  await Promise.all(jobs);
}

module.exports = { notifyOrderPaid, sendResendEmail };
